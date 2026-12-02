/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file boxes.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { asap, isArray, isNumber } from '../../core/core_tools';
import { Component, ComponentEvents, ComponentProps, EvSelectionChange } from "../../core/component"
import { EventCallback } from '../../core/core_events';
import { HSizer, VSizer } from '../sizers/sizer';

import "./boxes.module.scss";

export interface BoxProps extends ComponentProps {
	/** Optional HTML tag to use for the box. */
	tag?: string;
}

/**
 * A generic container component for grouping and laying out child components.
 *
 * A <div>. Disabled (disable( ), the prop disabled), its content is inert (no click, no
 * focus, no input) and faded by --box-disabled-opacity.
 *
 * @cssvar
 * ```
 * --box-disabled-opacity
 * ```
 *
 * The `refs` object is a typed directory of the children you need to reach
 * again later. Assign a child to `refs` as you build the content: the
 * assignment expression evaluates to the component itself, so it can be
 * inlined directly in the content array.
 * 
 * @example
 * using refs: in your code, you can type
 * 
 * class MyBox extends Box {
 *   declare refs: {
 *   	a: Combobox;
 *      b: Input;
 *   }
 * 
 *   constructor( props ) {
 *      super( props );
 *      
 *      this.setContent( [
 *          this.refs.a = new Combobox( { ... } ),
 *          this.refs.b = new Input( { ... } ),
 *      ])
 *   }
 *
 *   onSomeEvent() {
 *     this.refs.a.getValue();
 *   }
 * }
 */
export class Box<P extends BoxProps=BoxProps,E extends ComponentEvents=ComponentEvents> extends Component<P,E> {
	static classPrefix = "x4";

	protected refs: Record<string,Component> = {};		// the children kept by name, to reach them later; filled by the derived class

	/**
	 * Builds a <div>, or the element of props.tag.
	 */
	constructor( props: P ) {
		super( { tag: "div", ...props } );
	}
}

/**
 * A horizontal box layout component.
 * Arranges child components in a horizontal line.
 */
export class HBox<P extends BoxProps=BoxProps,E extends ComponentEvents=ComponentEvents> extends Box<P,E> {
	static classPrefix = "x4";

}

/**
 * A vertical box layout component.
 * Arranges child components in a vertical stack.
 * The CSS class for this component is automatically generated as `x4vbox`.
 */
export class VBox<P extends BoxProps=BoxProps,E extends ComponentEvents=ComponentEvents> extends Box<P,E> {
	static classPrefix = "x4";

	/**
	 * Builds the box from its props, as a Box.
	 */
	constructor( p: P ) {
		super( p );
	}
}

// ### SPLITBOX ###############################################################################

export interface SplitBoxProps extends Omit<BoxProps,"content"> {
	/** Panels to lay out, a sizer is inserted between each of them. */
	content: Component[];
}

/**
 * Inserts a sizer between each panel (horz: HSizer, else VSizer); null panels are left out.
 * The sizer resizes the panel that is not flex (the flex one takes the remaining space);
 * when both are of the same kind, the previous panel is resized.
 */
function split_content( panels: Component[], horz: boolean ) {
	const els = panels?.filter( x => !!x ) ?? [];
	const res: Component[] = [];

	els.forEach( ( p, i ) => {
		// before each panel but the first, a sizer on the side to resize
		if( i>0 ) {
			const prev = els[i-1];
			const side = prev.hasClass( "x4flex" ) && !p.hasClass( "x4flex" ) ? "after" : "before";
			res.push( horz ? new HSizer( side ) : new VSizer( side ) );
		}

		res.push( p );
	});

	return res;
}

/**
 * A horizontal box where panels are separated by sizers: panels are side by side
 * (like in a {@link HBox}) and the user can change their width.
 * The CSS class for this component is automatically generated as `x4hsplitbox`.
 *
 * @example
 * new HSplitBox( {
 *   content: [
 *     new Treeview( { width: 250, ... } ),		// resized by the sizer
 *     new Panel( { flex: 1, ... } ),			// takes the remaining space
 *   ]
 * })
 */
export class HSplitBox<P extends SplitBoxProps=SplitBoxProps,E extends ComponentEvents=ComponentEvents> extends HBox<P,E> {
	static classPrefix = "x4";

