/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file knob.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvents, ComponentProps, EvChange } from '../../core/component';
import { clamp, IComponentInterface, IFormElement, UnsafeHtml } from '../../core/core_tools';

import { Label } from '../label/label';

import './knob.module.scss';

export interface KnobEvents extends ComponentEvents {
	change: EvChange;
}

export interface KnobProps extends ComponentProps {
	value?: number;
	/** range: the value between min and max (0 to 100 by default), on an arc of 270° */
	min?: number;
	max?: number;
	/** the value is rounded to it (1 by default; 0: not rounded); the arrows move by it */
	step?: number;
	/** the knob turns without end: the value has no min nor max */
	infinite?: boolean;
	/** infinite: the value of a whole turn (360 by default: the value is an angle) */
	turn?: number;
	/** the diameter of the dial, in px (48 by default): width and height size the whole, label included */
	size?: number;
	/** under the dial, with its icon */
	label?: string | UnsafeHtml;
	icon?: string;
	/** for a Form: it reads the value as a number */
	name?: string;
	change?: EventCallback<EvChange>;
}

// range: the arc goes from -135° to +135°, 0 at the top
const SWEEP = 270;

/**
 * a rotary button: on a range (min to max), or infinite.
 * the pointer turns it around its center, the wheel (when it has the focus) and the arrows by step.
 * infinite: a double click sets it back to its first value.
 *
 * @example
 * new Knob( { label: "Volume", value: 25, change: ( ev ) => player.setVolume( ev.value ) } )
 * new Knob( { infinite: true, turn: 20, change: ( ev ) => list.scrollTo( ev.value ) } )
 *
 * @cssvar
 * ```
 * --knob-track
 * --knob-value
 * --knob-cap-background
 * --knob-cap-border
 * --knob-pointer
 * --knob-border-focus
 * --knob-track-disabled
 * --knob-value-disabled
 * --knob-cap-background-disabled
 * ```
 */
export class Knob extends Component<KnobProps,KnobEvents> {
	static classPrefix = "x4";

	#value = 0;			// the value shown, on the step
	#raw = 0;			// while dragged: the value not yet on the step
	#angle = 0;			// while dragged: the angle of the pointer at the last move, in degrees
	#center: { x: number, y: number } = null;	// while dragged: the center of the dial in the window; null otherwise

	#dial: Component = null;	// the ring and the turning cap
	#label: Label = null;		// the label and icon under the dial

