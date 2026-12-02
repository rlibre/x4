/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file textarea.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { BaseProps } from '../input/input';
import { Component, ComponentEvents, ComponentProps, EvChange, EvFocus } from '../../core/component';

import { Label } from '../label/label';
import { VBox } from '../boxes/boxes';

import "./textarea.module.scss";
import { IFormElement } from '../../core/core_tools';

/**
 * The properties of a SimpleTextArea.
 */
export interface SimpleTextAreaProps extends BaseProps {
	value?: string;				// the text at start
	resize?: boolean | "none" | "vertical" | "horizontal" | "both";	// the resize handle; true: "both", false: "none" (default none)
	readonly?: boolean;
	trim?: boolean;				// false: the text is read as typed; by default without its leading and trailing spaces
}

export interface TextAreaProps extends SimpleTextAreaProps {
	label?: string;				// the text above the field
}

export interface TextAreaEvents extends ComponentEvents {
	focus: EvFocus;			// the focus comes in or leaves
	change: EvChange;		// each input of the user: value, the text read by getText
}

/**
 * A multi-line text field, alone (see TextArea for one with a label).
 */
export class SimpleTextArea extends Component<SimpleTextAreaProps,TextAreaEvents> {
	static classPrefix = "x4";

	/**
	 * Builds the field from its props: text, resize handle and form attributes.
	 */
	constructor( props: SimpleTextAreaProps ) {
		super( { ...props, tag: "textarea" } );

		this.mapPropEvents( props, "focus", "change" );

		// the text and the attributes of a form field
		this.setAttribute( "name", props.name );
		if( props.value ) {
			this.setText( props.value+'' );
		}

		// none by default (the stylesheet); true: "both", false: "none"
		if( props.resize!==undefined ) {
			this.setStyleValue( "resize", props.resize===true ? "both" : props.resize===false ? "none" : props.resize );
		}

		if( props.readonly ) {
			this.setAttribute( "readonly", true );
		}

		if( props.placeholder ) {
			this.setAttribute( "placeholder", props.placeholder );
		}

		if( props.required ) {
			this.setAttribute( "required", true );
		}

		if( props.autofocus ) {
			this.setAttribute( "autofocus", true );
		}

		// the DOM events turned into focus and change
		this.addDOMEvent( "blur", ( ) => this.fire( "focus", { focus_out: true } ) );
		this.addDOMEvent( "focus", ( ) => this.fire( "focus", { focus_out: false } ) );
		this.addDOMEvent( "input", ( ) => this.fire( "change", { value: this.getText( ) } ) );
	}

	/**
	 * Replaces the text; no event.
	 */
	setText( text: string ) {
		(this.dom as HTMLTextAreaElement).value = text;
	}

	/**
	 * The text, without its leading and trailing spaces unless props.trim is false.
	 */
	getText( ) {
		let text = (this.dom as HTMLTextAreaElement).value;
		if( this.props.trim!==false ) {
			text = text.trim();
		}

		return text;
	}

	/**
	 * Scrolls to the end of the text.
	 */
	scrollToBottom( ) {
		this.dom.scrollTop = this.dom.scrollHeight;
	}

	/**
	 * false when it is required and empty (empty as read by getText).
	 */
	isValid( ) {
		return !this.props.required || this.getText( )!=="";
	}

	/**
	 * "form-element": the value for a form is the text, as read by getText.
	 */
	queryInterface<T>(name: string): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ): any => {
					return this.getText();
				},
				setRawValue: ( v: any ) => {
					this.setText( v );
				},
				isValid: ( ) => {
					return this.isValid( );
				}
			};

			return i as unknown as T;
		}
		
		return super.queryInterface( name );
	}
}

/**
 * A multi-line text field under a label. Its focus and change come from the inner field (the
 * callbacks of the props are given to it).
 *
 * @cssvar
 * ```
 * --textarea-border
 * --textarea-border-focus
 * --textarea-selection
 * --textarea-selection-color
 * --textarea-background
 * --textarea-color
 * --textarea-required
 * ```
 */
export class TextArea extends VBox {
	static classPrefix = "x4";

	#input: SimpleTextArea;		// the field under the label

	/**
	 * Builds the label and the field; the field props go to the field.
	 */
	constructor( props: TextAreaProps ) {
		super( props );

		const { value, resize, readonly, trim, name, placeholder, required, autofocus, focus, change } = props;

		this.setContent( [
			new Label( { text: props.label }),
			this.#input = new SimpleTextArea( { value,resize,readonly,trim,name,placeholder,required,autofocus,focus,change } )
		])
	}

	/**
	 * Replaces the text; no event.
	 */
	setText( text: string ) {
		this.#input.setText( text );
	}

	/**
	 * The text, without its leading and trailing spaces unless props.trim is false.
	 */
	getText( ) {
		return this.#input.getText( );
	}

	/**
	 * Scrolls to the end of the text.
	 */
	scrollToBottom( ) {
		this.#input.scrollToBottom( );
	}

	/**
	 * false when it is required and empty (empty as read by getText).
	 */
	isValid( ) {
		return this.#input.isValid( );
	}

	/**
	 * "form-element": the value for a form is the text, as read by getText.
	 */
	queryInterface<T>(name: string): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ): any => {
					return this.getText();
				},
				setRawValue: ( v: any ) => {
					this.setText( v );
				},
				isValid: ( ) => {
					return this.isValid( );
				}
			};

			return i as unknown as T;
		}
		
		return super.queryInterface( name );
	}
}
