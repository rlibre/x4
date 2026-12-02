/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file radio.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, EvChange, makeUniqueComponentId } from '../../core/component';
import { EventCallback } from '../../core/core_events';

import { Label } from '../label/label';
import { Input, getRadioOwner } from '../input/input'
import { HBox } from '../boxes/boxes';

import icons from "../assets/icons"

import "./radio.module.scss";

/**
 * Radio events
 */
interface RadioEvents extends ComponentEvents {
	change?: EvChange;		// this radio was checked by the user; value: its value
}

/**
 * Radio properties.
 */
interface RadioProps extends ComponentProps {
	label: string;
	icon?: string;
	name: string;	// all same names are grouped
	value: number | string;	// what the radio gives when it is the one checked
	checked?: boolean;
	change?: EventCallback<EvChange>;
}

/**
 * A radio: the ones with the same name are a group. Its look, by its class (cls): "button"
 * (a button, "button outline" rounded), "danger" (checked in red, its round or its button).
 * Without the round, its input is still reached by Tab.
 *
 * @cssvar
 * ```
 * --radio-background
 * --radio-check-background
 * --radio-check-color
 * --radio-focus
 * --radio-button-border
 * --radio-button-color
 * --radio-button-color-checked
 * --radio-button-background-checked
 * --radio-button-border-checked
 * --radio-button-icon-size
 * --radio-danger-color
 * --radio-danger-background
 * ```
 */
export class Radio extends Component<RadioProps,RadioEvents> {
	static classPrefix = "x4";

	#check: HBox;		// the round: the input and the icon drawn over it
	#input: Input;		// the native radio input, carrying name and value
	#label: Label;		// the text, a <label> for the input

	/**
	 * Builds the radio: its round, then its label.
	 */
	constructor( props: RadioProps ) {
		super( props );

		this.mapPropEvents( props, 'change' );

		// the input and its label, bound by a unique id: a click on the text checks it
		const inputId = makeUniqueComponentId( );
		this.setContent( [
			this.#check = new HBox( {cls:'inner', content: [
				this.#input = new Input( { 
					type:"radio", 
					id: inputId, 
					name: props.name, 
					value: props.value, 
					checked: props.checked,
					dom_events: {
						change: ( ) => this.#on_change( ),
					}
				}),
			]} ),
			this.#label = new Label( { 
				tag: 'label',
				text: props.label, 
				id: undefined, 
				labelFor: inputId, 
				icon: props.icon,
			} ),
		])

		// the drawing of the round, after the input
		this.#check.dom.insertAdjacentHTML( "beforeend", icons.radio );

		this.addDOMEvent('click', (e) => this._on_click(e));	// for outside click
	}

	/**
	 * A click on the radio itself, outside its label and its input, clicks the input.
	 */
	protected _on_click( ev: MouseEvent ) {
		if( ev.target==this.dom ) {
			(this.#input.dom as HTMLInputElement).click( );
			ev.preventDefault();
			ev.stopPropagation();
		}
	}

	/**
	 * The input was checked by the user: fires `change` with the value of this radio.
	 */
	#on_change() {
		this.fire('change', { value:this.getValue() } );
	}

	/**
	 * Checks or unchecks the radio; no `change` event.
	 * @param {boolean} ck new checked value
	 */
	public setCheck(ck: boolean) {
		const d = this.#input.dom as HTMLInputElement;
		d.checked = ck;
	}

	/**
	 * Changes the text of the radio.
	 */
	public setLabel(text: string) {
		this.#label.setText( text );
	}

	/**
	 * Gives the value of this radio (props.value, as a string), checked or not.
	 */
	getValue( ) {
		return this.#input.getValue( );
	}

	/**
	 * Checks the radio of the group that has this value; no `change` event.
	 * It can be called on any radio of the group:
	 *
	 * ie: A, B, C, D, E
	 * A.checkValue( "E" ) is ok, as E.CheckValue("E" )
	 */
	checkValue( vname: string ) {
		// the radios of the group: in the form that holds this one, else in
		// the document
		const owner = getRadioOwner( this.dom );
		const selector = `input[name="${this.props.name}"][value="${vname}"]`;

		const el = owner.querySelector( selector ) as HTMLInputElement;
		if( el ) {
			el.checked = true;
		}
	}
}