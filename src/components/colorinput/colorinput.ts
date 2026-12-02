/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file colorinput.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { isFeatureAvailable, isFunction, IComponentInterface, IFormElement } from '../../core/core_tools';
import { Color } from '../../core/core_colors';

import { BoxProps, HBox } from '../boxes/boxes';
import { Input } from '../input/input';
import { Button } from '../button/button';
import { Popup } from '../popup/popup';
import { ColorPicker, EvColorChange } from '../colorpicker/colorpicker';

import "./colorinput.module.scss"
import icon from "./crosshairs-simple-sharp-light.svg"

//TODO: better keyboard handling (selection after cursor)

type Swatches = ( Color | string )[];

/**
 * Props of a ColorInput.
 */
export interface ColorInputProps extends BoxProps {
	/** The color at start. null: no color is shown. */
	color: Color | string;

	/** Name of the field: with it, a Form reads and writes the color (as "#rrggbb", "#rrggbbaa" when not opaque). */
	name?: string;

	/**
	 * How the field writes the color. "rgb" by default: rgb(r,g,b). "hex": #rrggbb.
	 * A color that is not opaque gets its alpha (rgba, #rrggbbaa); a typed text keeps its own form.
	 */
	format?: "rgb" | "hex";

	/** A click on the swatch opens a color picker. */
	picker?: boolean;

	/**
	 * Colors offered in the picker. A function is called each time the
	 * picker opens: the list may change with time.
	 */
	swatches?: Swatches | ( ( ) => Swatches );

	/** The field may have no color: emptied, or "no color" picked. */
	nullable?: boolean;

	/** false: the colors are opaque, the picker has no alpha slider (default true). */
	alpha?: boolean;

	/** The text shown in the field while it is empty. */
	placeholder?: string;

	/** The user changed the color (not fired by setColor). */
	change?: EventCallback<EvColorChange>;
}

interface ColorInputEvents extends ComponentEvents {
	change: EvColorChange;
}

/**
 * @cssvar
 * ```
 * --colorinput-btn-background
 * --colorinput-btn-color
 * --colorinput-btn-color-hover
 * --colorinput-popup-background
 * --colorinput-none
 * ```
 */
export class ColorInput extends HBox<ColorInputProps,ColorInputEvents> {
	static classPrefix = "x4";

	static "$cls-ns" = "x4";

	#color: Color;				// null: no color
	#swatch: Component;			// the square that shows the color
	#edit: Input;				// the color as text
	#swatches: Swatches | ( ( ) => Swatches );	// the colors offered in the picker
	#popup: Popup;				// the popup of the last picker opened
	#closedAt = -1;				// when it closed for the last time (performance.now), -1: never

