/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file gauge.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2025 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { centerRect } from '../../core/core_tools';
import { Component, ComponentProps } from '../../core/component'
import { SvgBuilder, SvgComponent } from '../../core/core_svg';

import './gauge.module.scss'

export interface GaugeProps extends ComponentProps {
	colors?: string[];		// the colors of the arc, in equal parts from the min (left) to the max (right); default linearColorStops
	min?: number;			// the value at the left end (default 0)
	max?: number;			// the value at the right end (default 100)
}

/**
 * Five colors from green (min) to red (max).
 */
export const linearColorStops = [
	'#01d266',
	'#7cd901',
	'#ffc701',
	'#ff9e01',
	'#ff2e49'
]

/**
 * One color for the whole arc: --gauge-base-color.
 */
export const simpleColorStop = [
	'var(--gauge-base-color)'
]

/**
 * A half-circle gauge: an arc of colors from the min (left) to the max (right) and a needle
 * on the value. Drawn again when its size changes.
 *
 * @cssvar
 * ```
 * --gauge-base-color
 * --gauge-needle-back
 * --gauge-needle-dot
 * ```
 */
export class Gauge extends Component<GaugeProps> {
	static classPrefix = "x4";

	#pos: number;				// the value the needle shows; kept in min to max when drawn
	#stops: string[];			// the colors of the arc, from left to right
	#uppos: ( ) => void;		// turns the needle of the last drawing to #pos; undefined until the first drawing

	/**
	 * Builds the gauge, its needle on 70.
	 */
	constructor( props: GaugeProps ) {
		super( props );

		// no range given: 0 to 100
		this.props.min = props.min ?? 0;
		this.props.max = props.max ?? 100;

		this.#pos = 70;
		this.#stops = [];

		this.setColorStops( props.colors ?? linearColorStops );

		// drawn again at its new size
		this.addDOMEvent( "resized", ( ) => this.#update( 10 ) );
		this.#update( );
	}

	/**
	 * Changes the values of both ends, and draws the gauge again.
	 */
	setRange( min: number, max: number ) {
		this.props.min = min;
		this.props.max = max;
		this.#update( );
	}

	/**
	 * Moves the needle to pos, kept in min to max; the arc is not drawn again.
	 */
	setPos( pos: number ) {
		if( pos!=this.#pos ) {
			this.#pos = pos;
			if( this.#uppos ) {
				this.#uppos( );
			}
		}
	}

	/**
	 * Changes the colors of the arc, and draws the gauge again; null or empty: ignored.
	 */
	setColorStops( colors: string[] ) {
		if( !colors || !colors.length ) {
			return;
		}

		this.#stops = colors;
		this.#update( );
	}

	/**
	 * Draws the gauge after delay ms, by the size it has then; a drawing already waiting is
	 * replaced.
	 */
	#update( delay: number = 1 ) {

		const render = ( ) => {
			// the half circle: a box twice as wide as high, centered in the gauge (made no higher
			// than wide) less 15px on each side; its radius is the height of that box
			const svg = new SvgBuilder( );
			const rc = this.getBoundingRect( );

			let width = rc.width;
			let height = Math.min( width, rc.height );

			const step = 180 / this.#stops.length;
			let start = -90;

			const grect = centerRect( {left:0,top:0,width,height:height/2}, {left:0,top:0,width,height}, 15 );
			const radius = grect.height;

			// one equal part of the arc per color, centered on the middle of the bottom, from left to right
			for( const stop of this.#stops ) {
				svg.path(  )
					.arc( grect.left+grect.width/2, grect.top+grect.height, radius, start, start+step, true )
					.fill( "none" )
					.stroke( stop, 20 );

				start += step;
			}

			// the value kept in the range
			if( this.#pos<this.props.min ) {
				this.#pos = this.props.min;
			}

			if( this.#pos>this.props.max ) {
				this.#pos = this.props.max;
			}

			// the needle drawn on the min (pointing left), then the dot on its axis
			const cx = grect.left+grect.width/2;

			const needle = svg.path( )
				.moveTo( cx, grect.top+grect.height-4 )
				.lineTo( cx-radius+4, grect.top+grect.height-2 )
				.lineTo( cx-radius+4, grect.top+grect.height+2 )
				.lineTo( cx, grect.top+grect.height+4 )
				.closePath( )
				.addClass( 'needle' );

			svg.circle( grect.left+grect.width/2, grect.top+grect.height, Math.min( width/20, height/20) )
				.addClass( 'needle-dot' )

			this.setContent( new SvgComponent( { id: '', svg, viewbox: `0 0 ${rc.width} ${rc.height}` } ) );

			// turns the needle on the value: 0 degrees at the min, 180 at the max
			const render_needle = ( ) => {
				if( this.#pos<this.props.min ) {
					this.#pos = this.props.min;
				}

				if( this.#pos>this.props.max ) {
					this.#pos = this.props.max;
				}

				const pos = (this.#pos-this.props.min) / (this.props.max-this.props.min);
				needle.clear_transform( );
				needle.rotate( pos*180, grect.left+grect.width/2, grect.top+grect.height )
			}

			// kept: setPos turns the needle without drawing the arc again
			render_needle( );
			this.#uppos = render_needle;
		}

		// a named timer: changes made in a row give one drawing
		this.setTimeout( "render", delay, render );
	}
}