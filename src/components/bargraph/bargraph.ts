/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file bargraph.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Application } from '../../core/core_application';
import { Color } from '../../core/core_colors';
import { clamp } from '../../core/core_tools';

import { Canvas, CanvasProps } from '../canvas/canvas';
import { CanvasEx } from '../canvas/canvas_ex';

import './bargraph.module.scss';

// no colors given: the accent, pale to full (variables: the theme gives them)
const accentStops = [
	'var(--bargraph-color-start)',
	'var(--bargraph-color-end)',
];

const PEAK_HOLD = 1000;		// ms the peak stays
const PEAK_FALL = 1500;		// ms to fall the whole range

export interface BargraphProps extends Omit<CanvasProps, "paint" | "paint_cb" | "clear"> {
	/** the value at start, min by default */
	value?: number;
	/** the value of no segment lit, 0 by default */
	min?: number;
	/** the value of all the segments lit, 100 by default */
	max?: number;
	/** the segments go up from the bottom; else from the left */
	vertical?: boolean;
	/** the count of segments, 20 by default */
	segments?: number;
	/** the colors from min to max, as Gauge (linearColorStops: green to red); one color: a plain bar.
	 * none: the accent, pale to full */
	colors?: string[];
	/** the segments that start at this value or above have the overshoot color (alert); the colors go under it */
	overshoot?: number;
	/** the bar goes up quickly and down slowly, in a few frames; false: it jumps to the value at the next frame (true by default) */
	animated?: boolean;
	/** the highest segment reached stays lit a second, then falls */
	peak?: boolean;
}

/**
 * A bar of segments, lit from min up to the value (a level meter), drawn in a canvas.
 * Each segment has the color of its place between the colors; an unlit one, a trace of it.
 *
 * setValue can be called many times a second: the bars are drawn once a frame, all together,
 * and only when a segment changes.
 *
 * @example
 * const meter = new Bargraph( { vertical: true, overshoot: 85, peak: true } );
 * meter.setValue( level );		// as often as needed
 *
 * @cssvar
 * ```
 * --bargraph-color-start
 * --bargraph-color-end
 * --bargraph-overshoot
 * --bargraph-off
 * --bargraph-off-mix
 * --bargraph-gap
 * ```
 */
export class Bargraph extends Canvas<BargraphProps> {
	static classPrefix = "x4";

	#value = 0;			// the value given
	#shown = 0;			// the value drawn: it goes to #value when animated
	#peak = 0;			// the value of the peak drawn
	#peakTime = 0;		// when the peak was reached last (frame time, ms)

	// what is drawn: the counts of segments
	#lit = 0;			// the count of segments lit by the value
	#peakLit = 0;		// the count up to the peak: its last segment is lit; 0: none

	// the colors of the segments, read from the css; null: to read again
	#on: string[] = null;	// the color of each segment lit
	#off: string[] = null;	// the color of each segment unlit
	#theme = "";			// the theme of the colors read
	#gap = 2;				// the gap between two segments, in css pixels

	/**
	 * Builds the bar at props.value (min by default), without animation.
	 */
	constructor( props: BargraphProps ) {
		super( props );

		// the css turns the bar
		if( props.vertical ) {
			this.addClass( 'vertical' );
		}

		// a meter for the screen readers
		this.setAttribute( "role", "meter" );

		// the bar and the peak start at the value, still
		this.#value = this.#shown = this.#peak = props.value ?? this.#min( );
		this.#aria( );
		this.#count( );
	}

