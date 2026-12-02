/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file treeview.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { asap } from '../../core/core_tools';
import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvent, ComponentEvents, ComponentProps, EvClick, EvContextMenu, EvDblClick, EvSelectionChange } from '../../core/component';

import { ScrollView, Viewport } from '../viewport/viewport';
import { Label, SimpleText } from '../label/label';
import { ListboxID, ListItem } from '../listbox/listbox';
import { Box, BoxProps, HBox, VBox } from '../boxes/boxes';
import { Icon } from '../icon/icon';

import { _tr } from '../../x4.js';
import icons from '../assets/icons'

import "./treeview.module.scss";

/**
 * The moves of Treeview.navigate.
 */
export enum kbTreeNav {
	first,			// the first item
	prev,			// the item on the line above
	next,			// the item on the line below
	last,			// the last item shown

	parent,			// the parent item; on an open folder: folds it
	child,			// on a folded folder: opens it; else the line below

	expand,			// opens the selected folder
	collapse,		// folds the selected folder
	toggle,			// opens or folds the selected folder
}

/**
 * An item of a Treeview; with children, a folder.
 */
export interface TreeItem extends ListItem {
	children?: TreeItem[];	// given, even empty: the item is a folder
	open?: boolean;			// a folder shown open (default false); the tree writes it when the folder opens or folds
}

export interface TreeviewProps extends Omit<ComponentProps,"content"> {
	items: TreeItem[];
	footer?: Component;		// under the items, not scrolled with them
	emptyMsg?: string;		// shown when there is no item (default: the "empty list" text)
	selectionChange?: EventCallback<EvSelectionChange>;
	dblClick?: EventCallback<EvDblClick>;
	click?: EventCallback<EvClick>;
	contextMenu?: EventCallback<EvContextMenu>;
}

export interface TreeviewEvents extends ComponentEvents {
	selectionChange?: EvSelectionChange;
	dblClick?: EvDblClick;
	click?: EvClick;
	contextMenu?: EvContextMenu;
}

/**
 * An item of the tree: its line and, for a folder, the box of its children. Without an item,
 * the root: only the box of the children.
 */
class CTreeViewItem extends Box {
	static classPrefix = "x4";

	#item: TreeItem;		// the item shown; null for the root
	#label: Component;		// the line: arrow, icon, text and extra columns; none for the root
	#icon: Icon;			// the arrow at the start of the line, empty for a leaf
	#childs: Component;		// the box of the children; none for a leaf

	/**
	 * Builds the line of item and, for a folder, the lines of its children; item null: the
	 * root.
	 */
	constructor( props: BoxProps, item: TreeItem ) {
		super( { ...props } );

		this.#item = item;

		if( item ) {
			// the line: the arrow (folders only), the icon and the text, with the classes of the item
			this.#label = new HBox( {cls:"label item", content: [
				this.#icon = new Icon( { cls: 'arrow', iconId: item.children ? icons.chevron : undefined } ),
				new Label( { tag: "span", cls: "", text: item.text, icon: item.iconId } ),
			]});

			if( item.cls ) {
				this.#label.addClass( item.cls );
			}

			// the extra columns: no cell for a null value, a component as it is, else a text
			if( item.sub_cols ) {
				const mk_col = ( _: any, index: number ) => {
					const c = item.sub_cols[index];
					if( c===undefined || c===null ) { 
						return null;
					}

					if( c instanceof Component ) {
						return c;
					}
						
					return new SimpleText( { cls: `column ref-c${index+2}`, text: c } )
				}
				
				this.#label.appendContent( item.sub_cols.map( mk_col ) );
			}

			// the tree finds the item of a line by this id
			this.#label.setInternalData( "id", item.id );

			// a folder: folded unless open says otherwise, its children built now; the arrow
			// opens and folds it
			if( item.children ) {
				this. #childs = new VBox( { cls: "body" } );

				if( item.open===undefined ) {
					item.open = false;
				}

				this.addClass( "folder" )
				this.setClass( "open", item.open );

				this.setItems( item.children );
				this.#icon.addDOMEvent( "click", ( ev )=>this.toggle(ev) );
			}
		}
		else {
			// the root: only the box of the children
			this. #childs = new VBox( { cls: "body" } );
		}

		this.setContent( [
			this.#label,
			this.#childs,
		] );
	}

	/**
	 * Folds an open folder, opens a folded one; no event. ev, when given, goes no further:
	 * a click on the arrow does not select the item.
	 */
	toggle( ev?: UIEvent ) {

		const isOpen = this.hasClass("open");
		this.open( !isOpen );

		if( ev ) {
			ev.stopPropagation( );
		}
	}

	/**
	 * Opens the folder, or folds it (false); item.open follows. No event.
	 */
	open( open = true ) {
		this.setClass( "open", open );
		this.#item.open = open;
	}

	/**
	 * Replaces the lines of the children by the ones of items; null or empty: none.
	 */
	setItems( items: TreeItem[ ] ) {
		if( items && items.length ) {
			const childs = items.map( itm => {
				return new CTreeViewItem( {}, itm );
			})
			this.#childs.setContent( childs );
		}
		else {
			this.#childs.clearContent( );
		}
	}
}

