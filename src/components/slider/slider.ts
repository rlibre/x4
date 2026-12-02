/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file slider.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvents, ComponentProps, EvChange } from '../../core/component';
import { IComponentInterface, IFormElement, Rect } from '../../core/core_tools';

import { HBox } from '../boxes/boxes';
import { Input } from '../input/input';

import './slider.module.scss';

interface SliderEvents extends ComponentEvents {
	change: EvChange;		// the user moved the value (pointer, arrow keys); not the code
}

interface SliderProps extends ComponentProps {
	value: number;
	min: number;
	max: number;
	step?: number;			// the value is kept on it, and an arrow key moves by it (default 1)
	vertical?: boolean;		// true: min at the bottom, max at the top
	/** for a Form: it reads the value as a number */
	name?: string;
	change?: EventCallback<EvChange>;
}

/**
 * A value between min and max, moved by dragging a thumb on a track or by the arrow keys.
 *
 * @cssvar
 * ```
 * --slider-track
 * --slider-thumb-background
 * --slider-thumb-border
 * --slider-thumb-border-focus
 * ```
 */
export class Slider extends Component<SliderProps,SliderEvents> {
	static classPrefix = "x4";

	#mdown = false;				// the pointer is down on it: its moves set the value
	#irect: Rect = null;		// the slider in the window, measured at the pointer down
	#thumb: Component = null;	// the mark of the value, on the track
	#bar: Component = null;		// the part of the track before the thumb (after it when vertical)
	#range: Input = null;		// a hidden range input: keeps the value, min, max and step

	/**
	 * Builds the track, its bar and thumb, and the hidden range that keeps the value.
	 */
	constructor( props: SliderProps ) {
		super( props );

		this.mapPropEvents( props, "change" );

		if( props.vertical ) {
			this.addClass( 'vertical' );
		}

		// the track shows the value, the hidden range holds it
		this.setContent( [
			new HBox( { cls: "track", content: [
				this.#bar = new Component( { cls: "bar" } ),
				this.#thumb = new Component( { cls: "thumb" } ),
			] }),
			this.#range = new Input( { 
				type: "range", 
				hidden: true, 
				value: props.value, 
				min: props.min, 
				max: props.max, 
				step: props.step,
			} )
		]);

		// focusable by the keyboard
		this.setAttribute( "tabindex", 0 );

		// the name is on the slider: a Form finds it (queryInterface). The hidden range keeps
		// the value: the browser brings it between min and max, on the step
		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		this.setDOMEvents( {
			pointerdown: ( ev ) => this.#on_mousedown( ev ),
			pointermove: ( ev ) => this.#on_mousemove( ev ),
			pointerup: ( ev ) => this.#on_mouseup( ev ),
			// cancelled by the browser (a touch taken by a gesture): no pointerup will come
			pointercancel: ( ev ) => this.#on_mouseup( ev ),
			keydown: ( ev ) => this.#on_key( ev ),
		} );

		// the thumb on the initial value, no event
		this.#update( );
	}

	/**
	 * Starts a drag: takes the focus and the pointer; the value moves only with the pointer.
	 */
	#on_mousedown( ev: PointerEvent ) {
		// the press stays in the slider: no default action, no parent sees it
		ev.stopPropagation( );
		ev.preventDefault( );

		this.focus( );

		// the slider is measured once for the drag; the pointer is captured until it is released
		this.#mdown = true;
		this.#irect = this.getBoundingRect( );

		this.setCapture( ev.pointerId );
	}

	/**
	 * The min and the max, as the hidden range holds them.
	 */
	#getMinMax( ) {
		const min = parseFloat( this.#range.getAttribute( 'min' ) );
		const max = parseFloat( this.#range.getAttribute( 'max' ) );
		return [min,max];
	}

	/**
	 * While the pointer is down: the position of the pointer in the slider gives the value;
	 * fires `change`.
	 */
	#on_mousemove( ev: PointerEvent ) {
		if( this.#mdown ) {

			// the pointer in the slider, and its length, along the axis
			let pos: number;
			let size: number;

			if( !this.props.vertical ) {
				pos = ev.offsetX;
				size = this.#irect.width;
			}
			else {
				pos  = ev.offsetY;
				size = this.#irect.height;
			}

			// 0 to 1 from min; vertical, min is at the bottom
			let perc = pos / size;
			if( this.props.vertical ) {
				perc = 1-perc;
			}

			// the range keeps the value between min and max, on the step
			const [min,max] = this.#getMinMax( );

			this.#range.setNumValue( min + (perc * (max-min) ) );
			this.#update( true );
		}
	}

	/**
	 * Places the thumb and the bar on the value; notify: fires `change`, for a change made by
	 * the user (drag, arrows), not by the code nor at the construction.
	 */
	#update( notify = false ) {
		const value = this.#range.getNumValue( );
		const [min,max] = this.#getMinMax( );

		// from min: min is at 0%, max at 100%
		let perc = max>min ? (value-min) / (max-min) * 100 : 0;

		if( !this.props.vertical ) {
			this.#thumb.setStyleValue( "left", perc+"%" );
			this.#bar.setStyleValue( "width", perc+"%" );
		}
		else {
			// 0 is at bottom: the bar goes from the top to the thumb
			perc = 100-perc;
			this.#thumb.setStyleValue( "top", perc+"%" );
			this.#bar.setStyleValue( "height", perc+"%" );
		}

		if( notify ) {
			this.fire( "change", { value } );
		}
	}

	/**
	 * Ends the drag: the pointer is released.
	 */
	#on_mouseup( ev: PointerEvent ) {
		if( this.#mdown ) {
			this.releaseCapture( ev.pointerId );
			this.#mdown = false;
		}
	}

	/**
	 * The arrow keys move the value by a step, by ten with Ctrl; fires `change`. Right and up
	 * increase it.
	 */
	#on_key( ev: KeyboardEvent ) {
		// the move of the key, 0 for another key
		let stp = this.props.step ?? 1;
		let inc = 0;
		switch( ev.key ) {
			case "ArrowRight":
			case "ArrowUp": {
				inc = stp;
				break;
			}

			case "ArrowLeft":
			case "ArrowDown": {
				inc = -stp;
				break;
			}
		}

		// the range keeps the new value between min and max
		if( inc ) {
			if( ev.ctrlKey ) {
				inc *= 10;
			}

			this.#range.setNumValue( this.#range.getNumValue()+inc );
			this.#update( true );
		}
	}

	/**
	 * Changes the min; the value is brought into the range by the browser; no event.
	 */
	setMin( min: number ) {
		this.#range.setAttribute( 'min', min+'' );
		this.#update( );
	}

	/**
	 * Changes the max; the value is brought into the range by the browser; no event.
	 */
	setMax( max: number ) {
		this.#range.setAttribute( 'max', max+'' );
		this.#update( );
	}

	/**
	 * Sets the value, brought between min and max, on the step; no event.
	 */
	setValue( v: number ) {
		this.#range.setNumValue( v );
		this.#update( );
	}

	/**
	 * The value, between min and max, on the step.
	 */
	getValue( ) {
		return this.#range.getNumValue( );
	}

	/**
	 * Gives the "form-element" interface: the value as a number, always valid.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		// a form reads and writes the value as a number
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