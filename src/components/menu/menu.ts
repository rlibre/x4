/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file menu.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component } from "../../core/component"
import { DOMEventHandler } from '../../core/core_dom';
import { Timer, UnsafeHtml, isFunction, isString } from '../../core/core_tools';
import { shortcutText } from '../../core/core_shortcuts';

import { Popup, PopupProps } from '../popup/popup';
import { Icon } from '../icon/icon';
import { BoxProps, HBox } from '../boxes/boxes';

import icons from "../assets/icons";
import "./menu.module.scss"

const OPEN_DELAY = 400;		// ms the mouse stays on an item before its sub-menu opens (or the others close)

/**
 * An item of a Menu: a text, with an icon, a check mark, a shortcut, a sub-menu.
 */
export interface MenuItem {
	cls?: string;
	icon?: string;
	text: string | UnsafeHtml;
	menu?: Menu;							// a sub-menu, opened beside the item
	disabled?: boolean;
	checked?: boolean | ( () => boolean);	// a check mark when no icon; a function is read when the menu is built
	click?: DOMEventHandler;				// called after the menus are closed; ignored with a sub-menu

	/**
	 * the keys of the command, shown at the right of the item: "Mod+S" is written
	 * "Ctrl+S", "⌘S" on a Mac (shortcutText). Shown only: the shortcut itself
	 * is added by Application.addShortcut or Component.addShortcut
	 */
	shortcut?: string;
}

/**
 * An element of a menu: an item, a component shown as it is, "-" for a separator, any other
 * string for a title.
 */
export type MenuElement = MenuItem | Component | string;

export interface MenuProps extends Omit<PopupProps,"content"> {
	items: MenuElement[];		// null ones are skipped, separators at the ends too
}

/**
 * A separator line between the items of a menu.
 */
class CMenuSep extends Component {
	static classPrefix = "x4";

	/**
	 * Builds the separator, empty: the css draws it.
	 */
	constructor( ) {
		super( { } );
	}
}

// one timer for all the items: the mouse on another item replaces the action waiting
const openTimer = new Timer( );

/**
 * An item of a menu: its icon (or check mark), its text, its shortcut, and a caret when it has
 * a sub-menu.
 */
class CMenuItem extends Component {
	static classPrefix = "x4";

	#menu: Menu;		// its sub-menu, undefined when none

	/**
	 * Builds the item; a sub-menu opens on a hover (after OPEN_DELAY) or a click, a plain item
	 * closes the menus on a click and calls its click.
	 */
	constructor( itm: MenuItem ) {
		super( { disabled: itm.disabled, cls: itm.cls } );

		// the css marks an item with a sub-menu
		if( itm.menu ) {
			this.addClass( "popup" );
		}

		// no icon: the check mark when checked
		let iconId = itm.icon;
		if( !iconId && itm.checked ) {
			const chk = isFunction(itm.checked) ? itm.checked() : itm.checked;
			if( chk ) {
				iconId = icons.check;
			}
		}

		// the line: icon, text, shortcut
		this.setContent( [
			new Icon({ id:"icon", iconId }),
			new Component( { id: "text", content: itm.text } ),
			itm.shortcut ? new Component( { id: "shortcut", content: shortcutText( itm.shortcut ) } ) : null,
			// a sub menu: a triangle at the right, in the colour of the text
			itm.menu ? new Icon( { id: "sub", iconId: icons.caret } ) : null,
		]);

		// a sub-menu: opened by a hover or a click, the item marked while it is open
		if( itm.menu ) {
			this.#menu = itm.menu;

			this.addDOMEvent( "mouseenter", ( ) => this.openSub( true ) );
			this.addDOMEvent( "click", ( ) => this.openSub( false ) );
			this.addDOMEvent( "mouseleave", ( ) => this.closeSub() );
			
			this.#menu.on( "opened", ( ) => this.addClass( "opened" ) );
			this.#menu.on( "closed", ( ) => this.removeClass( "opened" ) );
		}
		// a plain item: a hover closes the sub-menus open from its menu, after the delay; a click
		// closes all the menus, then calls click
		else {
			this.addDOMEvent( "mouseenter", ( ) => {
				openTimer.setTimeout( "open", OPEN_DELAY, ( ) => {
					this.dismiss(true)
				}); 
			} );

			this.addDOMEvent( "click", ( ) => {
				this.dismiss( false );
				if( itm.click ) {
					itm.click( new Event("click") );
				}
			} );
		}
	}

	/**
	 * Closes the menu of the item with all the menus (after false), or only the menus opened
	 * after it: its sub-menus (after true).
	 */
	dismiss( after: boolean ) {
		const menu = this.parentElement( Menu );
		if( menu ) {
			menu.dismiss( after );
		}
	}

	/**
	 * Opens the sub-menu of the item, after OPEN_DELAY (delayed) or at once; the sub-menus open
	 * from its menu close first.
	 */
	openSub( delayed: boolean ) {
		const open = ( ) => {
			this.dismiss( true );

			// on the right of its item
			const rc = this.getBoundingRect( );
			const right = rc.right - 4;
			this.#menu.displayAt( right, rc.top );

			// no room there: displayAt pushed it back over its menu (1px: the rounding of the
			// zoom); then on the left of its item
			const placed = this.#menu.getBoundingRect( );
			const pushedBack = placed.left < right - 1;
			if( pushedBack ) {
				const left = Math.max( 0, rc.left + 4 - placed.width );
				this.#menu.displayAt( left, rc.top );
			}
		}

		// a click opens at once, and drops an opening waiting
		if( delayed ) {
			openTimer.setTimeout( "open", OPEN_DELAY, open );
		}
		else {
			openTimer.clearTimeout( "open" );
			open( );
		}
	}

