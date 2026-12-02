/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file gridview.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentContent, ComponentEvents, ComponentProps, EvClick, EvContextMenu, EvDblClick, EvSelectionChange } from '../../core/component';
import { formatDate, formatDateTime, formatMoney, formatNumber, isNumber, isString, isDate, UnsafeHtml } from '../../core/core_tools';
import { DataModel, DataStore, DataView, DataRecord, EvViewChange, SortCallback } from '../../core/core_data';
import { EventCallback } from '../../core/core_events';
import { kbNav } from '../../core/core_tools';

import { Icon } from '../icon/icon';
import { Image, ImageProps } from '../image/image'
import { Box } from '../boxes/boxes';
import { CSizer } from '../sizers/sizer'
import { Viewport } from '../viewport/viewport';
import { Label, SimpleText } from '../label/label';
import icons from "../assets/icons"

import { _tr } from '../../core/core_i18n';

import "./gridview.module.scss"

// draws the cell of the column col_id for the record rec
export type CellRenderer = (rec: DataRecord, col_id: any) => Component;
// the classes added to a cell, from its value
export type CellClassifier = (data: any, rec: DataRecord, col: string ) => string;

// how the values of a column are shown
type ColType = "number" | "money" | "checkbox" | "date" | "string" | "image" | "percent" | "icon" | "date-time";

// from this many rows, one pixel of the vertical scroll is one row; under it, a row is its height
const SCROLL_LIMIT = 200;

/**
 * A column of the grid.
 */
export interface GridColumn {
	id: any;								// the field of the store shown; a column of no field is drawn by its renderer
	title: string | UnsafeHtml;				// in the header
	width: number;							// in px; computed for a flex column
	fixed?: boolean;						// on the left, out of the horizontal scroll
	flex?: number;							// its share of the width the other columns leave; a resize by hand sets it to 0
	align?: 'left' | 'center' | 'right';	// of its cells
	header_align?: 'left' | 'center' | 'right';	// of its title; left by default
	renderer?: CellRenderer;				// draws its cells, instead of the type and the formatter
	formatter?: (input: any) => string;		// the text of a cell from its value, instead of the type
	type?: ColType;							// how its values are shown; a text by default
	cls?: string;							// the class of each of its cells (.cell), in the body
	tooltip?: boolean;  // the text of a cell as its tooltip (the types shown as a text)
	sortable?: boolean | SortCallback;		// false: a double click does not sort it (sortCol does); a function: compares two values to sort the column
	footer_val?: string;					// the text of its cell in the footer
	classifier?: CellClassifier;			// the classes of a cell, from its value
}

interface GridColumnEx extends GridColumn {
	sens?: "up" | "dn";		// the view is sorted by this column: up ascending, dn descending
}

export interface GridviewEvents extends ComponentEvents {
	click?: EvClick;						// context: the record of the row
	dblClick?: EvDblClick;					// context: the record of the row
	contextMenu?: EvContextMenu;			// context: the record of the row
	selectionChange?: EvSelectionChange;	// selection: the records selected
}

export interface GridviewProps extends ComponentProps {
	footer?: boolean | Component;	// true: a footer from the footer_val of the columns; a component: that footer
	store: DataStore;
	columns: GridColumn[];
	emptyMsg?: string;				// shown when the view has no row; _tr.global.empty_list by default

	/**
	 * several rows can be selected: Ctrl (Cmd on a Mac) + click adds a row or
	 * removes it, Shift + click selects up to the row, Ctrl + A selects all
	 */
	multisel?: boolean;

	click?: EventCallback<EvClick>;
	dblClick?: EventCallback<EvDblClick>;
	contextMenu?: EventCallback<EvContextMenu>;
	selectionChange?: EventCallback<EvSelectionChange>;
	sort?: {							// the sort at start
		field_id: string;			// the id of the column
		asc?: boolean;				// true: ascending; else descending
	}
}

// the grid can handle 4_095 columns and (1_048_575-1)/2 rows: a limit of Chrome, the most
// pixels of a scroll bar

/**
 * Shows the records of a DataStore in rows and columns; only the rows in view are built.
 *
 * @cssvar
 * ```
 * --gridview-background
 * --gridview-border
 * --gridview-header-cell-background
 * --gridview-header-cell-color
 * --gridview-header-sort-color
 * --gridview-header-cell-vline
 * --gridview-header-cell-border
 * --grid-check-background
 * --grid-check-color
 * --grid-check-background-hover
 * --grid-check-color-hover
 * --grid-perc-background
 * --grid-perc-color
 * --grid-perc-background-hover
 * --grid-perc-color-hover
 * --gridview-cell-color
 * --gridview-cell-color-sel
 * --gridview-cell-vline
 * --gridview-row-background
 * --gridview-row-odd-background
 * --gridview-row-border
 * --gridview-row-background-hover
 * --gridview-row-background-hover-sel
 * --gridview-row-background-sel
 * --gridview-row-color-sel
 * --gridview-fix-border
 * ```
 */
export class Gridview<P extends GridviewProps = GridviewProps, E extends GridviewEvents = GridviewEvents> extends Component<P,E> {
	static classPrefix = "x4";

	#dataview: DataView;				// the store, filtered and sorted: the rows shown
	#datamodel: DataModel;				// the model of the store: reads the values of the records

	#columns: GridColumnEx[];			// those of the props: their widths and their sort are kept in them

	#lock: number;						// the locks not released; above 0: nothing is drawn
	#dirty: number;						// 1 once built: the last unlock draws the rows

	#row_height: number;				// in px, from --row-height

