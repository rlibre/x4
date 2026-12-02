/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file combobox.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, EvClick, EvSelectionChange, makeUniqueComponentId } from '../../core/component';
import { IComponentInterface, IFormElement, kbNav } from '../../core/core_tools';
import { EventCallback } from '../../core/core_events';

import { Listbox, ListboxID, ListItem } from '../listbox/listbox';
import { Popup, PopupEvents, PopupProps } from '../popup/popup';
import { Label } from '../label/label';
import { Input } from '../input/input';
import { Button } from '../button/button';
import { HBox } from '../boxes/boxes';

import "./combobox.module.scss";
import icon from "./updown.svg";

interface DropdownEvents extends PopupEvents {
	click: EvClick;		// a click in the list; context: the id of the item, undefined outside the items
}

interface DropdownProps extends Omit<PopupProps,"content"> {
	items: ListItem[];
	renderer?: ( item: ListItem ) => Component;		// draws an item, instead of its text
}

/**
 * A popup with a list of items, opened under a field. A press in it leaves the focus where it
 * is. Fires click for a click in the list.
 */
export class DropdownList extends Popup<DropdownProps,DropdownEvents> {
	static classPrefix = "x4";

	#list: Listbox;		// the list of the items

	/**
	 * Builds the popup and its list, not shown.
	 */
	constructor( props: DropdownProps ) {
		super( props );

		this.#list = new Listbox( { items: props.items, renderer: props.renderer } );
		this.setContent( this.#list );

		// a press in the popup does not take the focus from the field, and goes no further
		this.addDOMEvent( "mousedown", ( ev: Event ) => {
			ev.stopImmediatePropagation( );
			ev.stopPropagation( );
			ev.preventDefault( );
		}, true );

		// the clicks of the list are the popup's
		this.#list.on( "click", ( ev ) => {
			this.fire( "click", ev );
		})
	}

	/**
	 * The list of the items.
	 */
	getList( ) {
		return this.#list;
	}
}

interface ComboboxEvents extends ComponentEvents {
	selectionChange: EvSelectionChange;		// an item was chosen, or none is any more (empty)
}

interface ComboboxProps extends Omit<ComponentProps,"content"> {
	label?: string;
	name?: string;
	value?: ListboxID;				// the id of the item chosen at start
	labelWidth?: number | string;
	readonly?: boolean;				// false: a text can be typed, it filters the list (true by default)
	required?: boolean;
	items: ListItem[];

	/** draws an item of the list, instead of its text. The field still shows the text of the item that is chosen. */
	renderer?: ( item: ListItem ) => Component;

	selectionChange?: EventCallback<EvSelectionChange>,
}

/**
 * A field with a list of items to choose from, opened under it by a click or the arrows. Read
 * only by default; with readonly false, the text typed filters the list. Fires selectionChange.
 *
 * @cssvar
 * ```
 * --dropdown-border
 * --dropdown-background
 * --combobox-border
 * --combobox-border-focus
 * --combobox-btn-background
 * --combobox-btn-color
 * --combobox-btn-color-hover
 * --combo-tree-indent
 * ```
 */
export class Combobox extends Component<ComboboxProps,ComboboxEvents> {
	static classPrefix = "x4";

	#popup: DropdownList;		// the list of the items
	#input: Input;				// the field, the text of the item chosen
	#button: Button;			// the button that opens the list
	#prevent_close = false;		// true while the arrows choose: the list stays open
	#edit: HBox;				// the field and its button, the list opens under it
				