	/**
	 * Cancels the action waiting for the delay: the mouse left the item before it.
	 */
	closeSub( ) {
		openTimer.clearTimeout( "open" );
	}
}

/**
 * A popup list of items, separators and titles. A press outside or a click on an item closes
 * it with its sub-menus: all the menus are one group of popups.
 *
 * @cssvar
 * ```
 * --menu-background
 * --menu-border
 * --menuitem-color
 * --menuitem-background-active
 * --menuitem-color-active
 * --menuitem-background-hover
 * --menuitem-color-hover
 * --menuitem-shortcut-color
 * ```
 */
export class Menu extends Popup {
	static classPrefix = "x4";

	/**
	 * Builds the menu from props.items, not shown.
	 */
	constructor( props: MenuProps ) {
		// all the menus are in one group: they close together
		super( { ...props, autoClose: "menu" } );

		this.addClass( "x4vbox" );

		if( props.items ) {
			// null items are skipped (items added on a condition)
			let children = props.items.filter( x=> !!x);

			// trim separators
			while( children.at(0)=='-' ) {
				children.shift( );
			}

			while( children.at(-1)=='-' ) {
				children.pop( );
			}

			// "-" a separator, a string a title, a component as it is
			const items = children.map( itm => {
				if( itm==="-" ) {
					return new CMenuSep( );
				}
				else if( isString(itm) ) {
					return new CMenuItem( { text: itm, click: null, cls: 'title' } );
				}
				else if( itm instanceof Component ) {
					return itm;
				}
				else {
					return new CMenuItem( itm );
				}
			});

			this.setContent( items );
		}
	}
}

/**
 * A title of a MenuBar and its menu.
 */
export interface MenuBarItem {
	text: string;
	icon?: string;
	disabled?: boolean;

	/** its menu; a function is called at each opening: it gives the items of that time */
	items: MenuElement[] | ( ( ) => MenuElement[] );
}

export interface MenuBarProps extends Omit<BoxProps,"content"> {
	items: MenuBarItem[];		// the titles, from left to right
}

/**
 * A title of the bar: its icon and its text.
 */
class CMenuBarItem extends Component {
	static classPrefix = "x4";

	/**
	 * Builds the title, disabled when the item is.
	 */
	constructor( itm: MenuBarItem ) {
		super( { disabled: itm.disabled } );

		this.setContent( [
			itm.icon ? new Icon( { id: "icon", iconId: itm.icon } ) : null,
			new Component( { id: "text", content: itm.text } ),
		] );
	}
}

/**
 * A row of titles, each one opens its menu under it.
 * A click on a title opens its menu, a second one closes it. While a menu is open, the
 * mouse on another title opens the menu of that one.
 *
 * For a web application. A desktop application (Electron...) should not use it: the menu
 * of the system is preferable, where the user expects it (the top of the screen on a Mac)
 * and with the keyboard of the system.
 *
 * @example
 * new MenuBar( { items: [
 *     { text: "File", items: [ { text: "Open…", shortcut: "Mod+O", click: open }, "-", { text: "Quit", click: quit } ] },
 *     { text: "Edit", items: ( ) => [ { text: "Undo", disabled: !canUndo( ), click: undo } ] },
 * ] } );
 *
 * @cssvar
 * ```
 * --menubar-background
 * --menubar-border
 * --menubaritem-color
 * --menubaritem-background-hover
 * --menubaritem-color-hover
 * --menubaritem-color-disabled
 * ```
 */
export class MenuBar extends HBox<MenuBarProps> {
	static classPrefix = "x4";

	#menu: Menu;				// the menu open, null when none
	#title: CMenuBarItem;		// the title of that menu
	#closed: CMenuBarItem;		// the title whose menu closed last
	#closedAt = -1;				// when that menu closed (performance.now, ms)

	/**
	 * Builds the bar: a title for each item of props.items.
	 */
	constructor( props: MenuBarProps ) {
		super( props );

		this.setContent( props.items.map( itm => {
			const title = new CMenuBarItem( itm );

			// The menu closes by itself as soon as the button goes down outside of it,
			// before the title hears of it: it was the menu of this title if it closed
			// since this very press began.
			let wasOpen = false;

			title.addDOMEvent( "pointerdown", ev => {
				wasOpen = this.#closed===title && this.#closedAt >= ev.timeStamp;
			} );
			title.addDOMEvent( "click", ( ) => {
				if( !wasOpen ) {
					this.#open( title, itm );
				}
			} );

			// a menu open: the mouse on another title opens the menu of that one
			title.addDOMEvent( "mouseenter", ( ) => {
				if( this.#menu && this.#title!==title ) {
					this.#open( title, itm );
				}
			} );

			return title;
		} ) );
	}

	/**
	 * Closes the menu open, and opens the menu of title under it; nothing for a disabled title.
	 */
	#open( title: CMenuBarItem, itm: MenuBarItem ) {
		if( title.isDisabled( ) ) {
			return;
		}

		if( this.#menu ) {
			this.#menu.dismiss( );
		}

		// a new menu at each opening: a function gives the items of that time
		const menu = new Menu( { items: isFunction( itm.items ) ? itm.items( ) : itm.items } );

		// once closed: the title is no longer marked, and the time is kept for its next click;
		// the menu open is forgotten unless another one took its place
		menu.on( "closed", ( ) => {
			title.removeClass( "opened" );

			this.#closed = title;
			this.#closedAt = performance.now( );

			if( this.#menu===menu ) {
				this.#menu = null;
				this.#title = null;
			}
		} );

		// the title marked, its menu under it
		this.#menu = menu;
		this.#title = title;
		title.addClass( "opened" );

		menu.displayNear( title.getBoundingRect( ), "top left", "bottom left" );
	}
}