	/**
	 * Builds the dial and its label, on props.value (min by default).
	 */
	constructor( props: KnobProps ) {
		super( props );

		// the change handler of the props, the infinite look and the size of the dial
		this.mapPropEvents( props, "change" );

		if( props.infinite ) {
			this.addClass( 'infinite' );
		}

		if( props.size ) {
			this.setStyleVariable( "--knob-size", props.size+"px" );
		}

		// the dial (ring, cap and pointer), then the label under it
		this.setContent( [
			this.#dial = new Component( { cls: "dial", content: [
				new Component( { cls: "ring" } ),
				new Component( { cls: "cap", content: new Component( { cls: "pointer" } ) } ),
			] } ),
			this.#label = new Label( { text: props.label, icon: props.icon, align: "center" } ),
		] );

		this.#showLabel( );

		// a slider that takes the focus; its name for a Form
		this.setAttribute( "tabindex", 0 );
		this.setAttribute( "role", "slider" );

		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		// the dial is turned; the label is not
		this.#dial.setDOMEvents( {
			pointerdown: ( ev ) => this.#on_pointerdown( ev ),
			pointermove: ( ev ) => this.#on_pointermove( ev ),
			pointerup: ( ev ) => this.#on_pointerup( ev ),
			pointercancel: ( ev ) => this.#on_pointerup( ev ),
			dblclick: ( ) => this.#on_dblclick( ),
		} );

		// the wheel and the keys, on the whole knob
		this.setDOMEvents( {
			wheel: ( ev ) => this.#on_wheel( ev ),
			keydown: ( ev ) => this.#on_key( ev ),
		} );

		// the value at start, shown with no event
		this.#value = this.#fix( props.value ?? this.#min( ) );
		this.#update( );
	}

	/**
	 * The lowest value of a range (0 by default).
	 */
	#min( ) {
		return this.props.min ?? 0;
	}

	/**
	 * The highest value of a range (100 by default).
	 */
	#max( ) {
		return this.props.max ?? 100;
	}

	/**
	 * The step of the value (1 by default); 0: no rounding.
	 */
	#step( ) {
		return this.props.step ?? 1;
	}

	/**
	 * Infinite: the value of a whole turn (360 by default).
	 */
	#turn( ) {
		return this.props.turn ?? 360;
	}

	/**
	 * Returns v rounded to the step (counted from min on a range), and kept between min and max
	 * on a range.
	 */
	#fix( v: number ) {
		const step = this.#step( );

		// infinite: only the step
		if( this.props.infinite ) {
			return step>0 ? Math.round( v/step )*step : v;
		}

		// range: the step from min, then the bounds (max below min counts as min)
		const min = this.#min( );
		const max = this.#max( );

		if( step>0 ) {
			v = min + Math.round( (v-min)/step )*step;
		}

		return clamp( v, min, Math.max( min, max ) );
	}

	/**
	 * The angle of the pointer around the center of the dial, in degrees: 0 at the top,
	 * clockwise, -180 to 180.
	 */
	#angleOf( ev: PointerEvent ) {
		const dx = ev.clientX - this.#center.x;
		const dy = ev.clientY - this.#center.y;
		return Math.atan2( dx, -dy ) * 180 / Math.PI;
	}

	/**
	 * Starts a drag of the dial: takes the focus and captures the pointer.
	 */
	#on_pointerdown( ev: PointerEvent ) {
		// the knob takes the press, and the focus for the wheel and the keys
		ev.stopPropagation( );
		ev.preventDefault( );

		this.focus( );

		// the center is measured once for the drag; the drag starts from the value shown
		const rc = this.#dial.getBoundingRect( );
		this.#center = { x: rc.left + rc.width/2, y: rc.top + rc.height/2 };
		this.#angle = this.#angleOf( ev );
		this.#raw = this.#value;

		// the pointer is captured until it is released
		this.addClass( "dragging" );
		this.#dial.setCapture( ev.pointerId );
	}

	/**
	 * While dragged: turns the knob by the angle the pointer turned since its last move; fires
	 * `change`. It follows the turn of the pointer, not its position: no jump when it is taken,
	 * nor from max to min on a range.
	 */
	#on_pointermove( ev: PointerEvent ) {
		if( !this.#center ) {
			return;
		}

		// the angle turned since the last move
		const angle = this.#angleOf( ev );
		let delta = angle - this.#angle;

		// across ±180°: the short way
		if( delta>180 ) {
			delta -= 360;
		}
		else if( delta<-180 ) {
			delta += 360;
		}

		this.#angle = angle;

		// the raw value moves by that angle: a turn is worth `turn` when infinite, the arc is
		// worth max-min on a range
		if( this.props.infinite ) {
			this.#raw += delta / 360 * this.#turn( );
		}
		else {
			const min = this.#min( );
			const max = this.#max( );
			this.#raw = clamp( this.#raw + delta / SWEEP * (max-min), min, max );
		}

		// the value shown is on the step; the raw value keeps what is between two steps
		this.#set( this.#fix( this.#raw ), true );
	}

	/**
	 * Ends the drag: the pointer is released.
	 */
	#on_pointerup( ev: PointerEvent ) {
		if( this.#center ) {
			this.#dial.releaseCapture( ev.pointerId );
			this.removeClass( "dragging" );
			this.#center = null;
		}
	}

	/**
	 * Infinite: back to props.value, the value it started with (0 by default); fires `change`.
	 */
	#on_dblclick( ) {
		if( this.props.infinite ) {
			this.#set( this.#fix( this.props.value ?? 0 ), true );
		}
	}

	/**
	 * A step per wheel notch, ten with ctrl; fires `change`. Only with the focus: the wheel over
	 * the page scrolls it, and does not turn the knobs it meets.
	 */
	#on_wheel( ev: WheelEvent ) {
		if( !this.hasFocus( ) || !ev.deltaY ) {
			return;
		}

		ev.preventDefault( );
		this.#inc( ev.deltaY<0 ? 1 : -1, ev.ctrlKey );
	}

	/**
	 * The keys: arrows by a step (ten with ctrl), page up/down by ten steps, home and end to min
	 * and max on a range; fires `change`. Other keys are left to the page.
	 */
	#on_key( ev: KeyboardEvent ) {
		switch( ev.key ) {
			case "ArrowRight":
			case "ArrowUp": {
				this.#inc( 1, ev.ctrlKey );
				break;
			}

			case "ArrowLeft":
			case "ArrowDown": {
				this.#inc( -1, ev.ctrlKey );
				break;
			}

			case "PageUp": {
				this.#inc( 1, true );
				break;
			}
			case "PageDown": {
				this.#inc( -1, true );
				break;
			}

			case "Home": {
				if( this.props.infinite ) {
					return;
				}

				this.#set( this.#min( ), true );
				break;
			}

			case "End": {
				if( this.props.infinite ) {
					return;
				}

				this.#set( this.#fix( this.#max( ) ), true );
				break;
			}

			default: {
				return;
			}
		}

		// a key taken does not scroll the page
		ev.preventDefault( );
	}

	/**
	 * Moves the value by a step, ten when big; fires `change`.
	 * sens: 1 to increase, -1 to decrease.
	 */
	#inc( sens: number, big: boolean ) {
		const step = this.#step( ) || 1;
		this.#set( this.#fix( this.#value + sens * step * (big ? 10 : 1) ), true );
	}

	/**
	 * Sets the value and shows it; nothing when it does not change.
	 * notify: fire `change`, for a change made by the user (pointer, wheel, keys); not by the
	 * code, nor at the construction.
	 */
	#set( v: number, notify: boolean ) {
		if( v===this.#value ) {
			return;
		}

		this.#value = v;
		this.#update( );

		if( notify ) {
			this.fire( "change", { value: v } );
		}
	}

	/**
	 * Turns the cap to the value, fills the arc of a range and sets the aria values.
	 */
	#update( ) {
		let angle: number;

		// infinite: a turn per `turn` of value
		if( this.props.infinite ) {
			angle = ( this.#value / this.#turn( ) * 360 ) % 360;
			this.setAria( "aria-valuenow", this.#value );
		}
		else {
			// range: the share of min to max on the arc, the arc filled up to it
			const min = this.#min( );
			const max = this.#max( );
			const perc = max>min ? (this.#value-min) / (max-min) : 0;

			angle = -SWEEP/2 + perc * SWEEP;
			this.setStyleVariable( "--knob-perc", perc*SWEEP + "deg" );

			this.setAria( "aria-valuemin", min );
			this.setAria( "aria-valuemax", max );
			this.setAria( "aria-valuenow", this.#value );
		}

		this.setStyleVariable( "--knob-angle", angle + "deg" );
	}

	/**
	 * Hides the label when it has no text nor icon: no room under the dial.
	 */
	#showLabel( ) {
		this.#label.show( !!( this.props.label || this.props.icon ) );
	}

	/**
	 * Changes the text under the dial; none hides it when there is no icon either.
	 */
	setLabel( text: string | UnsafeHtml ) {
		this.props.label = text;
		this.#label.setText( text );
		this.#showLabel( );
	}

	/**
	 * Changes the icon under the dial; none hides it when there is no text either.
	 */
	setIcon( icon: string ) {
		this.props.icon = icon;
		this.#label.setIcon( icon );
		this.#showLabel( );
	}

	/**
	 * Changes the lowest value of a range; the value is kept in the new bounds, with no event.
	 */
	setMin( min: number ) {
		this.props.min = min;
		this.#value = this.#fix( this.#value );
		this.#update( );
	}

	/**
	 * Changes the highest value of a range; the value is kept in the new bounds, with no event.
	 */
	setMax( max: number ) {
		this.props.max = max;
		this.#value = this.#fix( this.#value );
		this.#update( );
	}

	/**
	 * Sets the value, on the step and in the bounds; does not fire `change`.
	 */
	setValue( v: number ) {
		this.#set( this.#fix( v ), false );
	}

	/**
	 * The value shown, on the step.
	 */
	getValue( ) {
		return this.#value;
	}

	/**
	 * "form-element": the value as a number for a Form; always valid.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ) => this.getValue( ),
				setRawValue: ( v: any ) => {
					this.setValue( +v );
				},
				isValid: ( ) => true,
			};

			return i as unknown as T;
		}

		return super.queryInterface( name );
	}
}