	#left: number;						// the horizontal scroll of the viewport, in px
	#top: number;						// the vertical scroll of the viewport, in px (a pixel per row from SCROLL_LIMIT rows)

	#body: Component;					// holds the rows, as high as all of them
	#viewport: Component;				// scrolls the body

	#fheader: Box;						// the header of the fixed columns; null: none
	#hheader: Box;						// the header of the other columns
	#vheader: Box;						// the fixed columns of the rows drawn
	#ffooter: Box;						// the footer of the fixed columns; null: none
	#footer: Box;						// the footer of the other columns

	#vis_rows: Map<number, { h: Component, r: Component }>;	// the rows drawn, by index: h their fixed part (null: none), r the rest
	#start: number;						// the index of the first row drawn
	#end: number;						// the index after the last row that fits in the grid

	#selection: Set<any>;				// the ids of the selected records: a row changes place when the view is sorted

	#has_fixed: boolean;				// a column is fixed
	#has_footer: boolean;				// props.footer is true: the footer is built from the columns

	/**
	 * Builds the grid and its handlers; its content is built each time it comes in the document.
	 */
	constructor(props: P) {
		super(props);

		// nothing drawn, no row, nothing selected; the row height is read from the stylesheet later
		this.#lock = 0;
		this.#dirty = 0;

		this.#row_height = 32;

		this.#left = 0;
		this.#top = 0;

		this.#vis_rows = new Map();
		this.#selection = new Set();
		this.#has_fixed = false;
		this.#has_footer = props.footer===true;

		// a footer of the application gets the look of the footer of the grid
		if( props.footer instanceof Component ) {
			props.footer.addClass( "gadget-footer packed" );
		}

		// each column copied: the grid writes its widths, flex, sort and title in its own,
		// the caller's stay as given (getColumns gives the grid's)
		this.#columns = props.columns.map( x => ( { ...x } ) );

		this.mapPropEvents( props, "click", "dblClick", "contextMenu", "selectionChange" );

		// locked until it is in the document; focusable, for its keys
		this.lock(true);
		this.setAttribute("tabindex", 0);

		// in the document: its content built, its rows drawn
		this.addDOMEvent("created", () => {
			// back in the document: the view follows its store again (see "removed")
			if (this.#dataview) {
				this.#dataview.open( );
			}

			this.#init();
			this.#dirty = 1;
			this.lock(false);
		});

		// out of the document: its store must not keep the grid alive, nor redraw it
		this.addDOMEvent("removed", () => {
			if (this.#dataview) {
				this.#dataview.close( );
			}

			// as before its first insertion: nothing is drawn out of the document
			this.lock( true );
		});

		// a new size: the flex columns share the new width, the rows that fit are drawn
		this.addDOMEvent("resized", () => {
			this.#updateFlexs( );
			this.#computeFullSize( );
			this.#update( true );
		});

		this.addDOMEvent( "keydown", (e) => {
			this.#on_key( e );
		})

		// the handlers of the grid itself are put once, here. #init builds what is
		// inside the grid, each time it comes in the document

		// the wheel
		this.addDOMEvent("wheel", (ev: WheelEvent) => {
			// many rows: one pixel of the scroll bar is one row, wherever the pointer is
			if (ev.deltaY && this.#dataview && this.#dataview.getCount() >= SCROLL_LIMIT) {
				this.#viewport.dom.scrollBy(0, ev.deltaY < 0 ? -1 : 1);
				ev.stopPropagation();
				ev.preventDefault();
			}
			else if (this.#has_fixed && ev.deltaY) {
				// on the fixed columns, which have no scroll bar: the viewport scrolls by a row
				let t = ev.target as Node;

				while (t != this.dom) {
					if (t == this.#vheader.dom) {
						this.#viewport.dom.scrollBy(0, ev.deltaY < 0 ? -this.#row_height : this.#row_height);
						ev.stopPropagation();
						ev.preventDefault();
						break;
					}

					t = t.parentNode;
				}
			}
		})

		// the index of the row under the pointer; undefined: none
		const targetRow = ( e: MouseEvent ) => {
			let el = Component.parentElement(e.target as HTMLElement, Component);

			while (el && !el.hasClass("row")) {
				el = el.parentElement();
			}

			if (el) {
				return el.getIntData("row");
			}
			
			return undefined;
		}

		// true when the pointer is in a header of the columns
		const inColHeader = ( e: MouseEvent ) => {
			let el = Component.parentElement(e.target as HTMLElement, Component);

			while (el && !el.hasClass("col-header")) {
				el = el.parentElement();
			}

			return !!el;
		}

		// multisel, Ctrl + click: one row more, or one row less
		const toggleRow = ( row: number ) => {
			const id = this.#dataview.getIdByIndex( row );
			if( !this.#selection.has( id ) ) {
				this.#addSelection( row );
				return;
			}

			this.#selection.delete( id );
			this.queryAll(`.row[data-row="${row}"]`).forEach(el => {
				el.removeClass("selected");
			});

			this.fire("selectionChange", { selection: this.getSelection( ) ?? [], empty: this.#selection.size==0 } );
		}

		// multisel, Shift + click: from the row that was selected last to this one
		const selectTo = ( row: number ) => {
			let last: any;

			for (const id of this.#selection) {
				last = id;
			}

			const from = this.#dataview.indexOfId( last );

			this.#clearSelection( false );

			// the row to start from is added last: the next Shift + click starts from it too
			if( from<0 ) {
				this.#addSelection( row, false );
			}
			else if( from<=row ) {
				for( let r=row; r>=from; r-- ) {
					this.#addSelection( r, false );
				}
			}
			else {
				for( let r=row; r<=from; r++ ) {
					this.#addSelection( r, false );
				}
			}

			this.fire("selectionChange", { selection: this.getSelection( ), empty: false } );
		}

		// a click on a row selects it; with multisel, Ctrl (Cmd on a Mac) or Shift change the selection
		this.addDOMEvent("click", (e) => {
			const row = targetRow( e );
			if (row!==undefined ) {
				if( this.props.multisel && ( e.ctrlKey || e.metaKey ) ) {
					toggleRow( row );
				}
				else if( this.props.multisel && e.shiftKey && this.#selection.size ) {
					selectTo( row );
				}

				// this row alone
				else if( this.#selection.size!=1 || !this.#selection.has( this.#dataview.getIdByIndex( row ) ) ) {
					this.#clearSelection( false );
					this.#addSelection(row);
				}

				// once the selection is what the click made it
				const rec = this.#dataview.getByIndex( row );
				this.fire( "click", { context: rec } );
			}

			// a click in a column header sorts or sizes it: what is selected stays
			else if( !inColHeader( e ) ) {
				this.#clearSelection( true );
			}
		});

		// a double click on a row: selected, unless it is already, then told
		this.addDOMEvent("dblclick", (e) => {
			const row = targetRow( e );
			if (row!==undefined ) {
				if( !this.#selection.has( this.#dataview.getIdByIndex( row ) ) ) {
					this.#clearSelection( false );
					this.#addSelection(row);
				}

				this._on_dblclk( e, row );

				const rec = this.#dataview.getByIndex( row );
				this.fire( "dblClick", { context: rec } );
			}
		});

		// the menu on a row; the menu of the browser never shows on the grid
		this.addDOMEvent("contextmenu", (e) => {
			const row = targetRow( e );
			if (row!==undefined ) {
				// on a selected row, the menu is for all that is selected
				if( !this.#selection.has( this.#dataview.getIdByIndex( row ) ) ) {
					this.#clearSelection( false );
					this.#addSelection(row);
				}

				const rec = this.#dataview.getByIndex( row );
				this.fire( "contextMenu", { uievent: e, context: rec } );
			}

			e.preventDefault( );
			e.stopPropagation( );
		});

		// with fixed columns a row is in two parts: both get the hover by hand
		this.addDOMEvent("mouseover", (e) => {

			if (!this.#has_fixed) {
				return;
			}

			let el = Component.parentElement(e.target as HTMLElement, Component);

			while (el && !el.hasClass("row")) {
				el = el.parentElement();
			}

			if (el) {
				const data = el.getData("row");

				this.queryAll(".hover").forEach(x => x.removeClass("hover"));

				if (data) {
					const rows = this.queryAll(`.row[data-row="${data}"]`);
					rows.forEach(x => x.addClass("hover"));
				}
			}
		});

		// out of the grid: no row is hovered
		this.addDOMEvent("mouseleave", (e) => {

			if (!this.#has_fixed) {
				return;
			}

			this.queryAll(".hover").forEach(x => x.removeClass("hover"));
		});

		// multisel: Ctrl + A (Cmd + A on a Mac) selects all
		if( props.multisel ) {
			this.addShortcut( "Mod+A", ( ) => this.selectAll( ) );
		}

		// the store, and its sort at start
		if (props.store) {
			this.setStore(props.store);

			if( props.sort ) {
				this.sortCol( props.sort.field_id, props.sort.asc===true );
			}
		}
	}

	/**
	 * Moves the selection with the arrows up and down, Home, End and the page keys; the other keys
	 * go on.
	 */
	#on_key( ev: KeyboardEvent ) {
		// a disabled grid lets every key go on
		if( this.isDisabled() ) {
			return;
		}

		// the keys it takes stop here, even with no row to go to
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

			case "PageDown": {
				this.navigate( kbNav.pgdn );
				break;
			}

			case "PageUp": {
				this.navigate( kbNav.pgup );
				break;
			}

			default: {
				return;
			}
		}

		ev.preventDefault( );
		ev.stopPropagation( );
	}

