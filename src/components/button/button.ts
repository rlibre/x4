/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file button.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, EvClick } from "../../core/component"
import { EventCallback } from '../../core/core_events';
import { isFunction, UnsafeHtml } from '../../core/core_tools';

import { Icon } from "../icon/icon"
import { Menu, MenuElement } from '../menu/menu';

import "./button.module.scss";

/**
 * Button events.
 */
interface ButtonEvents extends ComponentEvents {
	/**
	 * Fired when the button is clicked; `repeat` counts the repeats of a held autorepeat button.
	 * ex: myButton.on( "click", ( e: EvClick ) => { console.log( "click") } );
	 */
	click: EvClick;
}

/**
 * Button properties.
 */
export interface ButtonProps extends ComponentProps {
	/** Text or HTML content of the button */
	label?: string | UnsafeHtml;

	/** Icon identifier to display */
	icon?: string;

	/**
	 * The tabindex attribute of the button.
	 * - `false` or absent: no tabindex attribute (a button is in the tab order by default)
	 * - `number` to set specific tab index
	 */
	tabindex?: boolean | number;

	/**
	 * Enable auto-repeat behavior when button is held down.
	 * - `true` uses default 200ms repeat interval
	 * - `number` specifies custom repeat interval in milliseconds
	 *
	 * Held down, a first click comes after 500ms, then one at each interval. A press released
	 * before 500ms clicks once, at the release. Such a button opens no menu.
	 */
	autorepeat?: number | boolean;

	/**
	 * Callback function invoked when button is clicked
	 * cf. ButtonEvents
	 */
	click?: EventCallback<EvClick>;

	/**
	 * A menu that a click opens under the button, in place of the click event.
	 * A function is called at each click: it gives the items of that time.
	 * The button gets the class "with-menu".
	 *
	 * @example
	 * new Button( { label: "File", menu: [ { text: "Open", click: open }, "-", { text: "Quit", click: quit } ] } );
	 */
	menu?: MenuElement[] | (( ) => MenuElement[]);
}

/**
 * Represents a clickable button component.
 * 
 * @cssvar
 * ```
 * 	--button-background
 * 	--button-color
 * 	--button-background-hover
 * 	--button-color-hover
 * 	--button-background-active
 * 	--button-color-active
 * 	--button-background-focus
 * 	--button-color-focus
 * 	--button-background-disabled
 * 	--button-color-disabled
 * 	--button-icon-color
 * 	--ol-button-background
 * 	--ol-button-color
 * 	--ol-button-border
 * 	--ol-button-icon-color
 * 	--ol-button-background-hover
 * 	--ol-button-color-hover
 * 	--ol-button-background-active
 * 	--ol-button-color-active
 * 	--ol-button-color-disabled
 * 	--ol-button-border-focus
 * 	--ol-button-color-focus
 * ```
 * the --ol-button-* variables are the ones of the outline buttons
 */
export class Button extends Component<ButtonProps,ButtonEvents> {
	static classPrefix = "x4";

	#text: Component;		// the label, after the icon
	#held = false;			// the button held clicked by itself (500ms): its release clicks no more

	/**
	 * Create a new Button.
	 *
	 * @param {ButtonProps} props - Configuration options such as `label`, `icon`, `tabindex`, `autorepeat`, and `click`.
	 *
	 * @example
	 * const btn = new Button({
	 *   label: "Save",
	 *   icon: "check",
	 *   click: () => console.log("clicked"),
	 * });
	 */
	constructor( props: ButtonProps ) {
		super( { ...props, tag: 'button', content: null } );

		// a button, not a submit: in a <form>, Enter in a field would click the first submit
		if( !props.attrs?.type ) {
			this.setAttribute( "type", "button" );
		}

		this.mapPropEvents( props, 'click' );

		// an autorepeat button clicks from the pointer, the others from the DOM click
		if( props.autorepeat ) {
			this.addDOMEvent('pointerdown', (e) => this._on_mouse(e) );
			this.addDOMEvent('pointerup', (e) => this._on_mouse(e) );
		}
		else {
			this.addDOMEvent('click', (e) => this._on_click(e));
		}

		this.addDOMEvent('keydown', (e) => this._on_keydown(e) );

		// the icon, then the label
		this.setContent( [
			new Icon( { id: "icon", iconId: this.props.icon } ),
			this.#text = new Component( { id: "label" } ),
		] );

		this.setText( props.label );

		// false or absent: no tabindex attribute
		if( props.tabindex!==false ) {
			this.setAttribute( 'tabindex', props.tabindex );
		}

		if( props.menu ) {
			this.addClass( "with-menu" );
		}
	}

	/**
	 * A DOM click: opens the menu under the button when there is one, else fires `click`.
	 * @internal
	 */
	protected _on_click( ev: MouseEvent ) {

		// the menu, its items asked now when given by a function, left-aligned under the button
		if (this.props.menu) {
			let menu = new Menu({
				items: isFunction(this.props.menu) ? this.props.menu() : this.props.menu
			});
		
			let rc = this.getBoundingRect();
			menu.displayNear(rc, 'top-left', 'bottom-left' );
		}
		else {
			this.fire('click', {} );
		}

		// the click stops here
		ev.preventDefault();
		ev.stopPropagation();
	}

	/**
	 * Pointer down or up on an autorepeat button: held, it fires `click` after 500ms, then at
	 * each interval with `repeat` counting; the release stops the repeat. A press released
	 * before 500ms fires `click` at the release.
	 * @internal
	 */
	protected _on_mouse( e: PointerEvent ) {

		// down: the pointer is captured, a first click after 500ms, then one per interval
		if( e.type=='pointerdown' ) {
			this.dom.setPointerCapture( e.pointerId );
			this.#held = false;

			// the interval, in ms
			const rt = this.props.autorepeat===true ? 200 : this.props.autorepeat as number;

			this.setTimeout( 'repeat', 500, ( ) => {
				this.#held = true;
				this.fire( "click", {} );

				let count = 0;
				this.setInterval( 'repeat', rt, ( ) => {
					count++;
					this.fire( "click", {repeat:count} );
				})
			} );
		}
		// up: the timer of either step stops (same name); a short press clicks now
		else {
			this.clearTimeout( 'repeat' );

			if( !this.#held ) {
				this.fire("click", {} );
			}
		}
	}

	/**
	 * Activate the button as if it was clicked by a user: a DOM click, so an autorepeat button
	 * fires nothing.
	 *
	 * @example
	 * button.click();
	 */
	click( ) {
		(this.dom as HTMLButtonElement).click( );
	}

	/**
	 * Enter clicks the button once; its default action is prevented.
	 * @internal
	 */
	protected _on_keydown( e: KeyboardEvent ) {
		if( e.key=='Enter' ) {
			this.click( );
			e.preventDefault( );
		}
	}

	/**
	 * Set or change the button label; an empty one gives the label the class "empty".
	 *
	 * @param {string | UnsafeHtml} text - Text content or unsafe HTML.
	 *
	 * @example
	 * button.setText("Confirm");
	 * button.setText(new UnsafeHtml("<strong>OK</strong>"));
	 * button.setText( unsafe`<strong>OK</strong>` );
	 */
	public setText( text: string | UnsafeHtml ) {
		this.#text.setContent( text );
		this.#text.setClass( "empty", !text );
	}

	/**
	 * Set or change the icon displayed by the button.
	 *
	 * @param {string} icon - Icon identifier to associate with the button.
	 *
	 * @example
	 * button.setIcon("arrow-right");
	 */
	public setIcon( icon: string ) {
		this.query<Icon>( "#icon" ).setIcon( icon );
	}

}
