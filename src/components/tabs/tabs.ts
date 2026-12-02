/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file tabs.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/
import { Component, ComponentEvents, ComponentProps, EvClick } from '../../core/component';
import { CoreEvent } from '../../core/core_events';

import { Button, ButtonProps } from '../button/button';
import { HBox, VBox, StackBox, Box } from '../boxes/boxes';

import "./tabs.module.scss"

/**
 * Builds the page of a tab, at its first selection.
 */
type callback = ( ) => Component;

export interface TabItem {
	name: string;					// identifies the tab and its page
	title: string;					// the text of the tab
	icon?: string;
	content: Component | callback;	// the page, or its builder called at the first selection
	cls?: string;					// button class
}

/**
 * The button of a tab: an outline button, with the title and the icon of its item; its
 * attribute data-tabname holds the name of the item.
 */
class CTab extends Button {
	static classPrefix = "x4";

	/**
	 * Builds the button of item; props carries the click.
	 */
	constructor( props: ButtonProps, item: TabItem ) {
		super( props );

		this.addClass( "outline" );
		if( item.cls ) {
			this.addClass( item.cls );
		}

		this.setIcon( item.icon );
		this.setText( item.title );
		this.setData( "tabname", item.name );
	}
}

interface TablistClickEvent extends CoreEvent {
	name: string;		// the name of the tab clicked
}

interface TablistProps extends ComponentProps {
	vertical?: boolean;		// not read
	click: ( ev: TablistClickEvent ) => void;
}

interface TablistEvents extends ComponentEvents {
	click: TablistClickEvent;		// a tab was clicked
}

/**
 * bar containing buttons
 * @internal
 */
class CTabList extends HBox<TablistProps,TablistEvents> {
	static classPrefix = "x4";

	#selitem: Button;		// the tab marked selected; undefined: none

	/**
	 * Builds a button per item.
	 */
	constructor( props: TablistProps, items: TabItem[] ) {
		super( props );

		this.setItems( items );
		this.mapPropEvents( props, "click" );
	}

	/**
	 * A tab clicked: fires `click` with its name; selects nothing.
	 */
	#on_click( ev: EvClick ) {
		const name = (ev.source as Component).getData( "tabname" );
		this.fire( "click", {name} );
	}

	/**
	 * Marks the tab of that name selected, and no other; an unknown name leaves none selected.
	 */
	select( name: string ) {
		// the previous one loses the mark
		const tab = this.query<Button>( `[data-tabname="${name}"]` );
		if( this.#selitem ) {
			this.#selitem.setClass( "selected", false );
		}

		// the new one gets it
		this.#selitem = tab;

		if( this.#selitem ) {
			this.#selitem.setClass( "selected", true );
		}
	}

	/**
	 * Replaces all the tabs by one per item.
	 */
	setItems( items: TabItem[ ] ) {
		this.clearContent( );
		items.forEach( tab => {
			this.addItem( tab );
		})
	}

	/**
	 * Adds the tab of an item at the end.
	 */
	addItem( tab: TabItem ) {
		this.appendContent( new CTab( {
			click: ( ev ) => this.#on_click( ev ),
		}, tab ) );
	}

	/**
	 * Removes the tab of that name; an unknown name does nothing.
	 */
	removeItem( name: string ) {
		const tab = this.query<Button>( `[data-tabname="${name}"]` );
		if( tab ) {
			this.removeChild( tab );
		}
	}
}

interface TabsProps extends Omit<ComponentProps,"content"> {
	default: string;		// the name of the tab selected at start
	items: TabItem[];
	vertical?: boolean;		// true: the tabs on the left of the pages
}

/**
 * A bar of tabs over a stack of pages: a click on a tab shows its page.
 *
 * @cssvar
 * ```
 * --tab-border-selected
 * --tab-border-hover
 * --tab-color-hover
 * --tab-color
 * --tab-color-selected
 * --tab-icon-color
 * ```
 */
export class Tabs extends Box<TabsProps> {
	static classPrefix = "x4";

	#list: CTabList;		// the bar of tabs
	#stack: StackBox;		// the pages, one shown at a time
	#current: string;		// the name of the selected tab; undefined until one is selected

	/**
	 * Builds the tabs and their pages, and selects props.default.
	 */
	constructor( props: TabsProps ) {
		super( props );

		this.setClass( "vertical", props.vertical ?? false );

		// the pages: a name and a content each
		const pages = props.items?.map( x => {
			return {
				name: x.name,
				content: x.content ,
			}
		});

		// the bar, then the stack: a click on a tab selects it
		this.setContent( [
			this.#list = new CTabList( { 
				click: ( ev ) => this.#onclick( ev ) }, 
				props.items
			),
			this.#stack = new StackBox( { 
				cls: "body x4flex", 
				default: props.default,
				items: pages,  
			} ),
		]);

		// the default tab, selected (the stack shows its page already)
		if( props.default ) {
			this.selectTab( props.default );
		}
	}

	/**
	 * Selects a tab and shows its page, built at its first selection; no event. An unknown name
	 * selects no tab and shows no page.
	 */
	selectTab( name: string ) {
		this.#list.select( name );
		this.#stack.select( name );
		this.#current = name;
	}

	/**
	 * A tab clicked: it is selected.
	 */
	#onclick( ev: TablistClickEvent ) {
		this.selectTab( ev.name );
	}

	/**
	 * The content of a tab: its page, or its builder while it was never selected; null for an
	 * unknown name.
	 */
	getTab( name: string ) {
		return this.#stack.getPage( name );
	}

	/**
	 * The name of the selected tab; undefined until one is selected.
	 */
	getCurTab( ) {
		return this.#current;
	}

	/**
	 * Adds a tab at the end; the first tab of an empty Tabs is selected.
	 */
	addTab( item: TabItem ) {
		this.#list.addItem( item );
		this.#stack.addItem( { name: item.name, content: item.content } );

		// the only page: selected
		if( this.#stack.getPageCount( )==1 ) {
			this.selectTab( item.name );
		}
	}

	/**
	 * Removes a tab and its page; no other tab is selected in its place.
	 */
	removeTab( name: string ) {
		this.#list.removeItem( name );
		this.#stack.removeItem( name );
	}

	/**
	 * The names of the tabs, in order.
	 */
	enumTabs( ): string[] {
		return this.#stack.enumPageNames( );
	}
}