// ### Treeview ################################################################

/**
 * A tree of items, folders that open and close.
 *
 * A right click selects the item under the mouse, then fires contextMenu, its context the
 * id of the item (null out of the items); the menu of the browser is not shown.
 *
 * @example
 * new Treeview( { items, contextMenu: ( ev ) => {
 *     new Menu( { items: [ { text: "Rename", click: ( ) => rename( ev.context ) } ] } ).displayAt( ev.uievent.clientX, ev.uievent.clientY );
 * } } );
 *
 * @cssvar
 * ```
 * --treeview-background
 * --treeitem-color
 * --treeitem-icon-color
 * --treeitem-backgound-hover
 * --treeitem-color-hover
 * --treeitem-background-sel
 * --treeitem-color-sel
 * --treeview-item-color-sel-disabled
 * --treeview-item-color-disabled
 * --treeitem-backgound-active
 * --treeitem-color-active
 * ```
 */
export class Treeview extends Component<TreeviewProps,TreeviewEvents> {
	static classPrefix = "x4";

	#view: Viewport;			// the inside of the scroller: the root of the lines, or the empty message
	#selection: ListboxID;		// the id of the selected item; undefined: none
	#selitem: Component;		// the line of the selected item, marked "selected"
	#items: TreeItem[];			// the items shown, as given: their open is written by the tree

	/**
	 * Builds the tree and shows props.items.
	 */
	constructor( props: TreeviewProps ) {
		super( props );

		this.mapPropEvents( props, "selectionChange", "dblClick", "click", "contextMenu" );

		// the lines scroll, the footer under them does not
		const scroller = new ScrollView( { cls: "body" } );
		this.#view = scroller.getViewport( );

		this.setContent( [
			scroller,
			props.footer,
		] );

		if( props.footer ) {
			props.footer.setAttribute( "id", "footer" );
			props.footer.addClass( "packed" );
		}

		// focusable for the keys; the clicks are read on the whole tree
		this.setAttribute( "tabindex", 0 );
		this.setDOMEvents( {
			click: ( ev ) => this.#on_click( ev ),
			dblclick: (e) => this.#on_click(e),
			contextmenu: ( ev ) => this.#on_ctx_menu( ev ),
			keydown: ( ev ) => this.#onkey( ev ),
		});

			this.setItems( props.items );
	}

	/**
	 * Shows other items; the selection is cleared first (selectionChange when there was
	 * one). Null or empty: the empty message.
	 */
	setItems( items: TreeItem[ ] ) {
		this.clearSelection( );
		this.#view.clearContent( );
		this.#items = items;

		// the items in a root that has no line of its own
		const root = new CTreeViewItem( { cls: "root"}, null );

		if( items && items.length ) {
			root.setItems( items );
			this.#view.setContent( root );
		}
		else {
			this.#view.setContent( new Label( { cls: "empty vertical", icon: icons.empty, text: this.props.emptyMsg ?? _tr.global.empty_list } ) );
		}
	}

