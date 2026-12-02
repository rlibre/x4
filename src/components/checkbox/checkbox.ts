/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file checkbox.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// Checkbox: a box checked or not, with its label.

import { Component, ComponentEvents, ComponentProps, EvChange, makeUniqueComponentId } from '../../core/component';
import { EventCallback } from '../../core/core_events';

import { Input } from '../input/input';
import { Label } from '../label/label';

import icons from "../assets/icons";

import "./checkbox.module.scss"

/**
 * Checkbox events
 */
interface CheckBoxEvents extends ComponentEvents {
	change?: EvChange;		// the user checked or unchecked it: value, the new state
}

/**
 * Checkbox properties.
 */
interface CheckboxProps extends ComponentProps {
	label?: string; 		// The text label for the checkbox; none: its icon alone (with a tooltip)
	icon?: string;			// an icon before its label
	checked?: boolean;		// checked at start
	value?: boolean | number | string;			// the form value when checked; none or a boolean: the form value is the state
	name?: string;			// the name of the field in a form
	change?: EventCallback<EvChange>;	// the user checked or unchecked it
}

/**
 * Checkbox component that can be checked or unchecked.
 * Its look, by its class (cls): "left" (its label on the left), "button" (a button, "button
 * outline" rounded), "danger" (checked in red, its box or its button). Without the box, its
 * input is still reached by Tab.
 *
 * A toggle button is a Checkbox with the class "button":
 * new Checkbox( { cls: "button", icon: icon_bold, tooltip: "Bold", change: ( ev ) => setBold( ev.value ) } )
 *
 * @cssvar
 * ```
 * --checkbox-background-check
 * --checkbox-background-check-hover
 * --checkbox-background-disabled
 * --checkbox-background-disabled-check
 * --checkbox-color-disabled
 * --checkbox-check-border
 * --checkbox-check-border-hover
 * --checkbox-check-color
 * --checkbox-focus
 * --checkbox-button-border
 * --checkbox-button-color
 * --checkbox-button-color-checked
 * --checkbox-button-background-checked
 * --checkbox-button-border-checked
 * --checkbox-button-icon-size
 * --checkbox-danger-color
 * --checkbox-danger-background
 * ```
 */
export class Checkbox extends Component<CheckboxProps,CheckBoxEvents> {
	static classPrefix = "x4";

	readonly _input: Input;		// the input of type checkbox: it holds the state and the form value

	/**
	 * Creates an instance of the Checkbox component.
	 *
	 * @param {CheckboxProps} props - The properties for the checkbox component, including label, checked state, and value.
	 * @example
	 * const checkbox = new Checkbox({ label: 'Accept Terms', checked: true });
	 */
	constructor( props: CheckboxProps ) {
		super( props );

		const inputId = makeUniqueComponentId( );

		this.mapPropEvents( props, 'change' );

		// the input in its box, then the label tied to it by its id
		this.setContent( [
			new Component( {
				cls: 'inner',
				content: [
					this._input = new Input( { 
						type:"checkbox", 
						id: inputId, 
						name: props.name,
						value: props.value,		// sent by a <form> when checked; an x4 Form reads it too, null when unchecked (a boolean value: the state)
						checked: props.checked,
						dom_events: {
							change: ( ) => this.#on_change( ),
						}
					})
				] 
			}),
			new Label( {
				tag: 'label',
				text: props.label,
				icon: props.icon,
				labelFor: inputId,
				id: undefined
			} ),
		])

		// the check mark, drawn in the box
		this.query<Label>( '.inner' ).dom.insertAdjacentHTML( "beforeend", icons.check );

		this.addDOMEvent('click', (e) => this._on_click(e));	// a click outside the label and the input
	}

	/**
	 * A click on the checkbox itself, outside its label and its input: clicks the input, which
	 * toggles it and fires change.
	 */
	protected _on_click( ev: MouseEvent ) {
		if( ev.target==this.dom ) {
			(this._input.dom as HTMLInputElement).click( );
			ev.preventDefault();
			ev.stopPropagation();
		}
	}

	/**
	 * The user changed the state: fires change with the new one.
	 */
	#on_change() {
		this.fire('change', { value:this.getCheck() } );
	}

	/**
	 * @return true when checked
	 */
	public getCheck() {
		return this._input.getCheck();
	}

	/**
	 * Checks (true) or unchecks (false); no event.
	 */
	public setCheck(ck: boolean) {
		this._input.setCheck( ck );
	}

	/**
	 * Replaces the text of the label.
	 */
	public setLabel(text: string) {
		this.query<Label>('label').setText( text );
	}

	/**
	 * Checks an unchecked box, unchecks a checked one; no event.
	 */
	public toggle() {
		this.setCheck( !this.getCheck() );
	}

}