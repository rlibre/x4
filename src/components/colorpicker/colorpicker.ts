/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file colorpicker.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Color, Hsv } from '../../core/core_colors';
import { Rect, clamp, isFeatureAvailable } from '../../core/core_tools';

import { Component, ComponentEvent, ComponentEvents, ComponentProps, EvChange } from '../../core/component';
import { Box, BoxProps, HBox, VBox } from '../boxes/boxes';

import "./colorpicker.module.scss"

export interface ColorPickerProps extends ComponentProps {
	/** The color shown at start. A Color given is copied: the picker does not change it. */
	color: string | Color;

	/** Colors offered under the sliders, to be picked with a click. */
	swatches?: ( string | Color )[];

	/** Adds a "no color" swatch: picking it fires `change` with a null color. */
	nullable?: boolean;

	/** false: the colors are opaque, there is no alpha slider (default true). */
	alpha?: boolean;
}

interface HueChangeEvent extends ComponentEvent {
	hue: number;		// 0 to 1 for a whole turn: 0 and 1 are red
}

interface AlphaChangeEvent extends ComponentEvent {
	alpha: number;		// 0 (transparent) to 1 (opaque)
}

interface SatChangeEvent extends ComponentEvent {
	saturation: number;		// 0 (a grey) to 1 (the full color)
	value: number;			// 0 (black) to 1 (the brightest)
}

interface CommonEvents extends ComponentEvents {
	hue_change: HueChangeEvent;		// the hue slider moved
	alpha_change: AlphaChangeEvent;	// the alpha slider moved
	sat_change: SatChangeEvent;		// the thumb of the square moved
}

/**
 * The square of the picker, over the pure color of a hue: the saturation from left to right,
 * the value from bottom to top. Fires `sat_change` when its thumb moves.
 */
export class Saturation extends Box<BoxProps,CommonEvents> {
	static classPrefix = "x4";

	#mdown = false;				// the pointer is down on it: its moves take the point
	#irect: Rect;				// the square in the window, measured at the pointer down

	#saturation = 1;			// 0 (a grey) to 1 (the full color)
	#value = 1;					// 0 (black) to 1 (the brightest)

	#color: Component;			// the pure color of the hue, under the white and black gradients
	#thumb: Component;			// the mark of the saturation and the value

	/**
	 * Builds the square, its thumb on the saturation and the value of init.
	 */
	constructor( props: BoxProps, init: Hsv ) {
		super( props );

		// the pure color, paler to the left, darker to the bottom; the thumb over them
		this.setContent( [
			this.#color = new Component( { cls: "overlay" } ),
			new Component( { cls: "overlay", style: { backgroundImage: "linear-gradient(90deg, rgb(255, 255, 255), transparent)" } } ),
			new Component( { cls: "overlay", style: { backgroundImage: "linear-gradient(0deg, rgb(0, 0, 0), transparent)" } } ),
			this.#thumb = new Component( { cls: "thumb" } ),
		]);

		// the pointer moves the thumb; once in the document, the thumb is placed by the real size
		this.setDOMEvents( {
			pointerdown: ( e ) => this.mousedown( e ),
			pointermove: ( e ) => this.mousemove( e ),
			pointerup: ( e ) => this.mouseup( e ),
			// cancelled by the browser (a touch taken by a gesture): no pointerup will come
			pointercancel: ( e ) => this.mouseup( e ),
			created: () => this.updateThumbMarker( ),
		} );

		// the color at start: its hue, and the thumb on its saturation and value
		this.setColor( init );
	}

	/**
	 * Starts a drag of the thumb, and takes the point under the pointer.
	 */
	mousedown( ev: PointerEvent ) {
		// the square is measured once for the drag; the pointer is captured until it is released
		this.#mdown = true;
		this.#irect = this.getBoundingRect( );
		this.setCapture( ev.pointerId );

		// a click takes the point too, without a move
		this.mousemove( ev );
	}