	/**
	 * Builds the label, the field, its button and the list, on props.value when given (no
	 * event).
	 */
	constructor( props: ComboboxProps ) {
		super( props );

		// the label points to the input by its id
		const id = makeUniqueComponentId( );

		this.mapPropEvents( props, "selectionChange" );

		const readonly = props.readonly===false ? false : true;	// read only unless props.readonly is false

		this.setContent( [
			new HBox( { id: "label", content: new Label( { tag: "label", text: props.label, labelFor: id, width: props.labelWidth } ) } ),
			this.#edit  = new HBox( { id: "edit", content: [
				this.#input  = new Input( { id, type: "text", value: "", readonly: readonly, required: props.required }),
				this.#button = new Button( { icon: icon, tabindex: -1 } )
			]} ),
		])

		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		if( props.required ) {
			this.setAttribute( "required", true );
		}

		// a click on an item chooses it
		this.#popup = new DropdownList( { items: props.items, renderer: props.renderer } );
		this.#popup.on( "click", ( ev ) => {
			const sel = ev.context as ListboxID;
			if( sel!==undefined ) {	// a click outside the items has no id
				this.#choose( sel, true );
			}
		});

		// the item at start, told to no one
		if( props.value!==undefined && props.value!==null ) {
			this.#choose( props.value, false );
		}

		// a click opens the list, a text typed filters it, the arrows choose
		this.#button.addDOMEvent( "click", ( ) => this.#on_click( ) );
		this.#input.addDOMEvent( "input", ( ) => this.#on_input( ) );
		this.#input.addDOMEvent( "keydown", ( ev ) => this.#on_key( ev ) );

		this.setDOMEvents( {
			focusout: ( ) => this.#on_focusout( ),
			click: ( ) => this.#on_click( ),
		})
	}

	/**
	 * Chooses the item of id sel (by a click, the arrows or the props): selected in the list, its
	 * text in the field; the list closes, unless the arrows chose. notify: fires selectionChange.
	 */
	#choose( sel: ListboxID, notify: boolean ) {
		// an unknown id changes neither the list nor the field
		const list = this.#getList( );
		const itm = list.getItem( sel );
		if( itm ) {
			list.select( sel, false );
			this.#input.setValue( itm.text as string );
		}

		if( !this.#prevent_close ) {
			this.#popup.show( false );
		}

		if( notify ) {
			this.fire( "selectionChange", { selection: [sel], empty: false } );
		}
	}

	/**
	 * The keys: Enter and Escape close the open list; ↑ ↓ open it, or choose the item before or
	 * after at once. A key used is not passed on.
	 */
	#on_key( ev: KeyboardEvent ) {
		switch( ev.key ) {
			// closes the open list; closed, the key is not for us
			case "Enter":
			case "Escape": {
				if( this.#popup.isOpen( ) ) {
					this.#popup.show( false );
					break;
				}

				return;
			}

			// the list stays open while the arrows choose
			case "ArrowUp": {
				this.#prevent_close = true;
				if( !this.#popup.isOpen( ) ) {
					this.showDropDown( );
				}
				else {
					// the item reached is chosen at once
					const list = this.#getList( );
					list.navigate( kbNav.prev );
					const [sel] = list.getSelection( );
					if( sel!==undefined ) {
						this.#choose( sel, true );
					}
				}

				this.#prevent_close = false;
				break;
			}

			case "ArrowDown": {
				this.#prevent_close = true;
				if( !this.#popup.isOpen( ) ) {
					this.showDropDown( );
				}
				else {
					// the item reached is chosen at once
					const list = this.#getList( );
					list.navigate( kbNav.next );
					const [sel] = list.getSelection( );
					if( sel!==undefined ) {
						this.#choose( sel, true );
					}
				}

				this.#prevent_close = false;
				break;
			}

			default: {
				return;
			}
		}

		// the key was used here
		ev.preventDefault( );
		ev.stopPropagation( );
	}

	/**
	 * The user typed: the list opens, filtered by the text; the item chosen is dropped when the
	 * text is no longer its own.
	 */
	#on_input( ) {
		if( !this.#popup.isOpen( ) ) {
			this.showDropDown( );
		}

		// the text typed is no longer the one of the item chosen: none is chosen
		const list = this.#getList( );
		const sel = this.getSelection( );
		if( sel!==undefined ) {
			const itm = list.getItem( sel );
			if( !itm || itm.text!==this.#input.getValue( ) ) {
				list.clearSelection( false );
				this.fire( "selectionChange", { selection: [], empty: true } );
			}
		}

		// the items that contain the text, case ignored
		list.filter( this.#input.getValue( ) );
	}

	/**
	 * The focus left the combobox: the list closes.
	 */
	#on_focusout( ) {
		this.#popup.show( false );
	}
	
	/**
	 * A click on the combobox or its button opens the list.
	 */
	#on_click( ) {
		this.showDropDown( );
	}

	/**
	 * Opens the list under the field, at least as wide, its selected item in view; nothing when
	 * disabled.
	 */
	showDropDown( ) {
		if( this.isDisabled() ) {
			return;
		}
		
		const rc = this.#edit.getBoundingRect( );
		this.#popup.setStyleValue( "minWidth", rc.width+"px" );
		this.#popup.displayNear( rc, "top left", "bottom left", {x:0,y:6} );
		this.#popup.getList().ensureSelectionVisible( );
	}

	/**
	 * Replaces the items of the list; the selection and the text are cleared, no event.
	 */
	setItems( items: ListItem[] ) {
		const list = this.#getList( );
		list.setItems( items );
		this.setValue( "" ); 
	}

	/**
	 * The text of the field, not the id of the item chosen.
	 */
	getValue( ) {
		return this.#input.getValue( );
	}

	/**
	 * Writes a text in the field; the selection does not change.
	 */
	setValue( value: string ) {
		this.#input.setValue( value );
	}

	/**
	 * Selects the item of id index and writes its text in the field; the combobox fires no
	 * selectionChange.
	 */
	selectItem( index: ListboxID ) {
		const list = this.#getList( );
		list.select( index );
		// no item (null...): the text is emptied too
		const el = list.getItem( index );
		this.setValue( el ? el.text as string : "" );
	}

	/**
	 * The id of the item chosen; undefined: none.
	 */
	getSelection( ) {
		const [sel] = this.#getList( ).getSelection( );
		return sel;
	}

	/**
	 * The list of the popup.
	 */
	#getList( ) {
		return this.#popup.getList( );
	}

	/**
	 * As a form element, the value of the combobox is the id of the item chosen; it is valid
	 * when its input is.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ): any => {
					return this.getSelection();
				},
				setRawValue: ( v: any ) => {
					this.selectItem(v);
				},
				isValid: ( ) => {
					return this.#input.isValid();
				}
			};

			return i as unknown as T;
		}
		
		return super.queryInterface( name );
	}

	/**
	 * The input of the field.
	 */
	getInput( ) {
		return this.#input;
	}
}