	/**
	 * Builds the box with a sizer between each panel of props.content.
	 */
	constructor( props: P ) {
		super( { ...props, content: split_content( props.content, true ) } );
	}
}

/**
 * A vertical box where panels are separated by sizers: panels are stacked
 * (like in a {@link VBox}) and the user can change their height.
 * The CSS class for this component is automatically generated as `x4vsplitbox`.
 */
export class VSplitBox<P extends SplitBoxProps=SplitBoxProps,E extends ComponentEvents=ComponentEvents> extends VBox<P,E> {
	static classPrefix = "x4";

	/**
	 * Builds the box with a sizer between each panel of props.content.
	 */
	constructor( props: P ) {
		super( { ...props, content: split_content( props.content, false ) } );
	}
}

type ContentBuilder = ( ) => Component;

/**
 * Represents an item in a {@link StackBox}.
 */
interface StackItem {
	/** Unique name for the stack item. */
	name: string;
	/** Content of the stack item, either a component or a builder function, called when the page is first selected. */
	content: Component | ContentBuilder;
	/** Title of the page; the StackBox does not show it. */
	title?: string;
}

/**
 * Events specific to the {@link StackBox} component.
 */
interface StackeBoxEvents extends ComponentEvents {
	/** Fired when the current page changes. */
	pageChange?: EvSelectionChange;
}

/**
 * Properties for the {@link StackBox} component.
 */
export interface StackBoxProps extends Omit<ComponentProps,"content"> {
	/** Name of the default page to display. */
	default: string;

	/** List of stack items. */
	items: StackItem[];

	/** Callback for page change events. */
	pageChange?: EventCallback<EvSelectionChange>;
}

/**
 * A stack item and the component built for it.
 */
interface StackItemEx extends StackItem {
	/** The component of the page, null until the page is first selected. */
	page: Component;
}

/**
 * A stack of widgets where only one widget is visible at a time.
 * The CSS class for this component is automatically generated as `x4stackbox`.
 */
export class StackBox<P extends StackBoxProps = StackBoxProps, E extends StackeBoxEvents = StackeBoxEvents>  extends Box<StackBoxProps,StackeBoxEvents> {
	static classPrefix = "x4";

	protected _items: StackItemEx[];		// the pages, in order; their component built at their first selection
	protected _cur: number;					// index in _items of the page shown; -1: none

	/**
	 * Builds the stack and shows props.default, else the first page.
	 */
	constructor( props: StackBoxProps ) {
		super( props );

		this.mapPropEvents( props, "pageChange" );

		// no page is built yet
		this._items = props.items?.map( itm => {
			return { ...itm, page: null as any};
		});

		// the page shown at start
		if( props.default ) {
			this.select( props.default );
		}
		else if( this._items.length ) {
			this.select( this._items[0].name );
		}
	}

	/**
	 * Adds a page at the end of the stack; its component is built when it is first selected.
	 * Its title is not kept.
	 */
	addItem( item: StackItem ) {
		this._items.push( {
			name: item.name,
			content: item.content,
			page: null
		});
	}

	/**
	 * Removes a page by its name, and its component when it was built; an unknown name does
	 * nothing.
	 */
	removeItem( name: string ) {
		const index = this._items.findIndex( x => x.name==name );
		if( index>=0 ) {
			// its component leaves the box, then the page leaves the list
			const pg = this._items[index];
			if( pg?.page ) {
				this.removeChild( pg.page );
			}

			this._items.splice( index, 1 );
		}
	}

	/**
	 * Shows the page of that name, its component built the first time; fires `pageChange`
	 * before the next repaint. An unknown name hides the page shown and shows none, with no event.
	 * @returns The component of the page, undefined for an unknown name.
	 */
	select( name: string ) {
		// the page shown is hidden, and deactivated when it can be
		let sel = this.query( `:scope > .selected` );
		if( sel ) {
			sel.setClass( "selected", false );
			(sel as any).deactivate?.( );
		}

		this._cur = this._items.findIndex( x => x.name==name );
		const pg = this._items[this._cur];

		if( pg ) {
			// built and added to the box at its first selection
			if( !pg.page ) {
				pg.page = this.#createPage( pg );
				this.appendContent( pg.page );
			}

			// activated when it can be, and shown
			sel = pg.page;
			if( sel ) {
				(sel as any).activate?.( );
				sel.setClass( "selected", true );
			}

			// told after the current call
			asap( ( ) => this.fire( "pageChange", { selection: [pg.name], empty: !sel } ) );
		}

		return pg?.page;
	}