	/**
	 * The value of no segment lit: props.min, 0 by default.
	 */
	#min( ) {
		return this.props.min ?? 0;
	}

	/**
	 * The value of all the segments lit: props.max, 100 by default.
	 */
	#max( ) {
		return this.props.max ?? 100;
	}

	/**
	 * The count of segments: props.segments, 20 by default, at least 1.
	 */
	#segments( ) {
		return Math.max( 1, this.props.segments ?? 20 );
	}

	/**
	 * Gives the range and the value to the screen readers.
	 */
	#aria( ) {
		this.setAria( "aria-valuemin", this.#min( ) );
		this.setAria( "aria-valuemax", this.#max( ) );
		this.setAria( "aria-valuenow", this.#value );
	}

	// ### animation: one loop for all the bargraphs, while one of them moves ######

	static #moving = new Set<Bargraph>( );	// the bargraphs whose bar still moves
	static #raf = 0;						// the frame asked; 0: none
	static #last = 0;						// the time of the last frame (ms); 0: the loop is stopped

	/**
	 * A frame of the loop: moves each bargraph that moves, asks for another frame while one
	 * of them still moves. now: the time of the frame, in ms.
	 */
	static #tick( now: number ) {
		// the time since the last frame, at most 100 ms; the first one counts as a frame at 60 Hz
		const dt = Bargraph.#last ? Math.min( now - Bargraph.#last, 100 ) : 16.7;
		Bargraph.#last = now;
		Bargraph.#raf = 0;

		// a bargraph that stopped leaves the loop
		for( const b of Bargraph.#moving ) {
			if( !b.#step( now, dt ) ) {
				Bargraph.#moving.delete( b );
			}
		}

		// another frame while one moves; else the loop stops
		if( Bargraph.#moving.size ) {
			Bargraph.#raf = requestAnimationFrame( Bargraph.#tick );
		}
		else {
			Bargraph.#last = 0;
		}
	}

	/**
	 * Puts the bargraph in the loop, and starts the loop if it is stopped.
	 */
	#animate( ) {
		Bargraph.#moving.add( this );
		if( !Bargraph.#raf ) {
			Bargraph.#raf = requestAnimationFrame( Bargraph.#tick );
		}
	}

	/**
	 * Moves the bar and the peak by one frame of dt ms (now: the time of the frame) and draws
	 * them if a segment changed; false when they do not move anymore.
	 */
	#step( now: number, dt: number ) {
		// the range, never 0: the end of the move and the fall of the peak are measured on it
		const range = Math.abs( this.#max( ) - this.#min( ) ) || 1;
		const delta = this.#value - this.#shown;

		// not animated: the value is drawn at this frame
		if( this.props.animated===false ) {
			this.#shown = this.#value;
		}
		else {
			// up quickly, down slowly: as a level meter
			this.#shown += delta * ( 1 - Math.pow( delta>0 ? 0.5 : 0.8, dt/16.7 ) );
			if( Math.abs( this.#value - this.#shown ) < range/1000 ) {
				this.#shown = this.#value;
			}
		}

		let moving = this.#shown!==this.#value;

		// the peak follows the bar up; it stays PEAK_HOLD ms, then falls down to the bar
		if( this.props.peak ) {
			if( this.#shown>=this.#peak ) {
				this.#peak = this.#shown;
				this.#peakTime = now;
			}
			else if( now - this.#peakTime > PEAK_HOLD ) {
				this.#peak = Math.max( this.#shown, this.#peak - range * dt / PEAK_FALL );
			}

			moving ||= this.#peak>this.#shown;
		}

		// drawn only when a segment changes
		if( this.#count( ) ) {
			this.redraw( );
		}

		return moving;
	}

	/**
	 * Computes the counts of segments lit by the bar and up to the peak; true when they changed.
	 */
	#count( ) {
		// a value as a count of segments, kept in the range; 0 when max is not above min
		const min = this.#min( );
		const max = this.#max( );
		const n = this.#segments( );
		const at = ( v: number ) => max>min ? Math.round( clamp( (v-min) / (max-min), 0, 1 ) * n ) : 0;

		const lit = at( this.#shown );
		const peak = this.props.peak ? at( this.#peak ) : 0;

		if( lit==this.#lit && peak==this.#peakLit ) {
			return false;
		}

		// kept for the drawing
		this.#lit = lit;
		this.#peakLit = peak;
		return true;
	}

	// ### colors ###################################################################

	/**
	 * Draws again, with the colors read again from the css.
	 */
	#recolor( ) {
		this.#on = null;
		this.redraw( );
	}

	/**
	 * Reads the colors of the segments and the gap from the css variables, as the bargraph sees
	 * them: a box around it may give its own.
	 */
	#readColors( ) {
		// var( --name ) in a color is replaced by its value here; copy: mix changes the color it is called on
		const style = getComputedStyle( this.dom );
		this.#theme = Application.getTheme( );
		const read = ( value: string ) => new Color( value.replace( /var\(\s*(--[\w-]+)\s*\)/g, ( _, name ) => style.getPropertyValue( name ).trim( ) ) );
		const copy = ( c: Color ) => {
			const x = c.toRgb( );
			return new Color( x.red, x.green, x.blue, x.alpha );
		};

		// the part of the range of one segment
		const n = this.#segments( );
		const min = this.#min( );
		const size = ( this.#max( ) - min ) / n;
		const overshoot = this.props.overshoot;

		// the segments under the overshoot: the colors are spread on them only
		let low = n;
		if( overshoot!==undefined ) {
			low = 0;

			while( low<n && min + low*size < overshoot ) {
				low++;
			}
		}

		// the colors given, the overshoot, the unlit one (15% of the lit color by default)
		const stops = ( this.props.colors?.length ? this.props.colors : accentStops ).map( read );
		const over = read( "var(--bargraph-overshoot)" );
		const off = read( "var(--bargraph-off)" );
		const offMix = ( parseFloat( style.getPropertyValue( "--bargraph-off-mix" ) ) || 15 ) / 100;
		const disabled = this.isDisabled( ) ? read( "var(--disabled-color-light)" ) : null;

		// the color at pos (0 to 1) between the stops
		const colorAt = ( pos: number ) => {
			if( stops.length==1 ) {
				return copy( stops[0] );
			}

			const at = pos * (stops.length-1);
			const k = Math.min( Math.floor( at ), stops.length-2 );
			return copy( stops[k] ).mix( stops[k+1], at-k );
		};

		// each segment: its place between the colors, or the overshoot; disabled, the disabled color
		this.#on = [];
		this.#off = [];

		for( let i=0; i<n; i++ ) {
			const on = i<low ? colorAt( low>1 ? i/(low-1) : 0 ) : copy( over );

			// a trace of its color
			this.#off.push( copy( off ).mix( on, offMix ).toRgbString( true ) );
			this.#on.push( ( disabled ?? on ).toRgbString( true ) );
		}

		this.#gap = parseFloat( style.getPropertyValue( "--bargraph-gap" ) ) || 0;
	}

	// ### drawing ##################################################################

	/**
	 * Draws the segments in pixels of the screen, not of the page: they stay sharp at any zoom.
	 * The theme has no event: it is compared at each drawing (a bargraph that does not move
	 * keeps the colors it has until it is drawn again: refresh).
	 */
	protected override paint( ctx: CanvasEx ) {
		// the colors, read again after a change or with a new theme
		if( !this.#on || this.#theme!=Application.getTheme( ) ) {
			this.#readColors( );
		}

		// no scale: one unit is one pixel of the canvas
		const canvas = this.canvas.dom as HTMLCanvasElement;
		const W = canvas.width;
		const H = canvas.height;

		ctx.setTransform( 1, 0, 0, 1, 0, 0 );
		ctx.clearRect( 0, 0, W, H );

		// the gap in pixels of the screen too
		const vertical = !!this.props.vertical;
		const n = this.#on.length;
		const gap = Math.round( this.#gap * ( window.devicePixelRatio || 1 ) );
		const len = vertical ? H : W;

		// segment i goes from a to b, the gaps spread evenly, the last one ends on the edge;
		// the last segment up to the peak is lit too. Vertical: from the bottom
		for( let i=0; i<n; i++ ) {
			const a = Math.round( i * (len+gap) / n );
			const b = Math.round( (i+1) * (len+gap) / n ) - gap;
			const lit = i<this.#lit || i==this.#peakLit-1;

			ctx.fillStyle = lit ? this.#on[i] : this.#off[i];

			if( vertical ) {
				ctx.fillRect( 0, H-b, W, b-a );
			}
			else {
				ctx.fillRect( a, 0, b-a, H );
			}
		}
	}

	// ### api ######################################################################

	/**
	 * Sets the value; the bar moves to it from the next frame: call it as often as needed.
	 */
	setValue( v: number ) {
		this.#value = v;
		this.setAria( "aria-valuenow", v );
		this.#animate( );
	}

	/**
	 * The value set last, not the one drawn while the bar moves.
	 */
	getValue( ) {
		return this.#value;
	}

	/**
	 * Changes the value of no segment lit, and draws again.
	 */
	setMin( min: number ) {
		this.props.min = min;
		this.#changed( );
	}

	/**
	 * Changes the value of all the segments lit, and draws again.
	 */
	setMax( max: number ) {
		this.props.max = max;
		this.#changed( );
	}

	/**
	 * Changes the colors from min to max (as props.colors), and draws again.
	 */
	setColorStops( colors: string[] ) {
		this.props.colors = colors;
		this.#changed( );
	}

	/**
	 * Changes the value from which the segments have the overshoot color, and draws again;
	 * undefined: no overshoot.
	 */
	setOvershoot( overshoot: number ) {
		this.props.overshoot = overshoot;
		this.#changed( );
	}

	/**
	 * Reads the colors again and draws: after a change of the css variables, of the theme.
	 */
	refresh( ) {
		this.#recolor( );
	}

	/**
	 * Enables or disables the bargraph; disabled, the segments lit take the disabled color.
	 */
	override enable( ena = true ): this {
		super.enable( ena );
		this.#recolor( );
		return this;
	}

	/**
	 * After a change of the props: the range for the screen readers, the colors and the counts
	 * again, then draws.
	 */
	#changed( ) {
		this.#aria( );
		this.#on = null;
		this.#count( );
		this.redraw( );
	}
}