	/**
	 * A swatch, a text field and, when the browser has one, an eye dropper button.
	 */
	constructor( props: ColorInputProps ) {
		super( props );

		this.mapPropEvents( props, "change" );
		this.#swatches = props.swatches;

		// the name lets a Form find the field
		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		// the eye dropper picks a color anywhere on the screen
		this.setContent( [
			this.#swatch = new Component( { cls: "swatch" } ),
			this.#edit = new Input( { type: "text", value: "", spellcheck: false, placeholder: props.placeholder } ),

			isFeatureAvailable("eyedropper") ? new Button( { icon: icon, click: ( ) => {
				const eyeDropper = new (window as any).EyeDropper();
				eyeDropper.open( ).then( ( result: any ) => {
					this.#changed( new Color( result.sRGBHex ) );
				}).catch( (_: any ) => {
					// cancelled by the user: the color is kept
				});
			} } ) : null
		])

		// while it is typed, the text is left alone: the color follows it
		// (a text that cannot be read keeps the last color, without event)
		this.#edit.addDOMEvent( "input", ( ) => {
			const txt = this.#edit.getValue( );

			if( this.props.nullable && txt.trim( )=="" ) {
				this.#changed( null, false );
				return;
			}

			const clr = new Color( txt );
			if( !clr.isInvalid() ) {
				this.#changed( clr, false );
			}
		});

		// the field is left: the text is written from the color, in the form that was typed
		// (a text that could not be read shows the color that was kept)
		this.#edit.addDOMEvent( "change", ( ) => {
			this.#show( this.#color );
		});

		if( props.picker ) {
			// A click on the swatch opens the picker, a second one closes it.
			// The picker closes by itself as soon as the button goes down
			// outside of it, before the swatch hears of it: it was open if
			// it closed since this very press began.
			let wasOpen = false;

			this.#swatch.addClass( "picker" );
			this.#swatch.addDOMEvent( "pointerdown", ev => {
				wasOpen = this.#closedAt >= ev.timeStamp;
			} );
			this.#swatch.addDOMEvent( "click", ( ) => {
				if( !wasOpen ) {
					this.#openPicker( );
				}
			} );
		}

		// the color at start, no event
		this.#show( this.#parse( props.color ) );
	}

	/**
	 * The color given as a Color or a text; null when it is empty (null, undefined or "").
	 */
	#parse( color: Color | string ): Color {
		if( color instanceof Color ) {
			return color;
		}

		// Nothing to show (a color that is not known, or several ones). Whether
		// the user may choose "no color" is another matter: props.nullable.
		if( color===null || color===undefined || color==="" ) {
			return null;
		}

		return new Color( color );
	}

	/**
	 * The color as the text of the field: in the form already typed ("#..." or "rgb..."),
	 * else in props.format.
	 */
	#format( color: Color ): string {
		// the form of the text in the field: "#..." or "rgb...", else props.format
		const text = this.#edit.getValue( ).trim( ).toLowerCase( );

		let hex = this.props.format=="hex";
		if( text.startsWith( "#" ) ) {
			hex = true;
		}
		else if( text.startsWith( "rgb" ) ) {
			hex = false;
		}

		// rgba / #rrggbbaa when the color is not opaque
		return hex ? color.toHexString( ) : color.toRgbString( true );
	}

	/**
	 * Keeps the color and shows it in the swatch and the text; null: no color. No event.
	 * @param text false while the user types: the text is left alone
	 */
	#show( color: Color, text = true ) {
		// no alpha: every color shown is opaque, typed, picked or given
		if( color && this.props.alpha===false ) {
			color.setAlpha( 1 );
		}

		this.#color = color;

		// the stylesheet draws it over checkers
		this.#swatch.setClass( "none", !color );
		this.#swatch.setStyleVariable( "--swatch-color", color ? color.toRgbString( true ) : "" );

		// the text in the form of the field
		if( text ) {
			this.#edit.setValue( color ? this.#format( color ) : "" );
		}
	}

	/**
	 * The user changed the color: shows it and fires `change`.
	 * @param text false while the user types: the text is left alone
	 */
	#changed( color: Color, text = true ) {
		this.#show( color, text );
		this.fire( "change", { color, value: color ? color.toHexString( ) : null } );
	}

	/**
	 * The color picker, with the swatches, under the field. It closes on
	 * a click outside of it, or when "no color" is picked.
	 */
	#openPicker( ) {
		// a function gives the swatches of this time
		const swatches = isFunction( this.#swatches ) ? this.#swatches( ) : this.#swatches;

		// the picker works on its own color: it changes it in place
		const picker = new ColorPicker( {
			color: this.#color ? this.#color.clone( ) : new Color( 255, 255, 255 ),
			swatches,
			nullable: this.props.nullable,
			alpha: this.props.alpha,
		} );

		// its closing time tells the swatch's next click that it was open
		const popup = this.#popup = new Popup( { cls: "x4colorinput-popup", autoClose: true, content: picker } );
		popup.on( "closed", ( ) => {
			this.#closedAt = performance.now( );
		} );

		// after the construction: the picker fires a first change when it is built
		// "no color" closes the popup
		picker.on( "change", ev => {
			this.#changed( ev.color ? new Color( ev.value ) : null );

			if( !ev.color ) {
				popup.close( );
			}
		} );

		// under the field, 6px below
		popup.displayNear( this.getBoundingRect( ), "top left", "bottom left", { x: 0, y: 6 } );
	}

	/**
	 * The current color, null when there is none.
	 */
	getColor( ): Color {
		return this.#color;
	}

	/**
	 * The current color as "#rrggbb" ("#rrggbbaa" when it is not opaque),
	 * null when there is none.
	 */
	getValue( ): string {
		return this.#color ? this.#color.toHexString( ) : null;
	}

	/**
	 * Shows another color, or none (null). Does not fire `change`.
	 */
	setColor( color: Color | string ) {
		this.#show( this.#parse( color ) );
	}

	/**
	 * Changes the colors offered in the picker (see props.swatches).
	 */
	setSwatches( swatches: Swatches | ( ( ) => Swatches ) ) {
		this.#swatches = swatches;
	}

	/**
	 * "form-element": a Form reads the value as getValue gives it and writes it with setColor;
	 * always valid.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ): any => {
					return this.getValue( );
				},
				setRawValue: ( v: any ) => {
					this.setColor( v );
				},
				isValid: ( ) => {
					return true;
				}
			};

			return i as unknown as T;
		}

		return super.queryInterface( name );
	}
}