	/**
	 * Gives the component of a page: its builder is called the first time and the result
	 * replaces it in page.content; the component gets the attribute data-stackname.
	 */
	#createPage( page: StackItemEx ) {

		let content: Component;
		if( page.content instanceof Function ) {
			content = page.content( );
			page.content = content;	// the builder is not called again
		}
		else {
			content = page.content;
		}

		content?.setData( "stackname", page.name );
		return content;
	}

	/**
	 * Retrieves a page by its name.
	 * @param name - The name of the page to retrieve.
	 * @returns The page content: the component, or its builder while the page was never
	 * selected; null when not found.
	 */
	getPage( name: string ) {
		const pg = this._items.find( x => x.name==name );
		return pg ? pg.content : null;
	}

	/**
	 * Gets the total number of pages in the stack.
	 * @returns The number of pages.
	 */
	getPageCount( ) {
		return this._items.length;
	}

	/**
	 * Enumerates the names of all pages in the stack.
	 * @returns An array of page names, in the order of the stack.
	 */
	enumPageNames( ) {
		return this._items.map( x => x.name );
	}

	/**
	 * Retrieves a stack item by its name.
	 * @param name - The name of the item to retrieve.
	 * @returns The stack item, with its component (`page`, null while never selected);
	 * undefined when not found.
	 */
	getItem( name: string ) {
		const pg = this._items.find( x => x.name==name );
		return pg;
	}

	/**
	 * Gets the name of the currently selected page.
	 * @returns The name of the current page, undefined when none.
	 */
	getCurPage( ) {
		const c = this._items[this._cur];
		return c?.name;
	}
}

// ### ASSIST BOX ###############################################################################

/**
 * A specialized stack box for assisted navigation, such as wizards or carousels.
 * The CSS class for this component is automatically generated as `x4assistbox`.
 */
export class AssistBox extends StackBox {
	static classPrefix = "x4";

	/**
	 * Selects the next or previous page in the stack; nothing at the ends.
	 * @param nxt - If `true`, selects the next page; otherwise, selects the previous page.
	 */
	selectNextPage( nxt = true ) {
		let p;
		if( nxt && this._cur<this._items.length-1 ) {
			p = this._items[this._cur+1];
		}
		else if( !nxt && this._cur>0 ) {
			p = this._items[this._cur-1];
		}

		if( p ) {
			this.select( p.name );
		}
	}

	/**
	 * Checks if the current page is the first page.
	 * @returns `true` if the current page is the first page.
	 */
	isFirstPage( ) {
		return this._cur==0;
	}

	/**
	 * Checks if the current page is the last page.
	 * @returns `true` if the current page is the last page.
	 */
	isLastPage( ) {
		return this._cur==this._items.length-1;
	}
}

// ### GRIDBOX ###############################################################################

/**
 * A component and its cell in a {@link GridBox}.
 */
interface GridBoxItem {
	row: number;		// starts at 0
	col: number;		// starts at 0
	item: Component;	// the component placed in the cell
}

/**
 * Properties for the {@link GridBox} component.
 */
export interface GridBoxProps extends Omit<BoxProps,"content"> {
	/** A count of equal rows, a grid-template-rows value, or its parts (see setRows). */
	rows?: number | string | string[];
	/** A count of equal columns, a grid-template-columns value, or its parts (see setCols). */
	columns?: number | string | string[];
	/** The components and their cells; they make the content. */
	items?: GridBoxItem[];
}

/**
 * Grid-based layout container.
 * Auto-generates CSS class: `x4gridbox`.
 */
export class GridBox<P extends GridBoxProps=GridBoxProps,E extends ComponentEvents=ComponentEvents> extends Box<P,E> {
	static classPrefix = "x4";

	/**
	 * Builds the grid with the rows, the columns and the items of the props.
	 */
	constructor( props: P ) {
		super( props );

		if( props.rows!==undefined ) {
			this.setRows( props.rows );
		}

		if( props.columns!==undefined ) {
			this.setCols( props.columns );
		}

		if( props.items ) {
			this.setItems( props.items );
		}
	}