	/**
	 * Selects the row sens leads to, from the first row selected, and scrolls to it; with none
	 * selected, down goes to the first row and up to the last. false: no row to go to.
	 */
	navigate( sens: kbNav ) {
		// no row to go to
		if( !this.#dataview || !this.#dataview.getCount( ) ) {
			return false;
		}

		// the row to start from: the one of the first selected record
		let fsel = -1;
		if( this.#selection.size ) {
			fsel = this.#dataview.indexOfId( this.#selection.values().next().value );
		}

		// none: down, page down and home start at the first row; up, page up and end at the last
		if( fsel<0 ) {
			const fromLast = sens==kbNav.prev || sens==kbNav.pgup || sens==kbNav.last;
			if( fromLast ) {
				sens = kbNav.last;
			}
			else {
				sens = kbNav.first;
			}
		}

		// the first or the last row
		if( sens==kbNav.first || sens==kbNav.last ) {
			let nel = sens==kbNav.first ? 0 : this.#dataview.getCount()-1;
			this.#clearSelection( false );
			this.#addSelection( nel );
			this.#scrollToIndex( nel );
			return true;
		}
		// the row above or under, when there is one
		else if( sens==kbNav.prev || sens==kbNav.next ) {
			let nel = sens==kbNav.next ? fsel+1 : fsel-1;
			if( nel>=0 && nel<this.#dataview.getCount() ) {
				this.#clearSelection( false );
				this.#addSelection( nel );
				this.#scrollToIndex( nel );
				return true;
			}
		}
		// a page: as many rows as are drawn, up to the ends of the view
		else if( sens==kbNav.pgdn || sens==kbNav.pgup ) {
			const pgh = this.#vis_rows.size;

			let sby = sens==kbNav.pgdn ? pgh : -pgh;
			let nel = fsel+sby;

			if( nel<0 ) {
				nel = 0;
			}
			else if( nel>=this.#dataview.getCount() ) {
				nel = this.#dataview.getCount()-1;
			}

			if( nel!=fsel ) {
				// the row it starts from is in view: the viewport scrolls by a page, the row selected
				// keeps its place on the screen; out of view (scrolled away): the row selected is
				// brought into view
				const startShown = this.#vis_rows.has( fsel );

				this.#clearSelection( false );
				this.#addSelection( nel );

				if( startShown ) {
					// a page in pixels; a pixel per row from SCROLL_LIMIT rows
					if (this.#dataview.getCount() < SCROLL_LIMIT) {
						sby *= this.#row_height;
					}

					this.#viewport.dom.scrollBy( 0, sby );
				}
				else {
					this.#scrollToIndex( nel );
				}

				return true;
			}
		}

		return false;
	}

