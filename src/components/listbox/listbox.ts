/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file listbox.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps, EvChange, EvClick, EvContextMenu, EvDblClick, EvSelectionChange } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { kbNav, isArray, UnsafeHtml, asap } from '../../core/core_tools';

import { ScrollView, Viewport } from '../viewport/viewport';
import { Header } from '../header/header';

import { HBox } from '../boxes/boxes';
import { Label, SimpleText } from '../label/label';

import { _tr } from '../../x4.js';
import icons from '../assets/icons'

import "./listbox.module.scss"

/**
 * The id of an item of a Listbox.
 */
export type ListboxID = number | string;

/**
 * An item of a Listbox, drawn on one line.
 */
export interface ListItem {
	id: ListboxID;						// unique in the list: the lines and the selection are found by it
	text: string | UnsafeHtml;			// the first column; the filter searches it
	sub_cols?: (string | UnsafeHtml | Component)[];	// extra columns of the default renderer (9 max: 10 columns with text), a null value creates no cell

	iconId?: string;					// the icon before the text (default renderer)
	data?: any;							// free for the application: the list does not read it
	cls?: string;						// classes of the line (default renderer)
	checked?: boolean;					// checkable listbox: the starting state of the check box, getChecked() gives the current one
}

/**
 * A check box changed by the user (click, Space); setChecked( ) fires none.
 */
export interface EvCheckChange extends ComponentEvent {
	readonly id: ListboxID;				// the item of the check box
	readonly checked: boolean;			// its new state
}

/**
 * The events of a Listbox.
 */
export interface ListboxEvents extends ComponentEvents {
	click?: EvClick;						// context: the id of the item; none for a click outside the items
	dblClick?: EvDblClick;					// context: the id of the item
	contextMenu?: EvContextMenu;			// context: the id of the item; null outside the items
	selectionChange?: EvSelectionChange;	// selection: the ids selected
	checkChange?: EvCheckChange;			// a check box changed by the user
}

/**
 * The props of a Listbox.
 */
export interface ListboxProps extends Omit<ComponentProps,'content'> {
	items?: ListItem[];
	renderer?: ( item: ListItem ) => Component;	// builds the line of an item, instead of defaultRenderer
	title?: string;			// a title line above the list
	icon?: string;			// the icon of the title line
	header?: Header;		// between the title and the items
	footer?: Component,		// under the items
	checkable?: boolean,	// a check box at the start of each line
	multisel?: true,		// Ctrl + click adds an item to the selection or removes it
	reselect?: boolean,		// a click on the item already selected fires selectionChange again
	emptyMsg?: string,		// shown when the list has no item; _tr.global.empty_list by default

	dblClick?: EventCallback<EvDblClick>;
	selectionChange?: EventCallback<EvSelectionChange>;
	contextMenu?: EventCallback<EvContextMenu>;
	checkChange?: EventCallback<EvCheckChange>;
}

/**
 * A list of items, one per line, in a scrolling body, with an optional title, header and footer.
 * A click selects an item; the arrows, Home and End move the selection.
 *
 * checkable: a click on the check box, or Space for the last item selected, changes it and fires
 * checkChange; neither click nor the selection. A double click on the check box is ignored.
 *
 * reselect: a click of the user on the item already selected fires selectionChange with the
 * same selection: lists linked together whose view shows what was clicked last. select( ) by
 * the code, the arrows and a right click do not.
 *
 * @cssvar
 * ```
 * --listbox-item-color
 * --listbox-icon-color
 * --listbox-item-color-disabled
 * --listbox-item-color-sel
 * --listbox-item-background-sel
 * --listbox-item-color-sel-disabled
 * --listbox-item-color-hover
 * --listbox-item-background-hover
 * --listbox-background
 * --listbox-border
 * --listbox-border-focus
 * --listbox-title-background
 * --listbox-title-color
 * --listbox-check-border
 * --listbox-check-border-hover
 * --listbox-check-border-sel
 * --listbox-check-background
 * --listbox-check-background-disabled
 * --listbox-check-color
 * ```
 */
