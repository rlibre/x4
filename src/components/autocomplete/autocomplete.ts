/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file autocomplete.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, EvChange } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { kbNav } from '../../core/core_tools';

import { HBox } from '../boxes/boxes';
import { DropdownList } from '../combobox/combobox';
import { TextInputProps } from '../input/input';
import { SimpleText } from '../label/label';
import { ListboxID, ListItem } from '../listbox/listbox';
import { TextEdit, TextEditBase } from '../textedit/textedit';

import "./autocomplete.module.scss"

/**
 * Fired when suggestions are needed for a text.
 * setItems can be called later (async), late answers are ignored.
 */
export interface EvSearch extends ComponentEvent {
	text: string;								// the text to search
	setItems: ( items: ListItem[] ) => void;	// gives the suggestions; none: the list closes
}

/**
 * Fired when the value validated changes: an item picked, or the text typed when the field is
 * left.
 */
export interface EvAutoCompleteChange extends EvChange {
	item: ListItem;		// picked item, null for a free text
}

interface AutoCompleteEvents extends ComponentEvents {
	search: EvSearch;
	change: EvAutoCompleteChange;
}

export interface AutoCompleteProps extends Omit<TextInputProps,"type"|"change">, TextEditBase {
	search: EventCallback<EvSearch>;					// asked for the suggestions of a text
	change?: EventCallback<EvAutoCompleteChange>;		// the value validated changed

	/** only a picked item (or nothing) is accepted, default false: free text is kept */
	strict?: boolean;

	/** what is written in the field when an item is picked (default "text") */
	itemValue?: "text" | "id";

	/** delay between the last key and the search, in ms (default 250) */
	delay?: number;

	/** number of chars typed needed to start a search (default 1); ↓ searches whatever the length */
	minChars?: number;

	/** custom renderer for the suggestions */
	renderer?: ( item: ListItem ) => Component;
}

/**
 * Draws a suggestion as its id, then its text.
 */
const render_id_item = ( item: ListItem ) => {
	return new HBox( {
		cls: item.cls,
		content: [
			new SimpleText( { cls: "id", text: item.id+"" } ),
			new SimpleText( { cls: "text", text: item.text } ),
		]
	});
}

/**
 * Text field with suggestions asked on demand (search event).
 *
 * Keys: ↓ (or ↑), the list closed, opens it: the suggestions found last, or else a search of
 * the text as it is, whatever its length (minChars is for typing). The list open: ↑ ↓ choose,
 * Enter picks, Escape closes.
 *
 * @example
 * new AutoComplete( {
 *   label: "Customer",
 *   strict: true,
 *   search: async ( ev ) => {
 *     const rows = await api.searchCustomers( ev.text );
 *     ev.setItems( rows.map( r => ( { id: r.id, text: r.name } ) ) );
 *   },
 *   change: ( ev ) => console.log( ev.value, ev.item ),
 * })
 */
export class AutoComplete extends TextEdit<AutoCompleteEvents> {
	static classPrefix = "x4";

	#popup: DropdownList;	// the list of the suggestions

	#strict: boolean;		// only a picked item (or nothing) is accepted
	#by_id: boolean;		// a picked item writes its id in the field, not its text
	#delay: number;			// between the last key and the search, in ms
	#min_chars: number;		// the length of text that starts a search

	#text: string;		// last validated text
	#item: ListItem;	// last picked item (null: free text)
	#seq: number;		// search sequence, to ignore late answers
	#count: number;		// number of suggestions in the list; 0: none, or they were for another text

	/**
	 * Builds the field and its list of suggestions, empty.
	 */
	constructor( props: AutoCompleteProps ) {
		// the change of the input (each key) starts the search, our change event is fired on validation
		super( { ...props, type: "text", change: ( ) => this.#on_input( ) } );

		// the options, and nothing validated but the text given
		this.#strict = !!props.strict;
		this.#by_id = props.itemValue=="id";
		this.#delay = props.delay ?? 250;
		this.#min_chars = props.minChars ?? 1;

		this.#text = this.getInput( ).getValue( );
		this.#item = null;
		this.#seq = 0;
		this.#count = 0;

		// props.change and props.search listen to the events of the control
		this.mapPropEvents( props, 'change', 'search' );

		// the list draws the items by props.renderer, else as id and text with itemValue "id";
		// a click on an item picks it
		this.#popup = new DropdownList( {
			cls: "autocomplete",
			items: [],
			renderer: props.renderer ?? ( this.#by_id ? render_id_item : undefined )
		} );

		this.#popup.on( "click", ( ev ) => {
			const item = this.#popup.getList( ).getItem( ev.context as ListboxID );
			if( item ) {
				this.#pick( item );
			}
		});

