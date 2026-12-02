/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file select.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2025 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvents, ComponentProps, EvChange, EvFocus  } from '../../core/component';
import { IComponentInterface, IFormElement, isArray } from '../../core/core_tools';

import { ListboxID, ListItem } from '../components';

import "./select.module.scss"

/**
 * The properties of a Select.
 */
export interface SelectProps extends ComponentProps {
	name?: string;						// the name of the field in a form
	value?: ListboxID;					// the id of the item selected at start
	items: ListItem[];					// the options, in order: id and text, cls on the option
	multiple?: boolean;					// several items can be selected; the form value is then an array of ids
	required?: boolean;					// the form is not valid without a selection
	change?: EventCallback<EvChange>;	// the user selected another item
	focus?: EventCallback<EvFocus>;		// the focus comes in or leaves
}

interface SelectEvents extends ComponentEvents {
	focus: EvFocus;			// the focus comes in or leaves
	change: EvChange;		// the user selected another item: value, the id of the first selected
}

/**
 * A native select: a closed list of items, one or several selected.
 * See Combobox for a drop-down drawn by x4.
 *
 * @cssvar
 * ```
 * --select-border
 * --select-border-focus
 * --select-background
 * --select-color
 * --select-arrow-color
 * ```
 */
export class Select extends Component<SelectProps,SelectEvents> {
	static classPrefix = "x4";

	#items: ListItem[];		// the items, in the order of the options

	/**
	 * Builds the select with its options, and selects props.value if given.
	 */
	constructor( props: SelectProps ) {
		super( { tag: "select", ...props } );

		// the attributes of a form field
		this.mapPropEvents( props, "focus", "change" );
		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		if( props.multiple ) {
			this.setAttribute( "multiple", true );
		}

		if( props.required ) {
			this.setAttribute( "required", true );
		}

		// the options, then the DOM events turned into focus and change
		this.setItems( props.items );

		this.addDOMEvent( "blur", ( e ) => {
			this.#on_focus(e,true);
		} );
		this.addDOMEvent( "focus", ( e ) => {
			this.#on_focus(e,false);
		} );
		this.addDOMEvent( "input", ( e ) => {
			this.#on_change(e as InputEvent);
		});

		// the value at start
		if( props.value!==undefined ) {
			this.setValue( props.value );
		}
	}

	/**
	 * Fires focus (focus_out true on a blur); a listener that prevents its default prevents the
	 * DOM event's.
	 */
	#on_focus( ev: FocusEvent, focus_out: boolean ) {
		const event: EvFocus = { focus_out }
		this.fire( "focus", event );

		if( event.defaultPrevented ) {
			ev.preventDefault( );
		}
	}

	/**
	 * The user changed the selection: fires change with the id of the first selected item; a
	 * listener that prevents its default prevents the DOM event's.
	 */
	#on_change( ev: InputEvent ) {

		const event: EvChange = { value: this.getValue() };
		this.fire( "change", event );

		if( event.defaultPrevented ) {
			ev.preventDefault( );
		}
	}

	/**
	 * Replaces the options; the items selected before stay selected when their id is still there.
	 */
	setItems( items: ListItem[] ) {
		// the selection kept by ids, before the options change
		const sel = this.#items ? this.getSelValues( ) : [];

		// a copy of the list: the option of index i is the item i
		this.#items = [...items];
		this.setContent( items.map( x => {
			return new Component( {
				tag: "option",
				cls: x.cls ? "select-option "+x.cls : "select-option",
				attrs: { value: x.id },
				content: x.text,
			});
		} ));

		// the selection given back
		if( sel.length ) {
			this.setSelValues( sel );
		}
	}

	/**
	 * The id of the selected item (the first one when multiple); undefined when none.
	 */
	public getValue( ) : ListboxID {
		const el = (this.dom as HTMLSelectElement);
		const sel = this.#items[el.selectedIndex];
		return sel?.id;
	}

	/**
	 * Selects the item of this id, alone; an unknown id leaves nothing selected. No event.
	 */
	public setValue( value: ListboxID ) {
		const el = (this.dom as HTMLSelectElement);
		el.selectedIndex = this.#items.findIndex( x => x.id===value );
	}

	/**
	 * @returns all selected ids (multiple), in the order of the items
	 */
	public getSelValues( ) : ListboxID[] {
		const el = (this.dom as HTMLSelectElement);
		return Array.from( el.selectedOptions ).map( o => this.#items[o.index].id );
	}

	/**
	 * Selects the items of these ids and unselects the others; no event.
	 * @param values ids to select (multiple)
	 */
	public setSelValues( values: ListboxID[] ) {
		const el = (this.dom as HTMLSelectElement);
		this.#items.forEach( ( x, i ) => {
			el.options[i].selected = values.includes( x.id );
		});
	}

	/**
	 * "form-element": the value for a form, an id, or an array of ids when multiple; valid by
	 * the browser's rules (required).
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ): any => {
					return this.props.multiple ? this.getSelValues() : this.getValue();
				},
				setRawValue: ( v: any ) => {
					isArray(v) ? this.setSelValues(v) : this.setValue(v);
				},
				isValid: ( ) => {
					return (this.dom as HTMLSelectElement).checkValidity();
				}
			};

			return i as unknown as T;
		}

		return super.queryInterface( name );
	}
}