export class Listbox extends Component<ListboxProps,ListboxEvents> {
	static classPrefix = "x4";

#view: Viewport;				// holds the lines of the items, or the message of an empty list
	#lastsel: ListboxID;		// the item clicked or selected last: the arrows and Space start from it; undefined: none
	#multisel: Set<ListboxID>;	// the ids selected, in the order they were selected
	#items: ListItem[];			// the items, in the order of their lines

	/**
	 * Builds the list: the title line, the header, the scrolling items and the footer.
	 */
	constructor( props: ListboxProps ) {
		super( { ...props } );

		// focusable, for the keys; the callbacks of props on their events
		this.setAttribute( "tabindex", 0 );
		this.mapPropEvents( props, "dblClick", "selectionChange", "contextMenu", "checkChange" );
		this.setClass( "checkable", !!props.checkable );

		// the lines go in the viewport of the scrolling body
		const scroller = new ScrollView( { cls: "body" } );
		this.#view = scroller.getViewport( );
		this.#multisel = new Set( );
		this.#items = [];

		// the header and the footer are marked by their id; a footer is packed (no gap between its buttons)
		if( props.footer ) {
			props.footer.setAttribute( "id", "footer" );
			props.footer.addClass( "packed" );
		}

		if( props.header ) {
			props.header.setAttribute( "id", "header" );
		}

		// a title line only with a title or an icon
		this.setContent( [
			(props.title || props.icon) ? new Label( { cls: 'title', text: props.title, icon: props.icon }) : null,
			props.header ? props.header : null,
			scroller,
			props.footer,
		] );

		// a double click goes the same way as a click
		this.setDOMEvents( {
			click: 	 (ev) => this.#on_click( ev ),
			keydown: ( ev ) => this.#on_key( ev ),
			dblclick: (e) => this.#on_click(e),
			contextmenu: (e) => this.#on_ctx_menu(e),
		} );

		// the items at start, no event
			this.setItems( props.items, false );
	}

	/**
	 * The keys: the arrows, Home and End move the selection; Space toggles the check box of the
	 * item selected last (checkable). The keys handled go no further.
	 */
	#on_key( ev: KeyboardEvent ) {
		// a disabled list takes no key
		if( this.isDisabled() ) {
			return;
		}

		// the arrows, Home and End move; Space checks; the other keys go on
		switch( ev.key ) {
			case "ArrowDown": {
				this.navigate( kbNav.next );
				break;
			}

			case "ArrowUp": {
				this.navigate( kbNav.prev );
				break;
			}

			case "Home": {
				this.navigate( kbNav.first );
				break;
			}

			case "End": {
				this.navigate( kbNav.last );
				break;
			}

			case " ": {
				// only for a check box, with an item selected
				if( !this.props.checkable || this.#lastsel===undefined ) {
					return;
				}

				const line = this.#itemWithID( this.#lastsel );
				if( line ) {
					this.#toggleCheck( line );
				}

				break;
			}

			default: {
				return;
			}
		}