	/**
	 * Scrolls to the row at index; block: as the block of scrollIntoView, for a row drawn.
	 */
	#scrollToIndex( index: number, block = 'nearest' ) {

		// not built yet: nothing to scroll
		if( !this.#viewport ) {
			return;
		}

		// drawn: brought into view
		let rows = this.queryAll(`.row[data-row="${index}"]`);
		if (rows.length) {
			rows.forEach( row => {
				row.scrollIntoView({ block: block as any } );
			} );
		}

		// not drawn: the viewport scrolls to put it on top, and the scroll draws it
		else {
			let top = index;
			if (this.#dataview.getCount() < SCROLL_LIMIT) {
				top *= this.#row_height;
			}

			this.#viewport.dom.scrollTo( 0, top );
		}
	}

	/**
	 * Shows the records of store, through a view of its own; null: no store. The ids selected that
	 * the new store has are kept; the others leave the selection, with a selectionChange.
	 */
	setStore(store: DataStore) {

		// a change of the view: the rows are drawn again
		const on_change = (ev: EvViewChange) => {
			// nothing built yet: they are drawn when it comes in the document
			if( !this.#viewport ) {
				return;
			}

			// the data or the filter changed: a record that left the view leaves the selection
			if (ev.change_type != 'sort') {
				let lost = false;

				for (const id of this.#selection) {
					if (this.#dataview.indexOfId( id ) < 0) {
						this.#selection.delete( id );
						lost = true;
					}
				}

				if (lost) {
					this.fire("selectionChange", { selection: this.getSelection( ) ?? [], empty: this.#selection.size==0 } );
				}
			}

			// the flex columns, the size of the body, the rows
			this.#updateFlexs( );
			this.#computeFullSize();
			this.#update(true);
		}

		// the previous view stops following its store
		if (this.#dataview) {
			this.#dataview.close( );
		}

		// a view of the new store, followed by the grid; told once as a change: drawn at once when
		// the grid is built, the ids it does not have leave the selection
		if (store) {
			this.#dataview = new DataView({ store: store });
			this.#datamodel = store.getModel();
			this.#dataview.on('view_change', on_change);
			this.#dataview.changed( );
		}
		// no store: no row, nothing selected
		else {
			this.#dataview = null;
			this.#datamodel = null;
			this.#clearSelection( true );

			if( this.#viewport ) {
				this.#computeFullSize( );
				this.#update( true );
			}
		}
	}

	/**
	 * The view the grid shows: its store, filtered and sorted; none without a store.
	 */
	getView( ): DataView {
		return this.#dataview;
	}

	/**
	 * lock( true ) stops the drawing of the rows, lock( false ) ends it; the locks are counted: once
	 * the grid is built, the last unlock draws the rows again.
	 */
	lock(lock: boolean) {
		if (lock) {
			this.#lock++;
		}

		// an unlock too many leaves it at 0: the grid goes on drawing
		else if (this.#lock > 0) {
			if (--this.#lock == 0 && this.#dirty) {
				this.#update( true );
			}
		}
	}

	/**
	 * The number of columns, fixed ones included.
	 */
	#getColCount() {
		return this.#columns.length;
	}

	/**
	 * The column at index.
	 */
	#getCol(index: number) {
		return this.#columns[index];
	}

	/**
	 * Builds the header of the fixed columns (fixed) or of the others: a title, a sort mark and a
	 * sizer per column. null: fixed, and no column is.
	 */
	#buildColHeader(fixed: boolean) {
		const els: Component[] = [];

		const count = this.#getColCount();

		// a cell per column of this part
		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if ((!!cdata.fixed) != fixed) {
				continue;
			}

			const sizer = new CSizer("right");

			sizer.on("stop", ( ) => {
				// the flex columns took what was left: the body gets the width of its columns
				this.#updateFlexs( );
				this.#computeFullSize( );
			})

			// the column takes the width dragged, as its own: no more flex
			sizer.on("resize", (ev) => {
				const size = Math.max( ev.size, 16 );		// 16px at least: the min-width of a .cell
				cdata.width = size;
				cdata.flex  = 0;

				// its cells follow; the body, or the fixed part, takes the width of the header
				const cols = this.queryAll(`[data-col="${col}"]`)
				cols.forEach(c => {
					c.setStyleValue("width", size + "px");
				});

				const rh = header.getBoundingRect();

				if (!fixed) {
					this.#body.setStyleValue("width", rh.width + "px");
				}
				else {
					this.setStyleVariable("--fixed-width", rh.width + "px");
				}
			})

			// a double click on the sizer: the column takes its share of the place
			// that is left (flex 1). To stop taking it, the sizer is dragged
			sizer.addDOMEvent("dblclick", (ev) => {
				// both: the cell under the sizer sorts its column on a double click
				ev.stopPropagation( );
				ev.preventDefault( );

				// a fixed column is not in the place that is shared
				if (fixed || cdata.flex) {
					return;
				}

				cdata.flex = 1;

				this.#updateFlexs( );
				this.#computeFullSize( );
			});

			const cell = new Component({
				cls: `cell`,
				attrs: { "data-col": col },
				style: { width: cdata.width ? cdata.width + "px" : undefined },
				content: [
					new SimpleText({ cls: 'title', text: cdata.title, align: cdata.header_align ?? "left" }),
					new Component({ cls: "sorter" }),
					sizer
				]
			});

			// the column the grid is sorted by
			if (cdata.sens) {
				cell.addClass( cdata.sens==="up" ? "sorted" : "sorted desc" );
			}

			// a double click, or two taps less than 300ms apart, sorts by this column
			cell.addDOMEvent("touchend", () => {
				const last = cell.getInternalData("touchend");
				const now = Date.now();
				const delta = last ? now - last : 0;
				if (delta > 30 && delta < 300) {
					this.#sortCol(col);
				}
				else {
					cell.setInternalData("touchend", now);
				}
			})

			cell.addDOMEvent("dblclick", () => {
				this.#sortCol(col);
			});

			els.push(cell);
		}

		// no fixed column: no fixed header
		if (fixed && els.length == 0) {
			return null;
		}

		const header = new Box({ cls: "col-header", content: els });
		header.setClass("fixed", fixed);

		return header;
	}

	/**
	 * Builds the footer of the fixed columns (fixed) or of the others, a cell per column with its
	 * footer_val. null: no footer in the props, or fixed and no column is.
	 */
	#buildColFooter(fixed: boolean): Box {

		if( !this.props.footer ) {
			return null;
		}

		const els: Component[] = [];

		const count = this.#getColCount();

		// a cell per column of this part; a double click on it sorts by its column
		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if ((!!cdata.fixed) != fixed) {
				continue;
			}

			const cell = new Component({
				cls: `cell`,
				attrs: { "data-col": col },
				style: { width: cdata.width ? cdata.width + "px" : undefined },
				content: [
					new SimpleText({ text: cdata.footer_val }),
				]
			});

			cell.addDOMEvent("dblclick", () => {
				this.#sortCol(col);
			});

			els.push(cell);
		}

		// no fixed column: no fixed footer
		if (fixed && els.length == 0) {
			return null;
		}

		const footer = new Box({ cls: "col-footer", content: els });
		footer.setClass("fixed", fixed);
		return footer;
	}

	/**
	 * Sorts the view by the column at index col, and draws the rows again. ascending undefined:
	 * the other way when it is sorted ascending, else ascending.
	 */
	#sortCol(col: number, ascending?: boolean ) {

		// sortable false: the user cannot sort the column; the code can (sortCol, props.sort)
		const cdata = this.#getCol(col);
		const byHand = ascending===undefined;
		if( byHand && cdata.sortable===false ) {
			return;
		}

		// later, by a named timer: the calls that come together make one sort, the last one (the
		// handler of a double click can be called twice for one event)
		this.setTimeout("sort", 50, () => {
			let asc = true;

			if( ascending===undefined ) {
				// a double click on the sorted column reverses it
				asc = cdata.sens!=="up";
			}
			else {
				asc = ascending;
			}

			// one column is sorted. It is kept in the columns, not in the header: the header
			// may not be built yet, and is built again each time the grid comes in the document
			this.#columns.forEach( c => {
				c.sens = undefined;
			} );
			cdata.sens = asc ? "up" : "dn";

			// the mark on the header of this column alone
			const sorted = this.queryAll(".sorted");
			sorted.forEach(x => x.removeClass("sorted asc desc"));

			const scol = this.query(`.col-header .cell[data-col="${col}"]`);
			if( scol ) {
				scol.setClass("sorted");
				scol.setClass("desc", !asc);
			}

			// the numeric types are compared as numbers
			let num = false;
			switch (cdata.type) {
				case "checkbox":
				case "money":
				case "number":
				case "percent": {
					num = true;
				}
			}

			// sorted, a function of the column as the comparison; the rows drawn again
			this.#dataview.sort([{
				field: cdata.id,
				ascending: asc,
				numeric: num,
				callback: cdata.sortable instanceof Function ? cdata.sortable : undefined,
			}]);

			this.#update(true);

			// sorted by hand (a double click, a double tap): what is selected is shown where it went
			if( ascending===undefined && this.#selection.size ) {
				this.#scrollToIndex( this.#dataview.indexOfId( this.#selection.values().next().value ) );
			}
		});
	}

	/**
	 * Sorts the view by the column whose id is colIdx (an id, not an index); nothing when no
	 * column has it.
	 */
	sortCol( colIdx: any, ascending: boolean ) {

		const idx = this.#columns.findIndex( x => x.id === colIdx );
		if( idx>=0 ) {
			this.#sortCol( idx, ascending );
		}
	}

	/**
	 * The content of the cell of column for rec; null or undefined: an empty cell. The class the
	 * classifier gives is pushed in extra_cls.
	 */
	#renderCell(rec: DataRecord, column: GridColumnEx, extra_cls: string[] ): ComponentContent {

		const col = column.id;
		const type = column.type;

		// a column that is not a field of the model (actions...) has only its renderer to draw it
		if( column.renderer && isString( col ) && this.#datamodel.getFieldIndex( col )<0 ) {
			return column.renderer( rec, col );
		}

		// no value: an empty cell
		let data = this.#datamodel.getRaw(col, rec);
		if (data === undefined || data === null) {
			return null;
		}

		// the renderer draws the value
		if( column.renderer ) {
			const cell = column.renderer( rec, col );
			return cell;
		}

		// the class of the cell, from its value
		if( column.classifier ) {
			extra_cls.push( column.classifier( data, rec, col ) );
		}

		// a function as value draws the cell
		if (data instanceof Function) {
			return data(rec, col);
		}

		// the formatter gives its text
		if( column.formatter ) {
			return column.formatter( data );
		}

		// else the type: a component, or a text
		switch (type) {
			case "checkbox": {
				if (data) {
					return new Icon({ cls: "cell-check", iconId: icons.check });
				}

				return undefined;
			}

			case "image": {
				if (isString(data)) {
					const props: ImageProps = { src: data, fit: "scale-down" };
					return new Image( props );
				}

				return undefined;
			}

			case "number": {
				if (!isNumber(data)) {
					return "NaN";
				}

				data = formatNumber(data as number);
				break;
			}

			case "money": {
				if (!isNumber(data)) {
					return "NaN";
				}

				data = formatMoney(data as number);
				break;
			}

			case "percent": {
				return new Box({
					cls: "percent",
					content: new Component({ cls: "bar", width: data + "%" })
				});
			}

			case "icon": {
				return new Icon({ iconId: data + "" });
			}

			case "date": {
				// a text (as json gives it) is read as a date; a text that is not one is shown as it is
				const date = isString( data ) ? new Date( data ) : data;
				data = isDate( date ) ? formatDate( date ) : data + "";
				break;
			}

			case "date-time": {
				// the same, with the time
				const date = isString( data ) ? new Date( data ) : data;
				data = isDate( date ) ? formatDateTime( date ) : data + "";
				break;
			}

			default: {
				data = data + "";
				break;
			}
		}

		// the text in a span, as its tooltip too when the column asks
		return new Component({
			tag: "span",
			content: data,
			tooltip: column.tooltip ? data : undefined
		});
	}

	/**
	 * Builds the part of the row rowid out of the fixed columns; top: its place in the body, in px.
	 */
	#buildRow(rowid: number, rec: DataRecord, top: number) {

		const els: Component[] = [];
		const count = this.#getColCount();

		// a cell per column out of the fixed part: its content, its alignment, its classes
		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if (cdata.fixed) {
				continue;
			}

			const extra: string[] = []
			const content = this.#renderCell(rec, cdata, extra );

			let align: string;
			switch (cdata.align) {
				case "center": {
					align = "center";
					break;
				}
				case "right": {
					align = "end";
					break;
				}
			}

			const el = new Component({
				cls: "cell",
				style: { width: cdata?.width ? cdata.width + "px" : undefined, justifyContent: align },
				content
			});

			if( extra.length ) {
				el.addClass( extra.join(' ') );
			}

			if (cdata.type) {
				el.addClass(cdata.type);
			}

			// the class of the column, on each of its cells
			if (cdata.cls) {
				el.addClass(cdata.cls);
			}

			el.setData("col", col + "");
			el.setData("row", rowid + "")

			els.push(el);
		}

		// the row at its place, with its marks
		const rowel = new Box({ cls: "row", style: { top: top.toFixed(2) + "px" }, content: els });
		this.#markRow( rowel, rowid, rec );

		return rowel;
	}

	/**
	 * The marks of a row, in the body or in the fixed part: its row, selected or not, odd or even.
	 */
	#markRow( rowel: Box, rowid: number, rec: DataRecord ) {
		rowel.setData( "row", rowid + "" );

		if( this.#selection.has( this.#dataview.getRecId( rec ) ) ) {
			rowel.addClass( "selected" );
		}

		// odd and even counted from 1: the first row is odd
		if( rowid&1 ) {
			rowel.addClass( "even" );
		}
		else {
			rowel.addClass( "odd" );
		}
	}

	/**
	 * Builds the part of the row rowid in the fixed columns; top: its place, in px.
	 */
	#buildRowHeader(rowid: number, rec: DataRecord, top: number) {

		const cols: Component[] = [];
		const count = this.#getColCount();

		// a cell per fixed column: its content, its alignment, its classes
		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if (!cdata?.fixed) {
				continue;
			}

			const extra: string[] = [];
			const content = this.#renderCell(rec, cdata, extra );

			let align = "start";
			switch (cdata.align) {
				default: {
					align = "start";
					break;
				}
				case "center": {
					align = "center";
					break;
				}
				case "right": {
					align = "end";
					break;
				}
			}

			const el = new Component({
				cls: "cell",
				style: { width: cdata?.width ? cdata.width + "px" : undefined, justifyContent: align },
				content
			});

			if( extra.length ) {
				el.addClass( extra.join(' ') );
			}

			if (cdata.type) {
				el.addClass(cdata.type);
			}

			// the class of the column, on each of its cells
			if (cdata.cls) {
				el.addClass(cdata.cls);
			}

			el.setData("col", col + "");
			el.setData("row", rowid + "")

			cols.push(el);
		}

		// the row at its place, with its marks
		const rowel = new Box({ cls: "row", style: { top: top + "px" }, content: cols });
		this.#markRow( rowel, rowid, rec );

		return rowel;
	}

	/**
	 * Shares the width of the viewport the columns without flex leave among the flex ones, by
	 * their flex; 32px at least each.
	 */
	#updateFlexs( ) {
		let maxw = 0;
		let flexc = 0;

		const ccount = this.#getColCount();

		// the width of the columns without flex, the sum of the flexs
		for (let x = 0; x < ccount; x++) {
			const cdata = this.#getCol(x);

			// the fixed columns are not in the viewport: their width is not taken from its own
			if( cdata.fixed ) {
				continue;
			}

			if( cdata.flex ) {
				flexc += cdata.flex;
			}
			else {
				maxw  += cdata.width;
			}
		}

		// each flex column takes its share, and its cells follow
		if( flexc ) {
			const width = this.#viewport.dom.clientWidth;
			const delta = width - maxw;
			const fw = delta / flexc;

			for (let col = 0; col < ccount; col++) {
				const cdata = this.#getCol(col);
				if( !cdata.fixed && cdata.flex ) {
					cdata.width = Math.max( cdata.flex*fw, 32 );

					const cols = this.queryAll(`[data-col="${col}"]`)
					cols.forEach(c => {
						c.setStyleValue("width", cdata.width + "px");
					});
				}
			}
		}
	}

	/**
	 * Sizes the body to all the rows and the columns, the fixed part to its columns and to all the
	 * rows; notes when a column is fixed.
	 */
	#computeFullSize() {

		let maxw = 0;
		let maxfw = 0;

		const ccount = this.#getColCount();

		// the width of the fixed columns, and of the others
		for (let x = 0; x < ccount; x++) {
			const cdata = this.#getCol(x);
			let w = 0;

			if (cdata.fixed) {
				this.#has_fixed = true;
			}
			
			if ( cdata.width) {
				w += cdata.width;
			}
			
			if (cdata.fixed) {
				maxfw += w;
			}
			else {
				maxw += w;
			}
		}

		// the height of all the rows; from SCROLL_LIMIT rows, a pixel per row plus the last page
		// in pixels, so that the scroll ends on the last rows
		const maxr = this.#dataview ? this.#dataview.getCount() : 0;
		let maxh = maxr;

		if (maxr < SCROLL_LIMIT) {
			maxh *= this.#row_height;
		}
		else {
			const height = this.#body.dom.parentElement.clientHeight;
			const npage = height / this.#row_height;
			maxh = maxr - Math.floor(npage) + npage * this.#row_height;
		}

		// no row: the body fills the viewport, for the empty message
		this.setStyleVariable("--fixed-width", maxfw + "px");
		this.#body.setStyleValue("height", maxh==0 ? "100%" : maxh + "px");
		this.#body.setStyleValue("width", maxw + "px");
		this.#vheader.setStyleValue("height", maxh + "px");
	}

	/**
	 * Builds what is inside the grid: the viewport and its body, the headers, the fixed part, the
	 * footers; each time the grid comes in the document.
	 */
	#init() {
		// the body of the rows, in a viewport that scrolls it
		this.#body = new Component({ cls: "body" });

		this.#viewport = new Viewport({ content: this.#body });

		// no footer: no room for it
		if (!this.props.footer) {
			this.setStyleVariable("--footer-height", "0");
		}

		// a scroll: the headers and the fixed part follow it (--left, --top), the rows in view are drawn
		this.#viewport.addDOMEvent( "scroll", (ev) => {
			this.#left = this.#viewport.dom.scrollLeft;
			this.setStyleVariable("--left", -this.#left + "px");

			this.#top = this.#viewport.dom.scrollTop;
			this.setStyleVariable("--top", -this.#top + "px");

			this.#update()
		});

		// the headers, the fixed part, the footers: built from the columns, or the footer of the props
		this.#updateFlexs( );

		this.#fheader = this.#buildColHeader(true);
		this.#hheader = this.#buildColHeader(false);
		this.#vheader = new Box({ cls: "row-header" })

		let rfooter: Component = null;
		if (this.#has_footer===true ) {
			this.#ffooter = this.#buildColFooter(true);
			this.#footer = this.#buildColFooter(false);
		}
		else if( this.props.footer ) {
			rfooter = this.props.footer as Component
		}

		this.setContent([this.#viewport, this.#fheader, this.#hheader, this.#ffooter, this.#footer, rfooter, this.#vheader]);

		// the height of a row, from the stylesheet; then the sizes
		{
			const rh = this.getStyleVariable("--row-height");
			this.#row_height = parseInt(rh);
		}

		this.#computeFullSize();
	}

	/**
	 * Called on a double click on the row at index row, once it is selected and before dblClick;
	 * does nothing here: a derived class may override it.
	 */
	protected _on_dblclk( e: UIEvent, row: number ) {

	}

	/**
	 * Draws the rows in view, unless the grid is locked. force: all built again; else nothing is
	 * done while the same rows are in view, and the rows drawn already are kept.
	 */
	#update(force = false) {

		// locked: nothing is drawn
		if (!this.#lock) {
			const rc = this.getBoundingRect();

			// no row: the empty message
			const rowc = this.#dataview ? this.#dataview.getCount() : 0;

			if( rowc==0 ) {
				this.#body.setContent( new Label( { cls: "empty vertical", icon: icons.empty, text: this.props.emptyMsg ?? _tr.global.empty_list } ) );

				// no row in the fixed part either: hidden, the message takes the whole width
				this.#vheader.clearContent( );
				this.#vheader.addClass( "@hidden" );
				return;
			}

			// the rows that fit in the grid, from the scroll (a pixel per row from SCROLL_LIMIT rows)
			const mul = rowc < SCROLL_LIMIT ? this.#row_height : 1;

			const start = Math.floor(this.#top / mul);
			const end = start + Math.ceil(rc.height / this.#row_height);
			const hasFixed = this.#has_fixed;

			// drawn again when other rows are in view, or forced
			if (this.#start != start || this.#end != end || force) {

				const rows: Component[] = [];
				const headers: Component[] = [];

				// forced: no row drawn is kept
				if (force) {
					this.#vis_rows.clear();
				}

				let newvis: Map<number, { h: Component, r: Component }> = new Map();

				let y = start * mul;

				// each row: when drawn already, moved to its place, else built; with fixed columns,
				// its fixed part too
				for (let row = start; row < end && row < rowc; row++, y += this.#row_height) {

					let el = this.#vis_rows.get(row);
					const rec = this.#dataview.getByIndex(row);

					if (hasFixed) {
						if (!el) {
							el = {
								h: this.#buildRowHeader(row, rec, y),
								r: this.#buildRow(row, rec, y),
							};
						}
						else {
							el.h.setStyleValue("top", y + "px");
							el.r.setStyleValue("top", y + "px");
						}

						headers.push(el.h);
					}
					else {
						if (!el) {
							el = { h: null, r: this.#buildRow(row, rec, y), };
						}
						else {
							el.r.setStyleValue("top", y + "px");
						}
					}

					rows.push(el.r);
					newvis.set(row, el);
				}

				// one more empty row under the last one of the fixed part
				if (hasFixed) {
					headers.push(new Component({ cls: "cell-out", style: { top: y + "px" } }));
				}

				// these rows take the place of the ones drawn; the fixed part shown only with fixed columns
				this.#vis_rows = newvis;
				this.#start = start;
				this.#end = end;

				this.#body.setContent(rows);

				if (hasFixed) {
					this.#vheader.removeClass("@hidden");
					this.#vheader.setContent(headers);
				}
				else {
					this.#vheader.addClass("@hidden");
				}
			}
		}
	}

	/**
	 * Selects no row; no selectionChange.
	 */
	clearSelection( ) {
		this.#clearSelection( false );
	}

	/**
	 * Selects every record of the view (with multisel only).
	 * The id of each record is kept, and selectionChange gives them all:
	 * on a very large view this costs memory.
	 */
	selectAll( ) {
		// with multisel, and rows
		const count = this.#dataview ? this.#dataview.getCount( ) : 0;
		if( !this.props.multisel || !count ) {
			return;
		}

		// every id, the rows drawn marked, then told
		for( let row=0; row<count; row++ ) {
			this.#selection.add( this.#dataview.getIdByIndex( row ) );
		}

		this.queryAll(".row").forEach(el => {
			el.addClass("selected");
		});

		this.fire("selectionChange", { selection: this.getSelection( ), empty: false } );
	}

	/**
	 * Selects no row; notify: selectionChange, only when a row was selected.
	 */
	#clearSelection( notify: boolean ) {
		// nothing selected: nothing to tell
		if( !this.#selection.size ) {
			return;
		}

		// the rows drawn unmarked, the ids dropped, then told
		this.queryAll(".row.selected").forEach(el => {
			el.removeClass("selected");
		});

		this.#selection.clear();
		if( notify ) {
			this.fire("selectionChange", { selection: [], empty: true } );
		}
	}

	/**
	 * Adds the row at index rowid to the selection; notify: selectionChange, with all the selection.
	 */
	#addSelection(rowid: number, notify = true) {
		this.#selection.add( this.#dataview.getIdByIndex( rowid ) );

		const els = this.queryAll(`.row[data-row="${rowid}"]`)
		els.forEach(el => {
			el.addClass("selected");
		});

		// all that is selected, not this row only
		if( notify ) {
			this.fire("selectionChange", { selection: this.getSelection( ), empty: false } );
		}
	}

	/**
	 * The records selected that are still in the store, in the order they were selected; null: none.
	 */
	getSelection( ) {
		// a record may be gone: out of the document, the grid does not follow its store
		const recs: DataRecord[] = [];

		for (const id of this.#selection) {
			const rec = this.#dataview.getById( id );
			if (rec) {
				recs.push( rec );
			}
		}

		return recs.length ? recs : null;
	}

	/**
	 * The first record selected that is still in the store; null: none.
	 */
	getFirstSel( ) {
		for (const id of this.#selection) {
			const rec = this.#dataview.getById( id );
			if (rec) {
				return rec;
			}
		}

		return null;
	}

	/**
	 * Selects the record of id, with selectionChange: added to the selection with multisel, the
	 * only one selected without; ensureVisible: scrolls to it. Nothing when it is not in the view.
	 */
	selectItem( id: any, ensureVisible = true ) {
		const index = this.#dataview.indexOfId( id );
		if( index>=0 ) {
			// one row at a time without multisel, as a click: the one before leaves
			if( !this.props.multisel ) {
				this.#clearSelection( false );
			}

			this.#addSelection( index );
			if( ensureVisible ) {
				this.#scrollToIndex( index );
			}
		}
	}

	/**
	 * Changes the title of the column whose id is col_name, in its header too.
	 */
	setColTitle( col_name: any, title: string ) {
		// kept in the column, for the headers built later; then in the header shown,
		// the fixed one or the other (none before the grid is in the document)
		const col = this.#columns.findIndex( x => x.id==col_name );
		if( col>=0 ) {
			this.#columns[col].title = title;
			const el = this.query<SimpleText>( `.col-header .cell[data-col="${col}"] .title` );
			if( el ) {
				el.setText( title );
			}
		}
	}

	/**
	 * The columns as the grid holds them: their widths of the moment (dragged by the user,
	 * computed for the flex ones), their flex, their titles. Copies, to be kept (to save the
	 * widths, for instance): changing them does not change the grid.
	 */
	getColumns( ): GridColumn[] {
		return this.#columns.map( x => ( { ...x } ) );
	}
}