	/**
	 * Sets grid rows (e.g., `2`, `"1fr 2fr"`, `["1fr", "2fr"]`).
	 * @param r - Rows definition: a number gives that many equal rows.
	 */
	setRows( r: number | string | string[] ) {
		if( isArray(r) ) {
			r = r.join( " " );
		}
		else if( isNumber(r) ) {
			r = `repeat( ${r}, 1fr )`;
		}

		this.setStyleValue( "gridTemplateRows", r );
	}

	/**
	 * Sets grid columns (e.g., `3`, `"1fr 1fr"`, `["auto", "1fr"]`).
	 * @param r - Columns definition: a number gives that many equal columns.
	 */
	setCols( r: number | string | string[] ) {
		if( isArray(r) ) {
			r = r.join( " " );
		}
		else if( isNumber(r) ) {
			r = `repeat( ${r}, 1fr )`;
		}

		this.setStyleValue( "gridTemplateColumns", r );
	}

	/**
	 * Sets the number of rows, all of the same height.
	 * @param n - Row count.
	 */
	setRowCount( n: number ) {
		this.setStyleValue( "gridTemplateRows", `repeat(${n},1fr)` );
	}

	/**
	 * Sets the number of columns, all of the same width.
	 * @param n - Column count.
	 */
	setColCount( n: number ) {
		this.setStyleValue( "gridTemplateColumns", `repeat(${n},1fr)` );
	}

	/**
	 * Sets grid template areas (e.g., `["a a", "b c"]`), one string per row.
	 * @param t - Template strings.
	 */
	setTemplate( t: string[] ) {
		this.setStyleValue( "gridTemplateAreas", t.map( x => '"' + x + '"' ).join(" ") );
	}

	/**
	 * Places items at specific grid positions; they replace the content.
	 * @param items - Array of `{row, col, item}`, row and col from 0.
	 */
	setItems( items: GridBoxItem[] ) {
		// the grid lines of CSS start at 1
		items.forEach( x => {
			x.item.setStyle( {
				gridColumn: (x.col+1)+"",
				gridRow: (x.row+1)+"",
			} );
		});

		// then they make the content
		this.setContent( items.map( x => x.item ) );
	}
}

// ### MASONRY ###############################################################################

// from a nice article of Andy Barefoot
//	https://medium.com/@andybarefoot/a-masonry-style-layout-using-css-grid-8c663d355ebb

/**
 * Properties for the {@link MasonryBox} component.
 */
interface MasonryProps extends Omit<BoxProps,"content"> {
	/** The components, each in a cell of its own. */
	items: Component[];
}

/**
 * Masonry-style layout (Pinterest-like).
 * Auto-generates CSS class: `x4masonrybox`.
 */
export class MasonryBox extends Box<MasonryProps> {
	static classPrefix = "x4";

	/**
	 * Builds the grid of props.items; each time the box is resized, the items are sized again.
	 */
	constructor(props: MasonryProps ) {
		super(props);

		this.addDOMEvent( 'resized', () => {
			this.resizeAllItems( );
		});

		if( props.items ) {
			this.setItems( props.items );
		}
	}

	/**
	 * Makes an item span as many grid rows as its height needs: the height of its `.content`
	 * child when it has one, else its own.
	 * @param item - Item to resize.
	 */
	resizeItem(item: Component) {
		// the row height and the gap of the grid, in pixels
		const style = this.getComputedStyle();

		const rowHeight = parseInt(style['gridAutoRows']);
		const rowGap = parseInt(style['rowGap']);

		// what is measured
		let content = item.query('.content');
		if( !content ) {
			content = item;
		}

		// rows and their gaps enough to hold it; nothing when the grid has no row size
		if (content && (rowHeight + rowGap)) {
			const rc = content.getBoundingRect();
			const rowSpan = Math.ceil( (rc.height + rowGap) / (rowHeight + rowGap) );
			item.setStyleValue('gridRowEnd', "span " + rowSpan);
		}
	}

	/**
	 * Resizes all items to fit the grid.
	 */
	resizeAllItems( ) {
		const els = this.queryAll( ".item" );
		els.forEach( itm => {
			this.resizeItem( itm );
		} );
	}

	/**
	 * Replaces the items, each in a Box of class `item`.
	 * @param items - Array of components.
	 */
	setItems( items: Component[] ) {
		const els = items.map( x => {
			return new Box( {
				cls: 'item',
				content: x
			} );
		});
		
		this.setContent( els );
	}
}