		// a key handled stops here
		ev.preventDefault( );
		ev.stopPropagation( );
	}

	/**
	 * Moves the selection by sens (first, last, next or prev) to a line shown, alone; hidden lines
	 * are skipped. Fires selectionChange when it changes. Returns false when there is no line to
	 * go to.
	 */
	navigate( sens: kbNav ) {

		// nothing selected: next starts at the first line, the others at the last
		// (=== undefined: an item of id 0 is selected)
		if( this.#lastsel===undefined ) {
			if( sens==kbNav.next ) {
				sens = kbNav.first;
			}
			else {
				sens = kbNav.last;
			}
		}

		// the first line shown from el, going down or up; null: none
		const next_visible = ( el: Component, down: boolean ) => {

			while( el && !el.isVisible() ) {
				el = down ? el.nextElement() : el.prevElement();
			}

			return el;
		}

		if( sens==kbNav.first || sens==kbNav.last ) {
			// first or last: the first line shown from that end
			let fel = sens==kbNav.first ? this.#view.firstChild() : this.#view.lastChild( );
			fel = next_visible( fel, sens==kbNav.first );

			if( fel ) {
				const id = fel.getInternalData( "id" );
				this.#selectItem( id, fel, 'single' );
				return true;
			}
		}
		else {
			// next or prev: the line shown after or before the one selected last;
			// that one gone, the first or the last line
			const selitem = this.#itemWithID( this.#lastsel );

			let nel;
			if( selitem ) {
				nel = sens==kbNav.next ? selitem.nextElement() : selitem.prevElement();
				nel = next_visible( nel, sens==kbNav.next );
			}
			else {
				nel = sens==kbNav.next ? this.#view.firstChild() : this.#view.lastChild( );
			}

			if( nel ) {
				const id = nel.getInternalData( "id" );
				this.#selectItem( id, nel, 'single' );
				return true;
			}
		}

		// no line to go to: nothing changes
		return false;
	}

	/**
	 * The line of the item of this id; undefined: none.
	 */
	#itemWithID( id: ListboxID ) {
		const all = this.#view.enumChildComponents( false );
		return all.find( x => x.getInternalData("id")===id )
	}

	/**
	 * Click and double click. On an item: fires click or dblClick with its id, then selects it
	 * unless the event was prevented; on its check box: toggles it. Outside the items: a click
	 * fires click with no context, and both clear the selection.
	 */
	#on_click( ev: MouseEvent ) {
		const target = ev.target as Element;

		// a click in an input of a line is the input's
		if( Component.closest( target, "input" ) ) {
			return;
		}

		// an item of this list, not of a list around it
		const c = Component.closest( target, ".x4item" );
		if( c && this.contains( c ) ) {
			// the check box changes alone; a double click on it is ignored
			if( Component.closest( target, ".x4check" ) ) {
				if( ev.type == 'click' ) {
					this.#toggleCheck( c );
				}

				return;
			}

			// told first: a handler can prevent the selection
			const id = c.getInternalData( "id" );
			const fev: EvClick = { context:id };
			if (ev.type == 'click') {
				this.fire('click', fev );
			}
			else {
				this.fire('dblClick', fev );
			}

			// Ctrl adds or removes the item (multisel); reselect: a click on the item selected tells it again
			if (!fev.defaultPrevented) {
				this.#selectItem( id, c, ev.ctrlKey ? 'toggle' : 'single', ev.type == 'click' && this.props.reselect );
			}

			return;
		}

		// outside the items: nothing selected any more
		if (ev.type == 'click') {
			this.fire('click', {} );
		}

		this.clearSelection( );

		// and the event goes no further
		ev.stopImmediatePropagation();
		ev.preventDefault( );
	}

	/**
	 * Right click, in place of the menu of the browser. On an item: selects it alone, then fires
	 * contextMenu with its id; elsewhere, fires contextMenu with a null context.
	 */
	#on_ctx_menu(ev: MouseEvent) {

		ev.preventDefault();

		// on an item: it is selected first, then the menu is asked
		const c = Component.closest( ev.target as Element, ".x4item" );
		if( c && this.contains( c ) ) {
			const id = c.getInternalData( "id" );

			this.#selectItem(id, c, 'single' );
			this.fire('contextMenu', {uievent: ev, context: id } );

			return;
		}

		// outside the items: no context
		this.fire('contextMenu', { uievent:ev, context: null } );
	}

	/**
	 * Selects an item: alone ("single"), or added to the selection or removed from it ("toggle",
	 * multisel lists only); scrolls to its line and fires selectionChange. An item already
	 * selected in "single" mode: nothing changes, selectionChange is fired only with again.
	 * item: the line of the item.
	 */
	#selectItem( id: ListboxID, item: Component, mode: "single" | "toggle", again = false ) {

		// a list without multisel knows no toggle
		if( !this.props.multisel ) {
			mode = 'single';
		}

		// the arrows and Space start from it
		this.#lastsel = id;

		if( mode=='single' ) {
			// already selected: nothing changes; again (reselect): its selectionChange all the same
			if( this.#multisel.has(id) ) {
				if( again ) {
					this.fire( "selectionChange", { selection: this.getSelection(), empty: false } );
				}

				return;
			}

			// this item alone
			this.#clearSelection( );
			if( item ) {
				this.#multisel.add( id );
				item.addClass( "selected" );
			}
		}
		else {	// toggle
			// in the selection or out of it
			if( item ) {
				if( this.#multisel.has(id) ) {
					item.removeClass( "selected" );
					this.#multisel.delete( id );
				}
				else {
					this.#multisel.add( id );
					item.addClass( "selected" );
				}
			}
		}

		// its line is scrolled into view, then the change is told
		if( item ) {
			item.scrollIntoView( {
				behavior: "smooth",
				block: "nearest"
			} );
		}

		this.fire( "selectionChange", { selection: this.getSelection(), empty: this.#multisel.size==0 } );
	}

	/**
	 * The item of this id; undefined: none.
	 */
	getItem( id: ListboxID ): ListItem {
		return this.#items.find( x => x.id===id );
	}

	/**
	 * Selects the items of these ids, and only them; the ids not in the list are ignored. An
	 * empty array clears the selection. notify: fire selectionChange. The list does not scroll.
	 */
	select( ids: ListboxID | ListboxID[], notify = true ) {

		// one id is a list of one
		if( !isArray(ids) ) {
			ids = [ids];
		}

		// no id: the selection is cleared, told only with notify
		if( !ids.length ) {
			if( this.#multisel.size ) {
				if( notify ) {
					this.clearSelection( );
				}
				else {
					this.#clearSelection( );
				}
			}

			return;
		}

		// other ids than the ones selected: the selection is made again from the lines found
		if( ids.length!=this.#multisel.size || ids.some( x => !this.#multisel.has(x)) ) {
			this.#clearSelection( );

			// the line of each id, in one walk of the lines
			const all = this.#view.enumChildComponents( false );
			const lines = new Map<ListboxID,Component>( );
			for( const line of all ) {
				const id = line.getInternalData( "id" );
				lines.set( id, line );
			}

			ids.forEach( id => {
				const itm = lines.get( id );
				if( itm ) {
					this.#multisel.add( id );
					itm.addClass( "selected" );
					this.#lastsel = id;		// the arrows go on from it
				}
			});

			// told once, for all the ids
			if( notify ) {
				this.fire( "selectionChange", { selection: this.getSelection(), empty: this.#multisel.size==0 } );
			}
		}
	}

	/**
	 * The index of the item of this id in the items; -1: none. Compared with ==: the id 1 finds
	 * the item "1".
	 */
	#findItemIndex( id: ListboxID ) {
		return this.#items.findIndex( x => x.id==id );
	}

	/**
	 * Unselects all the lines, with no event; the item selected last is kept.
	 */
	#clearSelection( ) {

		// the lines selected lose their mark: removing it from a line without it changes nothing
		if( this.#multisel.size ) {
			const all = this.#view.enumChildComponents( false );
			for( const line of all ) {
				line.removeClass( "selected" );
			}
		}

		// then nothing is selected
		this.#multisel.clear( );
	}

	/**
	 * Unselects all the items; fireEvent: fire selectionChange, when something was selected.
	 */
	clearSelection( fireEvent = true ) {
		// nothing selected: the arrows start again from an end of the list
		this.#lastsel = undefined;

		if( this.#multisel.size ) {
			this.#clearSelection( );
			if( fireEvent ) {
				this.fire( "selectionChange", { selection: [], empty: true } );
			}
		}
	}
	
	/**
	 * Replaces the items of the list.
	 * @param items - the new items; empty or null: the message of an empty list (emptyMsg)
	 * @param keepSel - true: the items selected before stay selected, when they are in the new items
	 *
	 * selectionChange: fired once, after the items are drawn, with the selection they end with,
	 * when there was a selection before or there is one after. With keepSel and the same ids, it
	 * is fired too: the items changed, a view that shows the selection draws it again.
	 * Nothing selected before nor after: no selectionChange.
	 */
	setItems( items: ListItem[], keepSel = false ) {

		// the selection before, to keep it or to tell it is gone
		const oldSel = this.getSelection( );

		// the selection changes silently: one selectionChange at the end
		this.clearSelection( false );
		this.#view.clearContent( );
		this.#items = items ?? [];

		if( this.#items.length ) {
			// a line per item; keepSel: the ids selected before that are still there
			this.removeClass( "empty" );
			const content = items.map( x => this.renderItem(x) );
			this.#view.setContent( content );

			if( keepSel && oldSel.length>0 ) {
				this.select( oldSel, false );
			}
		}
		else {
			// no item: the message of an empty list
			this.addClass( "empty" );
			this.#view.setContent( new Label( { cls: "empty vertical", icon: icons.empty, text: this.props.emptyMsg ?? _tr.global.empty_list } ) );
		}

		// a selection before or after: one selectionChange, the same ids too (the items changed)
		const sel = this.getSelection( );
		if( oldSel.length || sel.length ) {
			this.fire( "selectionChange", { selection: sel, empty: sel.length==0 } );
		}
	}

	/**
	 * Builds the line of an item: by the renderer of the props, or defaultRenderer; with a check
	 * box first in a checkable list.
	 */
	renderItem( item: ListItem ) {
		// the line, by the renderer of the props or the default one
		const renderer = this.props.renderer ?? this.defaultRenderer;
		const line = renderer( item );

		// marked as a line of the list, with the id of its item
		line.addClass( "x4item" );
		line.setInternalData( "id", item.id );

		// checkable: a check box before it, in the state of item.checked
		if( this.props.checkable ) {
			const check = new Component( { cls: "x4check" } );
			check.dom.insertAdjacentHTML( "beforeend", icons.check );
			line.prependContent( check );
			line.setClass( "checked", !!item.checked );
		}

		return line;
	}

	/**
	 * Toggles the check box of a line, and fires checkChange.
	 */
	#toggleCheck( line: Component ) {
		line.toggleClass( "checked" );
		this.fire( "checkChange", { id: line.getInternalData( "id" ), checked: line.hasClass( "checked" ) } );
	}

	/**
	 * The ids of the items checked, in the order of the list.
	 */
	getChecked( ): ListboxID[] {
		return this.#view.enumChildComponents( false )
			.filter( x => x.hasClass( "checked" ) )
			.map( x => x.getInternalData( "id" ) );
	}

	/**
	 * Checks these items, unchecks the others; no event.
	 */
	setChecked( ids: ListboxID[] ) {
		const checked = new Set( ids );
		this.#view.enumChildComponents( false ).forEach( x => {
			if( x.hasClass( "x4item" ) ) {
				x.setClass( "checked", checked.has( x.getInternalData( "id" ) ) );
			}
		} );
	}

	/**
	 * Builds the line of an item: its icon and text in the first column, then a column per value
	 * of sub_cols (a component as is, any other value as a text; null or undefined: no column).
	 */
	defaultRenderer( item: ListItem ): Component {

		// a column of sub_cols, from the 2nd; its width comes from --ref-c<n>-width
		const mk_col = ( c: any, index: number ) => {
			if( c===undefined || c===null ) { 
				return null;
			}

			if( c instanceof Component ) {
				c.addClass(  `column ref-c${index+2}` );
				return c;
			}
				
			return new SimpleText( { cls: `column ref-c${index+2}`, text: c } )
		}

		// the first column, then the others, in an HBox of the classes of the item
		const content: Component[] = [
			new Label( { cls: `column ref-c1`, icon: item.iconId, text: item.text } ),
		];

		if( item.sub_cols ) {
			content.push( ...(item.sub_cols.map( mk_col )) );
		}

		return new HBox( {
			cls: item.cls,
			content			
		} )
	}

	/**
	 * Shows only the items whose text matches: a RegExp, or a string found in it whatever the
	 * case. An empty filter shows all the items. The selection does not change.
	 */
	filter( filter: string | RegExp ) {
		const childs = this.#view.enumChildComponents( false );

		// no filter: all the lines are shown
		if( !filter ) {
			childs.forEach( x => x.show( true ) );
		}
		else {
			// the ids of the items that match
			let filtred: Set<ListboxID>;

			if( filter instanceof RegExp ) {
				const f = filter as RegExp;
				filtred = new Set( this.#items
						.filter( x => f.test(x.text as string) )
						.map( x => x.id ) ); 
			}
			else {
				const f = filter.toUpperCase( );
				filtred = new Set( this.#items
					.filter( x => x.text.toUpperCase().includes(f) )
					.map( x => x.id ) );
			}

			// the other lines are hidden
			childs.forEach( x => {
				x.show( filtred.has( x.getInternalData( "id" ) ) );
			});
		}
	}

	/**
	 * Adds an item at the end of the list, or at its start with prepend. select: the item becomes
	 * the only one selected, its line is scrolled into view and selectionChange is fired.
	 */
	appendItem( item: ListItem, prepend = false, select = true ) {

		// select: the old selection goes silently, one selectionChange at the end
		if( select ) {
			this.#clearSelection( );
		}

		// the first item: the message of an empty list goes away
		if( !this.#items.length ) {
			this.#view.clearContent( );
			this.removeClass( "empty" );
		}

		// its line, at the same place in the items and in the view
		let el = this.renderItem( item );

		if( prepend ) {
			this.#items.unshift( item );
			this.#view.prependContent( el );
		}
		else {
			this.#items.push( item );
			this.#view.appendContent( el );
		}

		// then selected alone, and told
		if( select ) {
			this.#selectItem( item.id, el, 'single' );
		}
	}

	/**
	 * Replaces the item of this id by item (with the same id) and draws its line again; the line
	 * keeps its selection and the state of its check box. Unknown id: nothing changes. No event.
	 */
	 updateItem( id: any, item: ListItem ) {

		// unknown id: nothing to do
		const idx = this.#findItemIndex( id );
		if( idx<0 ) {
			return;
		}

		// selected: its new line is too
		let was_sel = false;
		if( this.#multisel.has(id) ) {
			was_sel = true;
		}

		// the new item takes its place in the items
		this.#items[idx] = item;

		// a new line replaces the old one
		const old = this.#itemWithID( item.id );
		if( old?.dom ) {
			const _new = this.renderItem( item );
			if( was_sel ) {
				_new.addClass( "selected" );
			}

			// the check box keeps its state: item.checked is not read
			if( this.props.checkable ) {
				_new.setClass( "checked", old.hasClass( "checked" ) );
			}

			this.#view.dom.replaceChild( _new.dom, old.dom );
		}
	}

	/**
	 * The ids of the items selected, in the order they were selected.
	 */
	getSelection( ) {
		return Array.from( this.#multisel );
	}

	/**
	 * The item selected first (see getSelection); null: none.
	 */
	getFirstSel( ) : ListItem {
		const [first] = this.getSelection( );
		return first ? this.getItem( first ) : null;
	}

	/**
	 * Scrolls the list at once to show the item selected first.
	 */
	ensureSelectionVisible( ) {
		const sels = Array.from( this.#multisel.values() );
		if( sels.length) {
			const item = this.#itemWithID( sels[0] );
			item?.scrollIntoView( {
				behavior: "instant",
				block: "nearest"
			} )
		}
	}
}