	/**
	 * The line of this tree an element is in, not one of a component around it; null when none.
	 */
	#itemOf( target: EventTarget ): Component {
		const c = Component.closest( target as Element, ".item" );
		return c && this.contains( c ) ? c : null;
	}

	/**
	 * A click or a double click on a line: fires click or dblClick, its context the id of the
	 * item, then selects it unless the handler prevented it. Out of the lines: no selection.
	 */
	#on_click( ev: UIEvent ) {
		const c = this.#itemOf( ev.target );
		if( c ) {
			const id = c.getInternalData( "id" );

			// told first: the handler may refuse the selection
			const fev: ComponentEvent = { context:id };
			if (ev.type == 'click') {
				this.fire('click', fev );
			}
			else {
				this.fire('dblClick', fev );
			}

			if (!fev.defaultPrevented) {
				this.#selectItem( id, c );
			}

			return;
		}

		// out of the lines
		this.clearSelection( );
	}

	/**
	 * A right click: the item under the mouse selected, then contextMenu; out of the lines,
	 * contextMenu with a null context. The menu of the browser is not shown.
	 */
	#on_ctx_menu( ev: MouseEvent ) {
		ev.preventDefault( );

		const c = this.#itemOf( ev.target );
		if( c ) {
			const id = c.getInternalData( "id" );

			this.#selectItem( id, c );
			this.fire( "contextMenu", { uievent: ev, context: id } );
			return;
		}

		this.fire( "contextMenu", { uievent: ev, context: null } );
	}

	/**
	 * The arrows, Home, End, +, - and Space move the selection or open and fold the selected
	 * folder (navigate); these keys go no further, the others are left as they are.
	 */
	#onkey( ev: KeyboardEvent ) {
		switch( ev.key ) {
			case "ArrowDown": {
				this.navigate( kbTreeNav.next );
				break;
			}

			case "ArrowUp": {
				this.navigate( kbTreeNav.prev );
				break;
			}

			case "Home": {
				this.navigate( kbTreeNav.first );
				break;
			}

			case "End": {
				this.navigate( kbTreeNav.last );
				break;
			}

			case "ArrowRight":{
				this.navigate( kbTreeNav.child );
				break;
			}

			case "+": {
				this.navigate( kbTreeNav.expand );
				break;
			}

			case "ArrowLeft": {
				this.navigate( kbTreeNav.parent );
				break;
			}
			
			case "-": {
				this.navigate( kbTreeNav.collapse );
				break;
			}

			case ' ': {
				this.navigate( kbTreeNav.toggle );
				break;
			}

			default: {
				return;
			}
		}

		// a key handled goes no further
		ev.preventDefault( );
		ev.stopPropagation( );
	}

	/**
	 * Moves the selection by sens, or opens or folds the selected folder; fires selectionChange
	 * when the selection moves. Returns true when something was done, false when not, nothing
	 * when there is no item, or no selection to start from.
	 */
	navigate( sens: kbTreeNav ) {

		if( !this.#items || this.#items.length==0 ) {
			return;
		}

		// nothing selected: down and left start at the first item, up at the last; the
		// other moves do nothing
		if( !this.#selitem ) {
			if( sens==kbTreeNav.next || sens==kbTreeNav.parent ) {
				sens = kbTreeNav.first;
			}
			else if( sens==kbTreeNav.prev ) {
				sens = kbTreeNav.last;
			}
			else {
				return;
			}
		}

		// on the selected item (p): left folds an open folder; right opens a folded folder,
		// else goes to the line below
		const p = this.#selitem?.parentElement<CTreeViewItem>( );
		const isFolder = p?.hasClass("folder");

		if( p && sens==kbTreeNav.parent && isFolder && p.hasClass("open") ) {
			sens = kbTreeNav.collapse;
		}
		else if( sens==kbTreeNav.child ) {
			if( isFolder) {
				if( !p.hasClass("open") ) {
					sens = kbTreeNav.expand;
				}
				else {
					sens = kbTreeNav.next;
				}
			}
			else {
				sens = kbTreeNav.next;
			}
		}

		// open, fold, toggle: on the selected folder only
		if( sens==kbTreeNav.expand || sens==kbTreeNav.collapse || sens==kbTreeNav.toggle ) {
			if( isFolder ) {
				if( sens==kbTreeNav.toggle ) {
					p.toggle( );
					return true;
				}
				else {
					p.open( sens==kbTreeNav.expand );
					return true;
				}
			}
		}
		else {
			// the other moves: among the items shown (the ones in open folders), in their order
			const all = this.#flattenOpenItems( );
			let cur = all.findIndex( x => this.#selection==x.id );

			let newSel: ListboxID;

			if( sens==kbTreeNav.first ) {
				newSel = all[0].id;
			} 
			else if( sens==kbTreeNav.last ) {
				newSel = all[all.length-1].id;
			}
			else if( cur>=0 ) {
				if( sens==kbTreeNav.prev ) {
					if( cur>0 ) {
						newSel = all[cur-1].id;
					}
				}
				else if( sens==kbTreeNav.next ) {
					if( cur<all.length-1 ) {
						newSel = all[cur+1].id;
					}
				}
				else if( sens==kbTreeNav.parent ) {

					// the parent: the nearest item above with a lower level
					const clevel = all[cur].level;

					while( cur>0 ) {
						cur--;
						if( all[cur].level<clevel ) {
							newSel = all[cur].id;
							break;
						}
					}
				}
			}

			// the line of the new item found and selected
			if( newSel ) {
				const all = this.#view.enumChildComponents( true );
				const nsel = all.find( x => x.getInternalData("id")===newSel )
				this.#selectItem( newSel, nsel );
				return true;
			}
		}
		
		return false;
	}

	/**
	 * The items shown (the children of open folders only), in their order, with their depth
	 * (level 0: the top items).
	 */
	#flattenOpenItems( ) {
		let all: { id: ListboxID, level: number }[] = [];

		const build = ( x: TreeItem, level: number ) => {
			all.push( {id: x.id, level } );
			if( x.children && x.open ) {
				x.children.forEach( y => build( y, level+1 ) );
			}
		}

		this.#items.forEach( y => build( y, 0 ) );
		return all;
	}

	/**
	 * All the items, folded or not, in their order.
	 */
	#flattenItems( ) {
		let all: TreeItem[] = [];

		const build = ( x: TreeItem ) => {
			all.push( x );
			if( x.children ) {
				x.children.forEach( y => build(y) );
			}
		}

		this.#items.forEach( y => build( y ) );
		return all;
	}

	/**
	 * Selects the item id, its line item marked and scrolled into view, then fires
	 * selectionChange (also when it was already selected). item may be undefined: no line marked.
	 */
	#selectItem( id: ListboxID, item: Component ) {
		// the old line unmarked
		if( this.#selitem ) {
			this.#selitem.removeClass( "selected" );
			this.#selitem = undefined;
		}

		// the new one marked and shown
		this.#selitem = item;
		this.#selection = id;

		if( item ) {
			item.addClass( "selected" );
			item.scrollIntoView( {
				behavior: "smooth",
				block: "nearest"
			} );
		}

		// told with the item itself
		const itm = this.#findItem( id );
		this.fire( "selectionChange", { selection: [itm], empty: false } );
	}

	/**
	 * The item of that id, folded or not; undefined when none.
	 */
	#findItem( id: ListboxID ) {
		const all = this.#flattenItems( );
		return all.find( x => x.id==id );
	}

	/**
	 * Unselects; fires selectionChange (empty) when an item was selected.
	 */
	clearSelection( ) {
		if( this.#selitem ) {
			this.#selitem.removeClass( "selected" );
			this.#selitem = undefined;
		}

		if( this.#selection ) {
			this.#selection = undefined;
			this.fire( "selectionChange", { selection: [], empty: true } );
		}
	}

	/**
	 * The id of the selected item; undefined when none.
	 */
	getSelection( ) {
		return this.#selection;
	}

	/**
	 * Selects the item id and fires selectionChange; nothing when there is no such item.
	 * Its folders are not opened.
	 */
	selectItem( id: ListboxID ) {
		// its line, searched among all the lines, folded ones too
		const itm = this.#findItem( id );
		if( itm ) {
			this.visitChildren( ( c ) => {
				const cid = c.getInternalData( "id" );
				if( cid == id ) {
					this.#selectItem( id, c );
					return true;
				}
			} );
		}
	}
}