	/**
	 * While the pointer is down: the point under it gives the saturation and the value; fires
	 * `sat_change`.
	 */
	mousemove( ev: PointerEvent ) {

		if( this.#mdown ) {
			// the point, kept in the square: the saturation from the left, the value from the bottom
			const ir = this.#irect;

			let hpos = clamp(ev.clientX - ir.left, 0, ir.width );
			let hperc = hpos / ir.width;

			let vpos = clamp(ev.clientY - ir.top, 0, ir.height );
			let vperc = vpos / ir.height;

			this.#saturation = hperc;
			this.#value = 1-vperc;

			// the thumb follows, then the change is told
			this.updateThumbMarker( );
			this.fire( "sat_change", { saturation: this.#saturation, value: this.#value } );
		}
	}

	/**
	 * Ends the drag: the pointer is released.
	 */
	mouseup( ev: PointerEvent ) {
		if( this.#mdown ) {
			this.releaseCapture( ev.pointerId );
			this.#mdown = false;
		}
	}

	/**
	 * Places the thumb on the saturation and the value, by the size of the square shown.
	 */
	updateThumbMarker( ) {
		const rc = this.#color.getBoundingRect( );

		this.#thumb.setStyle( {
			left: (this.#saturation * rc.width ) + 'px',
			bottom: ( this.#value * rc.height ) + 'px'
		} );
	}

	/**
	 * Shows the pure color of the hue of hsv (full saturation and value) under the gradients;
	 * the thumb does not move.
	 */
	updateBaseColor( hsv: Hsv ) {
		const base = new Color(0,0,0)
		base.setHsv( hsv.hue, 1, 1, 1 );
		this.#color.setStyleValue( "backgroundColor", base.toRgbString(false) );
	}

	/**
	 * Shows another color: base color and thumb. Does not fire `sat_change`.
	 */
	setColor( hsv: Hsv ) {
		this.#saturation = hsv.saturation;
		this.#value = hsv.value;

		this.updateBaseColor( hsv );
		this.updateThumbMarker( );
	}

	/**
	 * Moves the saturation or the value (sens: "saturation" or "value") by delta, kept in 0 to 1;
	 * fires `sat_change`.
	 */
	move( sens: string, delta: number ) {
		switch( sens ) {
			case 'saturation': {
				this.#saturation = clamp( this.#saturation + delta, 0, 1 );

				this.fire( "sat_change", { saturation: this.#saturation, value: this.#value } );
				this.updateThumbMarker( );
				break;
			}

			case 'value': {
				this.#value = clamp( this.#value + delta, 0, 1 );

				this.fire( "sat_change", { saturation: this.#saturation, value: this.#value } );
				this.updateThumbMarker( );
				break;
			}
		}
	}
}

/**
 * The hue slider: the hues from left (0) to right (1); fires `hue_change` when its thumb moves.
 * @internal
 */
class HueSlider extends Box<BoxProps,CommonEvents> {
	static classPrefix = "x4";

	#thumb: Component;			// the mark of the hue
	#hue = 1;					// 0 to 1 for a whole turn: 0 and 1 are red

	#mdown = false;				// the pointer is down on it: its moves take the point
	#irect: Rect;				// the slider in the window, measured at the pointer down

	/**
	 * Builds the slider, its thumb on the hue of init.
	 */
	constructor( props: BoxProps, init: Hsv ) {
		super( props );

		// the thumb alone: the stylesheet draws the hues
		this.setContent( [
			this.#thumb = new Component( { cls: "thumb", left: "50%" } ),
		]);

		// the pointer moves the thumb
		this.setDOMEvents( {
			pointerdown: ( e ) => this.mousedown( e ),
			pointermove: ( e ) => this.mousemove( e ),
			pointerup: ( e ) => this.mouseup( e ),
			// cancelled by the browser (a touch taken by a gesture): no pointerup will come
			pointercancel: ( e ) => this.mouseup( e ),
		} );

		this.updateHue( init );
	}

	/**
	 * Starts a drag of the thumb, and takes the point under the pointer.
	 */
	mousedown( ev: PointerEvent ) {
		// the slider is measured once for the drag; the pointer is captured until it is released
		this.#mdown = true;
		this.#irect = this.getBoundingRect( );
		this.setCapture( ev.pointerId );

		// a click takes the point too, without a move
		this.mousemove( ev );
	}

	/**
	 * While the pointer is down: the point under it gives the hue; fires `hue_change`.
	 */
	mousemove( ev: PointerEvent ) {

		if( this.#mdown ) {
			// the point, kept on the slider
			const ir = this.#irect;

			let hpos = clamp(ev.clientX - ir.left, 0, ir.width );
			let hperc = hpos / ir.width;

			this.#hue = hperc;

			// the thumb follows, then the change is told
			this.#placeThumb( );
			this.fire( "hue_change", { hue: this.#hue } );
		}
	}

	/**
	 * Ends the drag: the pointer is released.
	 */
	mouseup( ev: PointerEvent ) {
		if( this.#mdown ) {
			this.releaseCapture( ev.pointerId );
			this.#mdown = false;
		}
	}

	/**
	 * Takes the hue of hsv and puts the thumb on it; no event.
	 */
	updateHue( hsv: Hsv ) {
		this.#hue = hsv.hue;
		this.#placeThumb( );
	}

	/**
	 * Puts the thumb on the hue.
	 */
	#placeThumb( ) {
		this.#thumb.setStyleValue( "left", (this.#hue*100)+'%' );
	}

	/**
	 * Moves the hue by delta, kept in 0 to 1; fires `hue_change`.
	 */
	move( delta: number ) {
		this.#hue = clamp( this.#hue + delta, 0, 1 );

		this.fire( "hue_change", { hue: this.#hue } );
		this.#placeThumb( );
	}
}

/**
 * The alpha slider, over checkers: transparent at left (0), opaque at right (1); fires
 * `alpha_change` when its thumb moves.
 * @internal
 */
class AlphaSlider extends Box<BoxProps,CommonEvents> {
	static classPrefix = "x4";

	#thumb: Component;			// the mark of the alpha
	#color: Component;			// the gradient from transparent to the opaque color
	#hsv: Hsv = { hue: 1, saturation: 1, value: 1, alpha: 1 };	// the hsv given to setColor, not a copy: its alpha is written in it

	#mdown = false;				// the pointer is down on it: its moves take the point
	#irect: Rect;				// the slider in the window, measured at the pointer down

	/**
	 * Builds the slider: the checkers, the gradient of init, the thumb on its alpha.
	 */
	constructor( props: BoxProps, init: Hsv ) {
		super( props );

		// the gradient over checkers, for the transparency to be seen
		this.setContent( [
			new Component( { cls: "overlay checkers"} ),
			this.#color = new Component( { cls: "overlay color"} ),
			this.#thumb = new Component( { cls: "thumb", left: "50%" } ),
		]);

		// the pointer moves the thumb
		this.setDOMEvents( {
			pointerdown: ( e ) => this._on_mousedown( e ),
			pointermove: ( e ) => this._on_mousemove( e ),
			pointerup: ( e ) => this._on_mouseup( e ),
			// cancelled by the browser (a touch taken by a gesture): no pointerup will come
			pointercancel: ( e ) => this._on_mouseup( e ),
		} );

		// the color at start: its gradient, and the thumb on its alpha
		this.setColor( init );
	}

	/**
	 * Starts a drag of the thumb, and takes the point under the pointer.
	 */
	_on_mousedown( ev: PointerEvent ) {
		// the slider is measured once for the drag; the pointer is captured until it is released
		this.#mdown = true;
		this.#irect = this.getBoundingRect( );
		this.setCapture( ev.pointerId );

		// a click takes the point too, without a move
		this._on_mousemove( ev );
	}

	/**
	 * While the pointer is down: the point under it gives the alpha; fires `alpha_change`.
	 */
	_on_mousemove( ev: PointerEvent ) {

		if( this.#mdown ) {
			// the point, kept on the slider
			const ir = this.#irect;

			let hpos = clamp(ev.clientX - ir.left, 0, ir.width );
			let hperc = hpos / ir.width;

			// #hsv is the picker's own (see setColor): its alpha changes before alpha_change
			this.#hsv.alpha = hperc;

			// the thumb follows, then the change is told
			this.updateAlpha( );
			this.fire( "alpha_change", { alpha: this.#hsv.alpha } );
		}
	}

	/**
	 * Ends the drag: the pointer is released.
	 */
	_on_mouseup( ev: PointerEvent ) {
		if( this.#mdown ) {
			this.releaseCapture( ev.pointerId );
			this.#mdown = false;
		}
	}

	/**
	 * Puts the thumb on the alpha; no event.
	 */
	updateAlpha( ) {
		this.#thumb.setStyleValue( "left", (this.#hsv.alpha*100)+'%' );
	}

	/**
	 * Draws the gradient from transparent to the color of hsv, opaque; the thumb does not move.
	 */
	updateBaseColor( hsv: Hsv ) {
		const base = new Color(0,0,0)
		base.setHsv( hsv.hue, hsv.saturation, hsv.value, 1 );
		this.#color.setStyleValue( "backgroundImage", `linear-gradient(90deg, transparent, ${base.toRgbString(false)})` );
	}

	/**
	 * Shows the color of hsv: its gradient, the thumb on its alpha; no event. hsv is kept, not
	 * copied: the slider writes its alpha in it.
	 */
	setColor( hsv: Hsv ) {
		this.#hsv = hsv;
		this.updateBaseColor( hsv );
		this.updateAlpha( );
	}

	/**
	 * Moves the alpha by delta, kept in 0 to 1; fires `alpha_change`.
	 */
	move( delta: number ) {
		// #hsv is the picker's own (see setColor): its alpha changes before alpha_change
		this.#hsv.alpha = clamp( this.#hsv.alpha + delta, 0, 1 );

		this.fire( "alpha_change", { alpha: this.#hsv.alpha } );
		this.updateAlpha( );
	}
}

/**
 * Fired by ColorPicker and ColorInput when the user changes the color.
 *
 * `value` is the color as text: "#rrggbb", or "#rrggbbaa" when it is not
 * opaque. Both are null when the user picked "no color" (`nullable`).
 */
export interface EvColorChange extends EvChange {
	color: Color;
	readonly value: string;
}

interface ColorPickerChangeEvents extends ComponentEvents {
	change: EvColorChange
}

/**
 * Picks a color: a square of saturation and value, the hue and alpha sliders beside the color
 * taken, and swatches under them. The arrows move the saturation and the value; with ctrl, the
 * hue and the alpha (when there is one). Fires `change`.
 *
 * @cssvar
 * ```
 * --colorpicker-none
 * ```
 */
export class ColorPicker extends VBox<ColorPickerProps,ColorPickerChangeEvents> {
	static classPrefix = "x4";

	#base: Color;			// the color taken: the object getColor and `change` give
	#hsv: Hsv;				// the color of the sliders, 0 to 1 each; the alpha slider writes in it too
	#sat: Saturation;		// the square of saturation and value
	#swatch: Component;		// the color taken, over checkers; a click: the eye dropper, when there is one
	#hue: HueSlider;		// the hue slider
	#alpha: AlphaSlider;	// the alpha slider, hidden when props.alpha is false
	#swatches: HBox;		// the colors offered, hidden when there is none

	/**
	 * Builds the picker on props.color, with its swatches; then takes the color from the
	 * sliders, as after a move, and fires `change`.
	 */
	constructor( props: ColorPickerProps ) {
		super( props );

		// the color given, copied: the caller's Color stays as it is
		if( props.color instanceof Color ) {
			this.#base = props.color.clone( );
		}
		else {
			this.#base = new Color( props.color );
		}

		// no alpha: the color is opaque
		if( props.alpha===false ) {
			this.#base.setAlpha( 1 );
		}

		// the sliders all start on the same hsv
		const hsv = this.#hsv = this.#base.toHsv( );

		// focusable, for the arrows
		this.setAttribute( "tabindex", 0 );

		// the square; the sliders beside the color taken; the swatches
		this.setContent( [
			this.#sat = new Saturation( { }, hsv ),
			new HBox( {
				cls: "body",
				content: [
					new VBox( {cls: "x4flex", content: [
						this.#hue = new HueSlider( { }, hsv ),
						this.#alpha = new AlphaSlider( { }, hsv ),
					] } ),
					new Box( { cls: "swatch", content: [
						new Component( { cls: "overlay checkers" } ),
						this.#swatch = new Component( { cls: "overlay" } ),
					] } )
				]
			}),
			this.#swatches = new HBox( { cls: "swatches" } ),
		]);

		// no alpha: no alpha slider
		this.#alpha.show( props.alpha!==false );

		// the square moved: the color, and the gradient of the alpha slider
		this.#sat.on( "sat_change", ( ev ) => {
			this.#hsv.saturation = ev.saturation;
			this.#hsv.value = ev.value;
			this.#changed( );
			this.#alpha.updateBaseColor( this.#hsv );
		} );

		// the hue moved: the pure color of the square, the gradient of the alpha slider, the color
		this.#hue.on( 'hue_change', ( ev ) => {
			this.#hsv.hue = ev.hue;
			this.#sat.updateBaseColor( this.#hsv );
			this.#alpha.updateBaseColor( this.#hsv );
			this.#changed( );
		} );

		// the alpha moved: the color
		this.#alpha.on( 'alpha_change', ( ev ) => {
			this.#hsv.alpha = ev.alpha;
			this.#changed( );
		} );

		// a click on the color taken opens the eye dropper of the browser, when it has one
		if( isFeatureAvailable("eyedropper") ) {
			this.#swatch.addDOMEvent( "click", ( ) => {
				const eyeDropper = new (window as any).EyeDropper();
				eyeDropper.open( ).then( ( result: any ) => {
					this.#pick( new Color( result.sRGBHex ) );
				}).catch( (_: any )=> {
					// no color taken: the color stays
				} );
			})
		}

		// the arrows move the square and the sliders
		this.addDOMEvent( "keydown", ( ev ) => this.#onkey( ev ) );

		// the swatches; then the color from the sliders, shown and told
		this.setSwatches( props.swatches );
		this.#changed( );
	}

	/**
	 * The sliders moved: computes the color from them, shows it and fires `change`.
	 */
	#changed( ) {
		const hsv = this.#hsv;

		// the color taken, shown and told; without alpha hsv.alpha stays 1
		this.#base.setHsv( hsv.hue, hsv.saturation, hsv.value, hsv.alpha );
		this.#refresh( );
		this.#notify( );
	}

	/**
	 * Shows the color taken on its swatch, and as text in its tooltip.
	 */
	#refresh( ) {
		// with its alpha: the swatch is drawn over checkers
		this.#swatch.setStyleValue( "backgroundColor", this.#base.toRgbString( true ) );
		this.#swatch.setAttribute( "tooltip", this.#base.toRgbString( true ) );
	}

	/**
	 * Fires `change` with the color taken.
	 */
	#notify( ) {
		this.fire( "change", { color: this.#base, value: this.#base.toHexString() } );
	}

	/**
	 * Takes a color as a whole, chosen by the user: shows it and fires `change`.
	 */
	#pick( color: Color ) {
		this.setColor( color );
		this.#notify( );
	}

	/**
	 * The current color. It is the object the `change` event gives, and it
	 * changes with the picker: copy it to keep a value.
	 */
	getColor( ): Color {
		return this.#base;
	}

	/**
	 * Shows another color. Does not fire `change`.
	 */
	setColor( color: Color | string ) {
		// its red, green, blue and alpha; opaque without alpha
		const rgb = ( color instanceof Color ? color : new Color( color ) ).toRgb( );

		let alpha = rgb.alpha;
		if( this.props.alpha===false ) {
			alpha = 1;
		}

		// the color itself, as given
		this.#base.setRgb( rgb.red, rgb.green, rgb.blue, alpha );

		// the square and the sliders on it, without events
		const hsv = this.#base.toHsv( );
		this.#hsv.hue = hsv.hue;
		this.#hsv.saturation = hsv.saturation;
		this.#hsv.value = hsv.value;
		this.#hsv.alpha = hsv.alpha;

		this.#sat.setColor( this.#hsv );
		this.#hue.updateHue( this.#hsv );
		this.#alpha.setColor( this.#hsv );

		// and the color taken
		this.#refresh( );
	}

	/**
	 * Colors offered under the sliders. A click on one of them takes it
	 * and fires `change`. Invalid colors are left out. Nothing is shown
	 * without swatches, unless `nullable` adds its "no color" item.
	 */
	setSwatches( swatches: ( string | Color )[] ) {
		const items: Component[] = [];

		// "no color" first: `change` with nulls, the picker stays as it is
		if( this.props.nullable ) {
			items.push( new Component( {
				cls: "item none",
				dom_events: {
					click: ( ) => this.fire( "change", { color: null, value: null } ),
				},
			} ) );
		}

		// then a click takes each valid color
		for( const swatch of swatches ?? [] ) {
			const color = swatch instanceof Color ? swatch : new Color( swatch );
			if( color.isInvalid( ) ) {
				continue;
			}

			const item = new Component( {
				cls: "item",
				tooltip: color.toHexString( ),
				dom_events: {
					click: ( ) => this.#pick( color ),
				},
			} );

			// as it is taken: opaque without alpha; the stylesheet draws it over checkers
			item.setStyleVariable( "--swatch-color", color.toRgbString( this.props.alpha!==false ) );
			items.push( item );
		}

		// hidden when there is nothing to offer
		this.#swatches.setContent( items );
		this.#swatches.show( items.length>0 );
	}

	/**
	 * The arrows: left and right move the saturation, up and down the value; with ctrl, the hue
	 * and the alpha (when there is one). A step of 0.01 a press.
	 */
	#onkey( ev: KeyboardEvent ) {
		// no alpha: ctrl+up and ctrl+down are not for the picker, they go on
		const alphaKey = ev.ctrlKey && ( ev.key=="ArrowUp" || ev.key=="ArrowDown" );
		if( alphaKey && this.props.alpha===false ) {
			return;
		}

		switch( ev.key ) {
			case "ArrowLeft": {
				if( ev.ctrlKey ) {
					this.#hue.move( -0.01 );
				}
				else {
					this.#sat.move( "saturation", -0.01 );
				}

				break;
			}

			case "ArrowRight": {
				if( ev.ctrlKey ) {
					this.#hue.move( 0.01 );
				}
				else {
					this.#sat.move( "saturation", 0.01 );
				}

				break;
			}

			case "ArrowUp": {
				if( ev.ctrlKey ) {
					this.#alpha.move( 0.01 );
				}
				else {
					this.#sat.move( "value", 0.01 );
				}

				break;
			}

			case "ArrowDown": {
				if( ev.ctrlKey ) {
					this.#alpha.move( -0.01 );
				}
				else {
					this.#sat.move( "value", -0.01 );
				}

				break;
			}

			default: {
				// not for the picker: Tab, Escape... go on
				return;
			}
		}

		// the arrows move the picker, not the page
		ev.preventDefault( );
	}
}