		// the keys of the list, and the validation when the focus leaves the field
		this.getInput( ).addDOMEvent( "keydown", ( ev ) => this.#on_key( ev ) );

		this.addDOMEvent( "focusout", ( ev ) => this.#on_focusout( ev ) );
	}

	/**
	 * The user changed the text: a search after the delay, or the list closed when the text is
	 * too short.
	 */
	#on_input( ) {
		const text = this.getInput( ).getValue( );

		// pending answers are obsolete
		this.#seq++;

		if( text.length<this.#min_chars ) {
			this.clearTimeout( "search" );
			this.#popup.show( false );

			// the suggestions were for another text: ↓ asks for new ones
			this.#count = 0;
			return;
		}

		// a new key restarts the delay
		this.setTimeout( "search", this.#delay, ( ) => this.#search( text ) );
	}

	/**
	 * Fires search for text; only the answer to the last search is shown.
	 */
	#search( text: string ) {
		const seq = ++this.#seq;

		const setItems = ( items: ListItem[] ) => {
			// a newer search was started (or the field was left)
			if( seq!=this.#seq ) {
				return;
			}

			this.#setItems( items ?? [] );
		}

		this.fire( "search", { text, setItems } );
	}

	/**
	 * Puts the suggestions found in the list, and opens it; no suggestion closes it.
	 */
	#setItems( items: ListItem[] ) {
		// the selection of the list is cleared with its items
		const list = this.#popup.getList( );
		list.setItems( items );
		this.#count = items.length;

		if( !items.length ) {
			this.#popup.show( false );
			return;
		}

		this.showDropDown( );

		// strict: Enter picks the first suggestion
		if( this.#strict ) {
			list.navigate( kbNav.first );
		}
	}

	/**
	 * The keys of the list: ↑ ↓ open it or choose in it, Enter picks, Escape closes. A key
	 * used is not passed on.
	 */
	#on_key( ev: KeyboardEvent ) {
		const list = this.#popup.getList( );
		const open = this.#popup.isOpen( );

		switch( ev.key ) {
			// open: choose; closed: the suggestions found last, or else a search of the text
			case "ArrowUp":
			case "ArrowDown": {
				if( open ) {
					list.navigate( ev.key=="ArrowDown" ? kbNav.next : kbNav.prev );
				}
				else if( this.#count ) {
					this.showDropDown( );
				}
				else {
					this.clearTimeout( "search" );
					this.#search( this.getInput( ).getValue( ) );
				}

				break;
			}

			// the item chosen in the open list
			case "Enter": {
				const [sel] = open ? list.getSelection( ) : [];
				const item = sel!==undefined ? list.getItem( sel ) : null;

				if( !item ) {
					// nothing to pick: the key is not for us
					this.#popup.show( false );
					return;
				}

				this.#pick( item );
				break;
			}

			// closes the list; closed, the key is not for us
			case "Escape": {
				if( !open ) {
					return;
				}

				this.#popup.show( false );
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
	 * The focus left the control: the list closes, the text typed is validated (strict: put back
	 * to the last value validated, unless emptied).
	 */
	#on_focusout( ev: FocusEvent ) {
		// focus is moving inside the control
		const to = ev.relatedTarget as Node;
		if( to && this.contains( to ) ) {
			return;
		}

		// no search any more, even an answer on its way
		this.clearTimeout( "search" );
		this.#seq++;
		this.#popup.show( false );

		// the text validated already: nothing changes
		const input = this.getInput( );
		const text = input.getValue( );
		if( text===this.#text ) {
			return;
		}

		// strict: back to the last validated value (but the field can be emptied)
		if( this.#strict && text!=="" ) {
			input.setValue( this.#text );
			return;
		}

		// a free text (or the field emptied)
		this.#commit( text, null );
	}

	/**
	 * An item was chosen in the suggestions: its text (or id) goes in the field, the list
	 * closes, and the value is validated.
	 */
	#pick( item: ListItem ) {
		const text = ( this.#by_id ? item.id : item.text ) + "";

		// no search any more, even an answer on its way
		this.clearTimeout( "search" );
		this.#seq++;

		this.getInput( ).setValue( text );
		this.#popup.show( false );

		this.#commit( text, item );
	}

	/**
	 * Keeps text and item (null: a free text) as the value validated; fires change when one of
	 * them differs from the last one.
	 */
	#commit( text: string, item: ListItem ) {
		const changed = text!==this.#text || item?.id!==this.#item?.id;

		this.#text = text;
		this.#item = item;

		if( changed ) {
			this.fire( "change", { value: text, item } );
		}
	}

	/**
	 * Opens the list under the field, at least as wide; nothing when disabled or already open.
	 */
	showDropDown( ) {
		if( this.isDisabled() || this.#popup.isOpen( ) ) {
			return;
		}

		// under the edit box (not the label), 6 px below it
		const rc = ( this.query( ":scope > #edit" ) ?? this ).getBoundingRect( );
		this.#popup.setStyleValue( "minWidth", rc.width+"px" );
		this.#popup.displayNear( rc, "top left", "bottom left", {x:0,y:6} );
	}

	/**
	 * Changes the text of the field, validated as a free text: no item is selected, no event.
	 */
	override setValue( value: string ) {
		super.setValue( value );

		this.#text = this.getInput( ).getValue( );
		this.#item = null;
	}

	/**
	 * Selects an item as if it was picked in the suggestions (no event).
	 */
	setSelection( item: ListItem ) {
		super.setValue( ( this.#by_id ? item.id : item.text ) + "" );

		this.#text = this.getInput( ).getValue( );
		this.#item = item;
	}

	/**
	 * The id of the item picked; undefined when the text does not come from the suggestions (a
	 * free text, or a text typed since).
	 */
	getSelection( ): ListboxID {
		return this.getInput( ).getValue( )===this.#text ? this.#item?.id : undefined;
	}
}
