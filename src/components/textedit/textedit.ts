/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file textedit.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, makeUniqueComponentId } from '../../core/component';
import { UnsafeHtml } from '../../core/core_tools';

import { BoxProps, HBox } from '../boxes/boxes';
import { DateProps, Input, InputProps, NumberProps, TextInputProps, TimeProps } from "../input/input"
import { Label } from '../label/label';

import "./textedit.module.scss";

//@todo: disabled

/**
 * The props of the input, by its type: text, number, date or time.
 */
type TextEditInputs = TextInputProps | NumberProps | DateProps | TimeProps;

export interface TextEditBase {
	label: string | UnsafeHtml;
	labelWidth?: number;			// width of the label part
	inputWidth?: number;			// width of the input
	inputId?: string;				// id of the input, that the label points to; none: a unique one
	inputGadgets?: Component[];		// components after the input, in its box (buttons...)
	inputAttrs?: any;				// HTML attributes set on the input
}

export type TextEditProps = TextEditInputs & TextEditBase;

/**
 * A label and an input on a line, the gadgets after the input. The props of the input are given
 * with the others: the input takes them all but the ones of the box (cls, style, tooltip, hidden,
 * flex, stretch, height).
 *
 * @cssvar
 * ```
 * --textedit-border
 * --textedit-border-focus
 * --textedit-required
 * --textedit-btn-background
 * --textedit-btn-color
 * --textedit-btn-color-hover
 * --textedit-color-disabled
 * ```
 */
export class TextEdit<E extends ComponentEvents = ComponentEvents> extends HBox<BoxProps,E> {
	static classPrefix = "x4";

	#input: Input;		// the field

	/**
	 * Builds the label, the input and its gadgets. props.inputId is set when missing.
	 */
	constructor( props: TextEditProps ) {
		// dom_events are for the input (focus, blur, keydown...): not on the box too,
		// where keydown would run a second time, and focus never (it does not bubble).
		// They are set when the input is made, before the handlers of Input and of the class
		// (the keys of an AutoComplete): they run first. To run after them, add a handler to
		// getInput( ) once the component is made.
		super( { ...props, dom_events: undefined } );

		// the label needs the id of the input
		if( !props.inputId ) {
			props.inputId = makeUniqueComponentId()
		}

		// on the box too: its style puts a star before the label
		if( props.required ) {
			this.setAttribute( "required", true );
		}

		const gadgets = props.inputGadgets ?? [];
		gadgets.forEach( g => {
			g.addClass( "gadget" );
		})

		const iprops: InputProps = { ...props, id: props.inputId, attrs: props.inputAttrs, width: props.inputWidth };

		// the props of the box stay on it: given to the input too, a style would be put
		// twice, a tooltip twice, the height of the box on the field...
		delete iprops.cls;
		delete iprops.style;
		delete iprops.tooltip;
		delete iprops.hidden;
		delete iprops.flex;
		delete iprops.stretch;
		delete iprops.height;

		// the label part only when there is a label
		this.setContent( [
			props.label ? new HBox( { id: "label", width: props.labelWidth, content: [
				new Label( { tag: "label", text: props.label, labelFor: props.inputId } ),
			]}) : null,
			new HBox( { id: "edit", content: [
				this.#input = new Input( iprops ),
				...gadgets,
			]})
		])
	}

	/**
	 * Gives the text of the input.
	 */
	getValue( ) {
		return this.#input.getValue( );
	}

	/**
	 * Sets the text of the input.
	 */
	setValue( value: string ) {
		this.#input.setValue( value );
	}

	/**
	 * Gives the input itself.
	 */
	getInput( ) {
		return this.#input;
	}
}
