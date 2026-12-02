/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file form.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { IFormElement } from '../../core/core_tools';
import { ComponentEvents } from '../../core/component';
import { Box, BoxProps } from '../boxes/boxes';

import "./form.module.scss"

export type FormValues = Record<string,any>;

export interface FormProps extends BoxProps {
	autoComplete?: boolean;		// false: the browser proposes no past entries in the fields
}

/**
 * Checks the values of a form; is_valid is false when a field is not valid. It may change
 * values: the fields show them. Returns false to refuse the values.
 */
type ValidationFn = ( values: FormValues, is_valid: boolean ) => boolean;

/**
 * A <form> whose named fields are read and written together by their names.
 *
 * @cssvar
 * ```
 * --form-background
 * ```
 */
export class Form<P extends FormProps = FormProps, E extends ComponentEvents = ComponentEvents> extends Box<P,E> {
	static classPrefix = "x4";

	#validator: ValidationFn;		// checks the values in validate; none until setValidator

	/**
	 * Builds the form; the browser never sends it.
	 */
	constructor( props: P ) {
		super( { tag: "form", ...props } );

		// read by getValues, never sent by the browser (Enter in its only field would send it)
		this.addDOMEvent( "submit", ( ev ) => ev.preventDefault( ) );

		// flex false: the form keeps the height of its content instead of filling its parent
		if( props.flex===false ) {
			this.addClass( "no-flex" );
		}

		if( props.autoComplete!==undefined ) {
			this.setAutoComplete( props.autoComplete );
		}
	}

	/**
	 * Every element of the form that has a name, as components.
	 */
	#get_inputs( ) {
		return this.queryAll( "[name]" );
	}

	/**
	 * Writes the values in the fields of the same name; a field whose name is not in values
	 * is left as it is.
	 */
	setValues( values: FormValues ) {
		const items = this.#get_inputs( );

		// only the fields that are form elements
		items.forEach( x => {
			const ifx = x.queryInterface( "form-element" ) as IFormElement;
			
			if( ifx ) {
				const nme = x.getAttribute( "name" );
				if( Object.prototype.hasOwnProperty.call(values,nme) ) {
					ifx.setRawValue( values[nme] );
				}
			}
		});

	}

	/**
	 * Reads the values of the fields, by their names; no check is made.
	 */
	getValues<T extends FormValues = FormValues>( ): T {
		const result: any = {}
		const items = this.#get_inputs( );

		// only the fields that are form elements; the radios of a group give the same value
		items.forEach( x => {
			const ifx = x.queryInterface( "form-element" ) as IFormElement;
			
			if( ifx ) {
				const nme = x.getAttribute( "name" );
				result[nme] = ifx.getRawValue( );
			}
		});

		return result as T;
	}

	/**
	 * Lets the browser propose past entries in the fields, or not.
	 */
	setAutoComplete( on = true ) {
		// on the <form>: its fields without an autocomplete of their own follow it,
		// those added later too
		this.setAttribute( "autocomplete", on ? "on" : "off" );
	}

	/**
	 * Sets the function that checks the values in validate; from then on, the form is
	 * validated each time a field loses the focus.
	 */
	setValidator( validator: ValidationFn ) {

		// focusout: once, the first time
		if( !this.#validator ) {
			// live validation of the values; its result is not used
			this.addDOMEvent( "focusout", ( ) => this.validate() );
		}

		this.#validator = validator;
	}

	/**
	 * Reads and checks the values: null when the validator refuses them or, without a
	 * validator, when a field is not valid.
	 */
	validate( ): FormValues {

		// the values, and whether every field is valid
		const items = this.#get_inputs( );

		let result: FormValues = {};
		let is_valid = true;

		for( let x of items ) {
			const ifx = x.queryInterface( "form-element" ) as IFormElement;
			
			if( ifx ) {
				const nme = x.getAttribute( "name" );
				result[nme] = ifx.getRawValue( );
				if( !ifx.isValid() ) {
					is_valid = false;
				}
			}
		}

		// a validator decides, on a copy it may change; the values it changed go back to the fields
		if( this.#validator ) {
			let new_values = {...result};
			if( !this.#validator( new_values, is_valid ) ) {
				return null;
			}

			// the elements already found: a select, a textarea, a rating... every radio of a group
			for( const x of items ) {
				const name = x.getAttribute( "name" );
				if( new_values[name] != result[name] ) {
					const ifx = x.queryInterface( "form-element" ) as IFormElement;
					if( ifx ) {
						ifx.setRawValue( new_values[name] );
					}
				}
			}

			result = new_values;
		}
		else if( !is_valid ) {
			result = null;
		}

		return result;
	}
}
