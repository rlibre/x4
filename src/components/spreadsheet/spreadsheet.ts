/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file spreadsheet.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentContent, ComponentEvent, ComponentEvents, ComponentProps, EvChange, EvClick, EvContextMenu, EvDblClick, EvSelectionChange, componentFromDOM } from '../../core/component';
import { GridColumn } from '../gridview/gridview'

import { formatDate, formatMoney, formatNumber, IFormElement, isFunction, isNumber, isString, isDate, UnsafeHtml } from '../../core/core_tools';
import { CoreEvent, EventCallback, EventMap } from '../../core/core_events';
import { kbNav } from '../../core/core_tools';

import { Icon } from '../icon/icon';
import { Image, ImageProps } from '../image/image'
import { Box } from '../boxes/boxes';
import { CSizer } from '../sizers/sizer'
import { Viewport } from '../viewport/viewport';
import { SimpleText } from '../label/label';
import { Input } from '../input/input';
import { CoreElement } from '../../x4.js';

import icons from "../assets/icons"
import "./spreadsheet.module.scss"

/**
 * A cell: its row and its column index.
 */
interface CellRef {
	col: number;	// column index
	row: number;
}

export type SSCellClassifier = ( row: number, col: number ) => string;	    // the classes added to a cell; col is the column id
export type RowClassifier = (row: number ) => string;	    				// the classes added to a row

export type SSCellEditable = ( row: number, col: number ) => boolean;			// col is the column index
export type SSCellEditor = ( row: number, col: number, value: any ) => Component;	// col is the column index

/**
 * A column of the spreadsheet: a GridColumn, the classes of its cells, its edition.
 */
export interface SpreadsheetColumn extends Omit<GridColumn,"classifier"> {
	/** the classes added to each cell of this column */
	cellClassifier?: SSCellClassifier;

	/** allow the inline edition of the cells of this column; a function decides for each cell */
	editable?: boolean | SSCellEditable;

	/**
	 * custom cell editor (default is an input matching the column type)
	 * the component must implement the "form-element" interface
	 */
	editor?: SSCellEditor;
}

/**
 * fired before an edited value is written to the store
 * call preventDefault to refuse the value
 */

export interface EvCellChange extends ComponentEvent {
	row: number;
	col: number;		// column index
	colId: any;			// column id (the key in the store)
	value: any;			// new value, the handler can change it
	oldValue: any;		// the value in the store
}

/**
 * fired for each key pressed on the grid (not while a cell is edited, nor when the grid is
 * disabled), before the default handling
 * call preventDefault to handle the key yourself
 */

export interface EvCellKey extends ComponentEvent {
	key: string;				// "F2", "Enter", "a"...
	row: number;				// the cell selected; undefined: none or several
	col: number;				// column index
	uievent: KeyboardEvent;		// the keyboard event
}

/**
 * The cell being edited and its editor.
 */
interface CellEdit extends CellRef {
	editor: Component;	// in the cell while it is edited
	initial?: string;	// text of the default editor at start; undefined with a custom editor
	busy?: boolean;		// rows are being rebuilt, focus loss must be ignored
}

/**
 * One number for a cell, from its row and its column (an index or an id): the row on the 20 bits
 * above the 12 bits of the column. Up to 1 048 576 rows and 4 096 columns; read back by rowOf
 * and colOf.
 */
function mkid(row: number, col: number) {
	return ((row & 0xfffff) << 12) | (col & 0xfff);
}

/**
 * The row of an id made by mkid: the 20 bits above the column. Unsigned shift: from the row
 * 2^19 the id is negative (the bit 31 set), >> would give a negative row.
 */
function rowOf( id: number ) {
	return id >>> 12;
}

/**
 * The column of an id made by mkid: its 12 low bits.
 */
function colOf( id: number ) {
	return id & 0xfff;
}

/**
 * The events of a Store.
 */

export interface StoreEvents extends EventMap {
	changed: EvChange;
}

/**
 * The values of a spreadsheet, by row and column id, and its row count; fires "changed" at each
 * change, or once at the end of a lock.
 */
export class Store extends CoreElement<StoreEvents> {
	#maxrows: number;			// the row count
	#data: Map<number, any>;	// the values, by mkid( row, column id )
	#lock: number;				// lock count: no "changed" while above 0
	#change: boolean;			// changed during a lock: "changed" is fired at the unlock

	/**
	 * Builds an empty store.
	 */
	constructor() {
		super();

		this.#data = new Map();
		this.#lock = 0;
		this.#change = false;
		this.#maxrows = 0;
	}

	/**
	 * Sets the row count; a smaller one drops the values of the rows with an index above it.
	 */
	setMaxRowCount(rows: number) {
		// the same count: nothing changes
		if (this.#maxrows == rows) {
			return
		}

		// fewer rows: the values of the rows kept, 0 to rows-1
		if (rows < this.#maxrows) {
			const n = new Map<number, any>();
			this.#data.forEach((v, k) => {
				const row = rowOf( k );
				if (row < rows) {
					n.set(k, v);
				}
			});
			this.#data = n;
		}

		// then tells it
		this.#maxrows = rows;
		this.#changed()
	}

	/**
	 * The row count.
	 */
	getRowCount(): number {
		return this.#maxrows;
	}

	/**
	 * Sets the value of a cell, col: the column id; a row past the last one makes the row count
	 * grow up to it (rows from 0). Fires "changed".
	 */
	setData(row: number, col: number, data: any) {
		this.#data.set(mkid(row, col), data);
		if (row >= this.#maxrows) {
			this.#maxrows = row + 1;
		}

		this.#changed();
	}

	/**
	 * The value of a cell, col: the column id; undefined: none.
	 */
	getData(row: number, col: number) {
		return this.#data.get(mkid(row, col));
	}

	/**
	 * True when a cell has a value, even null; col: the column id. Without col, row is the
	 * mkid of the cell.
	 */
	hasData( row: number, col?: number ) {
		return this.#data.has( col===undefined ? row : mkid(row, col));
	}

	/**
	 * Holds "changed" until the matching unlock; locks nest.
	 */
	lock() {
		this.#lock++;
	}

	/**
	 * Ends a lock; the last one fires "changed" if something changed during the lock.
	 */
	unlock() {
		if (this.#lock) {
			this.#lock--;
			if (!this.#lock && this.#change) {
				this.#changed();
			}
		}
	}

	/**
	 * Removes a row: the rows after it move up by one.
	 */
	removeRow( row_num: number ) {
		// past the last row: nothing
		if( row_num>=this.#maxrows ) {
			return;
		}

		// the values of the other rows, those after it one row up
		const n = new Map<number, any>();
		this.#data.forEach( (v, k) => {
			const row = rowOf( k );
			if (row != row_num) {
				if( row>row_num ) {
					k = mkid( row-1, colOf( k ) );
				}
				
				n.set(k, v);
			}
		} );
		this.#data = n;

		// one row less, and tells it
		this.#maxrows--;
		this.#changed( );
	}

	/**
	 * Fires "changed"; while locked, keeps it for the unlock.
	 */
	#changed() {
		if (!this.#lock) {
			this.fire("changed", {value:null});
			this.#change = false;
		}
		else {
			this.#change = true;
		}
	}

	/**
	 * Removes all the values and the rows; fires "changed".
	 */
	clear( ) {
		this.#data = new Map();
		this.#maxrows = 0;
		this.#changed( );
	}
}

/**
 * From this row count, one pixel of the vertical scroll is one row.
 */

const SCROLL_LIMIT = 200;

/**
 * The events of a Spreadsheet.
 */
export interface SpreadsheetEvents extends ComponentEvents {
	click?: EvClick;
	dblClick?: EvDblClick;
	contextMenu?: EvContextMenu;
	selectionChange?: EvSelectionChange;
	cellChange?: EvCellChange;
	cellKey?: EvCellKey;
}

/**
 * The props of a Spreadsheet.
 */
export interface SpreadsheetProps extends ComponentProps {
	footer?: boolean;					// a footer under the columns: their footer_val
	store: Store;
	columns: SpreadsheetColumn[];
	rowClassifier?: RowClassifier;		// the classes added to a row

	/** where the selection goes when an edition is validated with Enter (default "down") */
	enterMove?: "down" | "right" | "none";

	cellChange?: EventCallback<EvCellChange>;
	cellKey?: EventCallback<EvCellKey>;
	click?: EventCallback<EvClick>;
	dblClick?: EventCallback<EvDblClick>;
	contextMenu?: EventCallback<EvContextMenu>;
	selectionChange?: EventCallback<EvSelectionChange>;
}

/**
 * A grid of cells read from a Store: columns sized by the mouse, fixed columns on the left, an
 * optional footer, a selection of cells and their edition in place. Only the rows in view are
 * built.
 *
 * Up to 4096 columns and 524288 rows (0 to 524287): the row and the column of a cell share one
 * 32-bit id (mkid).
 *
 * @cssvar
 * ```
 * --spreadsheet-background
 * --spreadsheet-border
 * --spreadsheet-header-cell-background
 * --spreadsheet-header-cell-color
 * --spreadsheet-header-cell-vline
 * --spreadsheet-header-cell-border
 * --spreadsheet-check-background
 * --spreadsheet-check-color
 * --spreadsheet-check-background-hover
 * --spreadsheet-check-color-hover
 * --spreadsheet-perc-background
 * --spreadsheet-perc-color
 * --spreadsheet-perc-background-hover
 * --spreadsheet-perc-color-hover
 * --spreadsheet-cell-color
 * --spreadsheet-cell-color-sel
 * --spreadsheet-cell-vline
 * --spreadsheet-row-background
 * --spreadsheet-row-odd-background
 * --spreadsheet-row-border
 * --spreadsheet-row-background-hover
 * --spreadsheet-row-background-hover-sel
 * --spreadsheet-row-background-sel
 * --spreadsheet-row-color-sel
 * --spreadsheet-fix-border
 * ```
 */

export class Spreadsheet<P extends SpreadsheetProps = SpreadsheetProps, E extends SpreadsheetEvents = SpreadsheetEvents> extends Component<P, E> {
	static classPrefix = "x4";

	#columns: SpreadsheetColumn[];	// copies of the columns of the props: sizing changes their width and flex
	#store: Store;					// the values; null: none
	#storeListener: { off( ): void };	// the listener on the "changed" of the store; null: none

	#lock: number;					// lock count: nothing is drawn while above 0
	#dirty: number;					// 1 once the inside is built: the last unlock draws the rows

	#row_height: number;			// in px, from --row-height

	#left: number;					// horizontal scroll of the viewport, in px
	#top: number;					// vertical scroll of the viewport: in px, in rows from SCROLL_LIMIT rows

	#body: Component;				// the rows built, in the viewport; sized to scroll all the rows
	#viewport: Component;			// scrolls the body

	#fheader: Box;					// titles of the fixed columns; null: none
	#hheader: Box;					// titles of the other columns
	#vheader: Box;					// the fixed columns of the rows built
	#ffooter: Box;					// footer of the fixed columns; null: none
	#footer: Box;					// footer of the other columns

	#vis_rows: Map<number, { h: Component, r: Component }>;	// the rows built, by row index: h in the fixed columns (null without), r in the others
	#start: number;					// first row built
	#end: number;					// the row after the last one built (can pass the row count)

	#selection: Set<number>;		// the cells selected, by mkid( row, column index )

	#has_fixed: boolean;			// a column is fixed
	#has_footer: boolean;			// the footer is shown

	#edit: CellEdit;				// cell being edited; null: none

	/**
	 * Builds the grid; its inside is built and drawn when it comes in the document.
	 */
	constructor(props: P) {
		super(props);

		// no row built, no scroll; a row height until the stylesheet gives it
		this.#lock = 0;
		this.#dirty = 0;

		this.#row_height = 32;

		this.#left = 0;
		this.#top = 0;

		this.#vis_rows = new Map();
		this.#selection = new Set();
		this.#has_fixed = false;
		this.#has_footer = props.footer;

		// each column copied: the sheet writes its widths and flex in its own, the caller's stay as
		// given (getColumns gives the sheet's)
		this.#columns = props.columns.map( x => ( { ...x } ) );

		// the callbacks of the props, on their events
		this.mapPropEvents(props, "click", "dblClick", "contextMenu", "selectionChange", "cellChange", "cellKey");

		// nothing drawn before it is in the document; focusable, for its keys
		this.lock(true);
		this.setAttribute("tabindex", 0);

		// in the document: its inside is built, then drawn
		this.addDOMEvent("created", () => {
			this.#init();
			this.#dirty = 1;
			this.lock(false);
		});

		// out of the document: nothing is drawn, as before its first insertion
		this.addDOMEvent("removed", () => {
			this.lock(true);
		});

		// a new size: the flex columns, the size of the body, the rows in view
		this.addDOMEvent("resized", () => {
			this.#updateFlexs();
			this.#computeFullSize();
			this.#update(true);
		});

		// the keys: navigation and edition
		this.addDOMEvent("keydown", (e) => {
			this.#on_key(e);
		})

		// the handlers of the grid itself are put once, here. #init builds what is
		// inside the grid, each time it comes in the document

		// the wheel: by rows when they are many, and over the fixed columns
		this.addDOMEvent("wheel", (ev: WheelEvent) => {
			// many rows: one pixel of the scroll bar is one row, wherever the pointer is
			if (ev.deltaY && this.#store && this.#store.getRowCount() >= SCROLL_LIMIT) {
				this.#viewport.dom.scrollBy(0, ev.deltaY < 0 ? -1 : 1);
				ev.stopPropagation();
				ev.preventDefault();
			}
			else if (this.#has_fixed && ev.deltaY) {
				// the fixed columns have no scroll bar: over them, the viewport scrolls by a row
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

		// the cell of the data under the mouse; undefined out of them
		const targetCell = (e: MouseEvent) => {
			// the cell that holds the target
			let el = e.target as Element;

			while (el && !el.classList.contains("cell")) {
				el = el.parentElement;
			}

			if (!el) {
				return undefined;
			}

			// a cell of the header or of the footer (a title, the sizer of a column): no row
			const cel = componentFromDOM(el);
			const row = cel.getInternalData("row");
			if (row === undefined) {
				return undefined;
			}

			return {
				ref: cel.getIntData("ref"),
				row,
				col: cel.getInternalData("col"),
			}
		}

		// a mouse down out of the editor while a cell is edited
		this.addDOMEvent("mousedown", (e) => {
			if( !this.#edit || this.#inEditor(e) ) {
				return;
			}

			// click on another cell while editing:
			// validate now, rows may be rebuilt before the click event (and the click lost)
			const ref = targetCell(e);
			if( ref ) {
				this.#endEdit( true, true );

				if (!this.#selection.has(ref.ref)) {
					this.clearSelection( false );
					this.#addSelection(ref.ref,true);
				}

				e.preventDefault( );
			}
		});

		// a click selects its cell
		this.addDOMEvent("click", (e) => {
			if( this.#inEditor(e) ) {
				return;
			}

			const ref = targetCell(e);
			if (ref) {
				//TODO: multiselection
				if (!this.#selection.has(ref.ref)) {
					this.clearSelection( false );
					this.#addSelection(ref.ref,true);
				}
			}
		});

		// a double click selects its cell and tells it, then toggles or edits it
		this.addDOMEvent("dblclick", (e) => {
			if( this.#inEditor(e) ) {
				return;
			}

			const ref = targetCell(e);
			if (ref) {
				//TODO: multiselection
				if (!this.#selection.has(ref.ref)) {
					this.clearSelection(false);
					this.#addSelection(ref.ref,true);
				}

				// tells it: preventDefault keeps the cell as it is
				const dev: EvDblClick = { context: { row: ref.row, col: ref.col } };
				this.fire( "dblClick", dev );

				// checkboxes are toggled, other cells are edited
				if( !dev.defaultPrevented && !this.#toggleCell( ref.row, ref.col ) ) {
					this.editCell( ref.row, ref.col );
				}
			}
		});

		// the context menu selects its cell and tells it; out of the cells, context null
		this.addDOMEvent("contextmenu", (e) => {
			// keep the native menu of the editor (copy/paste)
			if( this.#inEditor(e) ) {
				return;
			}

			const ref = targetCell(e);
			if (ref) {
				//TODO: multiselection
				if (!this.#selection.has(ref.ref)) {
					this.clearSelection( false );
					this.#addSelection(ref.ref, true );
				}

				this.fire( "contextMenu", { uievent: e, context: { row: ref.row, col: ref.col } } );
			}
			else {
				this.fire( "contextMenu", { uievent: e, context: null } );
			}

			// no native menu on the grid
			e.preventDefault();
			e.stopPropagation();
		});

		// the store of the props
		if (props.store) {
			this.setStore(props.store);
		}

	}

	/**
	 * The keys of the grid: cellKey first, then the moves of the selection, F2 or Enter edit,
	 * Delete empties, space toggles a checkbox, a typed char starts the edition with it.
	 */
	#on_key(ev: KeyboardEvent) {
		// a disabled grid ignores the keys
		if (this.isDisabled()) {
			return;
		}

		// keys of the cell editor are handled by the editor
		if( this.#edit ) {
			return;
		}

		// the application first
		const cur = this.#curCell( );
		const kev: EvCellKey = { key: ev.key, row: cur?.row, col: cur?.col, uievent: ev };
		this.fire( "cellKey", kev );

		if( kev.defaultPrevented ) {
			ev.preventDefault();
			ev.stopPropagation();
			return;
		}

		// then the default handling
		switch (ev.key) {
			case "ArrowDown": {
				this.navigate(kbNav.next);
				break;
			}

			case "ArrowUp": {
				this.navigate(kbNav.prev);
				break;
			}

			case "ArrowLeft": {
				this.navigate(kbNav.left);
				break;
			}

			case "ArrowRight": {
				this.navigate(kbNav.right);
				break;
			}

			case "Home": {
				this.navigate(kbNav.first);
				break;
			}

			case "End": {
				this.navigate(kbNav.last);
				break;
			}

			case "PageDown": {
				this.navigate(kbNav.pgdn);
				break;
			}

			case "PageUp": {
				this.navigate(kbNav.pgup);
				break;
			}

			case "F2":
			case "Enter": {
				// a key that edits nothing is left to the browser
				const sel = this.#curCell( );
				if( !sel || !this.editCell( sel.row, sel.col ) ) {
					return;
				}

				break;
			}

			case "Delete": {
				// empties an editable cell
				const sel = this.#curCell( );
				if( !sel || !this.#isEditable( sel.row, sel.col ) ) {
					return;
				}

				this.#setCellValue( sel.row, sel.col, null );
				break;
			}

			default: {
				const sel = this.#curCell( );
				if( !sel ) {
					return;
				}

				// space toggles a checkbox
				if( ev.key==" " && this.#toggleCell( sel.row, sel.col ) ) {
					break;
				}

				// a typed char starts the edition: the editor takes the focus, so the char goes into it
				const altgr = ev.getModifierState( "AltGraph" );
				if( ev.key.length==1 && ( altgr || ( !ev.ctrlKey && !ev.altKey && !ev.metaKey ) ) ) {
					this.editCell( sel.row, sel.col, true );
				}

				return;
			}
		}

		// a key handled goes no further
		ev.preventDefault();
		ev.stopPropagation();
	}

	/**
	 * Moves the selection: a row, a page, the first or the last row (column 0), a column. Nothing
	 * selected: up, page up and last go to the last row, the other moves to the first cell. No
	 * row (or no store): nothing moves.
	 * @returns true if the selection moved
	 */
	navigate(sens: kbNav) {
		// no store, or no row: nothing to select
		const rowCount = this.#store ? this.#store.getRowCount( ) : 0;
		if( rowCount==0 ) {
			return false;
		}

		// nothing selected: down, page down, left, right and home start at the first cell; up,
		// page up and end at the last row
		if (!this.#selection.size) {
			const fromLast = sens == kbNav.prev || sens == kbNav.pgup || sens == kbNav.last;
			if (fromLast) {
				sens = kbNav.last;
			}
			else {
				sens = kbNav.first;
			}
		}

		// the top or the bottom row of the selection, and the column of the cell that gives it
		const getLineSel = ( top: boolean ) => {
			let line: number;
			let col: number;

			this.#selection.forEach( x => {
				const row = rowOf( x );
				const further = top ? row<line : row>line;
				if( line===undefined || further ) {
					line = row;
					col = colOf( x );
				}
			} );

			return [line, col];
		}

		// the first or the last row, column 0
		if (sens == kbNav.first || sens == kbNav.last) {
			let nline = sens == kbNav.first ? 0 : this.#store.getRowCount() - 1;
			this.clearSelection(false);
			this.#addSelection(mkid(nline,0), true);
			this.#scrollToIndex(nline);
			return true;
		}
		// the row above or below, in the same column
		else if (sens == kbNav.prev || sens == kbNav.next) {

			const [fline,col] = getLineSel( sens == kbNav.prev );

			let nline = sens == kbNav.next ? fline + 1 : fline - 1;
			if (nline >= 0 && nline < this.#store.getRowCount()) {
				this.clearSelection(false);
				this.#addSelection( mkid(nline,col), true);
				this.#scrollToIndex( nline );
				return true;
			}
		}
		// a page up or down, as many rows as are built, kept in the rows; the view scrolls as much
		else if (sens == kbNav.pgdn || sens == kbNav.pgup) {
			const pgh = this.#vis_rows.size;
			const [fline,col] = getLineSel( sens == kbNav.pgup );

			let sby = sens == kbNav.pgdn ? pgh : -pgh;
			let nline = fline + sby;

			if (nline < 0) {
				nline = 0;
			}
			else if (nline >= this.#store.getRowCount()) {
				nline = this.#store.getRowCount() - 1;
			}

			if (nline != fline) {
				this.clearSelection( false );
				this.#addSelection(mkid(nline,col), true);

				// the scroll in px; from SCROLL_LIMIT rows, one px is one row
				if (this.#store.getRowCount() < SCROLL_LIMIT) {
					sby *= this.#row_height;
				}

				this.#viewport.dom.scrollBy(0, sby);
				return true;
			}
		}
		// the column on the left or on the right, in the same row
		else if( sens==kbNav.left || sens==kbNav.right ) {
			const [fline,col] = getLineSel( sens == kbNav.left );

			let ncol = sens == kbNav.right ? col+1 : col-1;
			if (ncol >= 0 && ncol < this.#columns.length ) {
				this.clearSelection(false);
				this.#addSelection( mkid(fline,ncol), true);

				// fixed columns are always visible
				if( !this.#getCol(ncol).fixed ) {
					const cell = this.query( `.cell[data-ref="${mkid(fline,ncol)}"]` );
					cell?.scrollIntoView( { block: "nearest", inline: "nearest" } );
				}

				return true;
			}
		}

		return false;
	}

	/**
	 * Brings a row into view; block: as for scrollIntoView.
	 */
	#scrollToIndex(index: number, block = 'nearest') {
		// the first column out of the fixed part: its cells are in the body, which the viewport
		// scrolls (the fixed part is beside it)
		let col = 0;
		const count = this.#getColCount( );
		while( col < count && this.#getCol( col ).fixed ) {
			col++;
		}

		// a row already built: its cell in the body brought into view
		const ref = mkid( index, col );
		const cell = this.#body.query( `.cell[data-ref="${ref}"]` );
		if( cell ) {
			cell.scrollIntoView( { block: block as any } );
		}

		// else the viewport scrolls to it, which builds it
		else {
			let top = index;
			if (this.#store.getRowCount() < SCROLL_LIMIT) {
				top *= this.#row_height;
			}

			this.#viewport.dom.scrollTo(0, top);
		}
	}

	/**
	 * Shows the values of a store; null: none. The grid is drawn again at each change of the store.
	 */
	setStore(store: Store) {
		// a change of the store: the selection kept, the grid drawn again
		const on_change = (ev: EvChange) => {
			// the inside of the grid is not built yet
			if (!this.#viewport) {
				return;
			}

			// the selection keeps the cells still in the grid, empty or not: a row of the store,
			// a column; the cells of the rows removed leave it, told by selectionChange
			if (ev.type == 'changed' && this.#selection.size ) {
				const rows = this.#store.getRowCount( );
				const nsel = new Set<number>();
				this.#selection.forEach(x => {
					const row = rowOf( x );
					const cdata = this.#getCol( colOf( x ) );
					const inGrid = cdata && row < rows;
					if( inGrid ) {
						nsel.add( x );
					}
				});

				const lost = nsel.size != this.#selection.size;
				this.#selection = nsel;

				if( lost ) {
					const selection = this.getSelection( );
					this.fire( "selectionChange", { selection, empty: selection.length == 0 } );
				}
			}

			// the flex columns, the size of the body, the rows in view
			this.#updateFlexs();
			this.#computeFullSize();
			this.#update(true);
		}

		// off the previous store: the listener it was given; then on the new one
		if( this.#storeListener ) {
			this.#storeListener.off( );
			this.#storeListener = null;
		}

		if (store) {
			this.#store = store;
			this.#storeListener = store.on( 'changed', on_change );
		}
		else {
			this.#store = null;
		}
	}

	/**
	 * Stops drawing until the matching unlock; locks nest. The last unlock draws the rows, once the
	 * inside of the grid is built.
	 */
	lock(lock: boolean) {
		// one lock more
		if (lock) {
			this.#lock++;
		}

		// an unlock too many leaves it at 0: the grid goes on drawing
		else if (this.#lock > 0) {
			if (--this.#lock == 0 && this.#dirty) {
				this.#update(true);
			}
		}
	}

	/**
	 * The column count.
	 */
	#getColCount() {
		return this.#columns.length;
	}

	/**
	 * A column by its index; undefined past the last one.
	 */
	#getCol(index: number) {
		return this.#columns[index];
	}

	/**
	 * Builds the titles of the fixed columns, or of the others, each with its sizer; null: fixed
	 * and no column is fixed.
	 */
	#buildColHeader(fixed: boolean) {
		// a title per column of that part
		const els: Component[] = [];

		const count = this.#getColCount();

		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if ((!!cdata.fixed) != fixed) {
				continue;
			}

			// its sizer
			const sizer = new CSizer("right");

			sizer.on("stop", () => {
				// the flex columns took what was left: the body gets the width of its columns
				this.#updateFlexs();
				this.#computeFullSize();
			})

			// a drag sizes the column and its cells; it is no more flex
			sizer.on("resize", (ev) => {
				const size = Math.max( ev.size, 16 );		// 16px at least: the min-width of a .cell
				cdata.width = size;
				cdata.flex = 0;

				const cols = this.queryAll(`[data-col="${col}"]`)
				cols.forEach(c => {
					c.setStyleValue("width", size + "px");
				});

				// the body, or the fixed part, as wide as the titles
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
				// both: the grid has a double click of its own
				ev.stopPropagation();
				ev.preventDefault();

				// a fixed column is not in the place that is shared
				if (fixed || cdata.flex) {
					return;
				}

				cdata.flex = 1;

				this.#updateFlexs();
				this.#computeFullSize();
			});

			// the cell: its title, a sorter, the sizer
			const cell = new Component({
				cls: `cell`,
				attrs: { "data-col": col },
				style: { width: cdata.width ? cdata.width + "px" : undefined },
				content: [
					new SimpleText({ text: cdata.title, align: cdata.header_align ?? "left" }),
					new Component({ cls: "sorter" }),
					sizer
				]
			});

			els.push(cell);
		}

		// no fixed column: no fixed titles
		if (fixed && els.length == 0) {
			return null;
		}

		const header = new Box({ cls: "col-header", content: els });
		header.setClass("fixed", fixed);

		return header;
	}

	/**
	 * Builds the footer of the fixed columns, or of the others: the footer_val of each one; null:
	 * fixed and no column is fixed.
	 */
	#buildColFooter(fixed: boolean) {
		// a cell per column of that part
		const els: Component[] = [];

		const count = this.#getColCount();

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

			els.push(cell);
		}

		// no fixed column: no fixed footer
		if (fixed && els.length == 0) {
			return null;
		}

		const header = new Box({ cls: "col-footer", content: els });
		header.setClass("fixed", fixed);

		return header;
	}

	/**
	 * The content of a cell, from its value: by the formatter or the type of its column; null: no
	 * value. extra_cls receives the classes of cellClassifier, for the cell.
	 */
	#renderCell(row: number, column: SpreadsheetColumn, extra_cls: string[]): ComponentContent {
		// the value in the store, by the column id
		const col = column.id;
		const type = column.type;

		// the classes of the classifier, for an empty cell too
		if( column.cellClassifier ) {
			extra_cls.push( column.cellClassifier( row, col ) );
		}

		let data = this.#store.getData( row, col );
		if (data === undefined || data === null) {
			return null;
		}

		// html as it is, then the formatter of the column, then its type
		if( data instanceof UnsafeHtml ) {
			return data;
		}

		if (column.formatter) {
			return column.formatter(data);
		}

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

			default: {
				data = data + "";
				break;
			}
		}

		// a text in a span
		return new Component({ tag: "span", content: data });
	}

	/**
	 * Builds the cells of a row out of the fixed columns, at top (px) in the body.
	 */
	#buildRow(rowid: number, top: number) {
		// a cell per column not fixed
		const els: Component[] = [];
		const count = this.#getColCount();

		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if (cdata.fixed) {
				continue;
			}

			// its content, and the classes of the classifier
			const extra: string[] = []
			const content = this.#renderCell(rowid, cdata, extra);

			// the cell, its alignment, its classes
			const el = new Component({
				cls: "cell",
				attrs: { "data-col": col },
				style: { width: cdata?.width ? cdata.width + "px" : undefined },
				content
			});

			switch (cdata.align) {
				case "center": {
					el.addClass( "align-center" );
					break;
				}
				case "right": {
					el.addClass( "align-right" );
					break;
				}
			}

			if (extra.length) {
				el.addClass(extra.join(' '));
			}

			if (cdata.type) {
				el.addClass(cdata.type);
			}

			// the class of the column, on each of its cells
			if (cdata.cls) {
				el.addClass(cdata.cls);
			}

			// its mark when selected; its row and column for the mouse, its id to find it
			const ref = mkid(rowid, col);
			if (this.#selection.has(ref)) {
				el.addClass("selected");
			}

			el.setInternalData("col", col);
			el.setInternalData("row", rowid)
			el.setData("ref", ref + "");

			els.push(el);
		}

		// the row, with the classes of rowClassifier
		return new Box({ cls: this.#rowClasses( rowid ), style: { top: top.toFixed(2) + "px" }, content: els });
	}

	/**
	 * The classes of a row: "row", and those rowClassifier gives it.
	 */
	#rowClasses( rowid: number ) {
		let classes = "row";
		if( this.props.rowClassifier ) {
			const xtra = this.props.rowClassifier( rowid );
			if( xtra ) {
				classes += " " + xtra.trim( );
			}
		}

		return classes;
	}

	/**
	 * Builds the cells of a row in the fixed columns, at top (px) in the fixed part.
	 */
	#buildRowHeader(rowid: number, top: number) {
		// a cell per fixed column
		const cols: Component[] = [];
		const count = this.#getColCount();

		for (let col = 0; col < count; col++) {
			const cdata = this.#getCol(col);
			if (!cdata?.fixed) {
				continue;
			}

			// its content, and the classes of the classifier
			const extra: string[] = [];
			const content = this.#renderCell(rowid, cdata, extra);

			// aligned by justify-content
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

			// the cell and its class
			const el = new Component({
				cls: "cell",
				attrs: { "data-col": col },		// the sizer of the column finds its cells by it
				style: { width: cdata?.width ? cdata.width + "px" : undefined, justifyContent: align },
				content
			});

			if (extra.length) {
				el.addClass(extra.join(' '));
			}

			if (cdata.type) {
				el.addClass(cdata.type);
			}

			// the class of the column, on each of its cells
			if (cdata.cls) {
				el.addClass(cdata.cls);
			}

			// its row and column for the mouse, its id to find it; its mark when selected
			el.setInternalData("col", col);
			el.setInternalData("row", rowid);
			el.setData("ref", mkid(rowid, col) + "");

			if (this.#selection.has(mkid(rowid, col))) {
				el.addClass("selected");
			}

			cols.push(el);
		}

		// the row, with the classes of rowClassifier
		return new Box({ cls: this.#rowClasses( rowid ), style: { top: top + "px" }, content: cols });
	}

	/**
	 * Shares between the flex columns not fixed the width of the viewport the others leave, 32px
	 * at least each, and sizes their cells.
	 */
	#updateFlexs() {
		// the width of the columns not flex, the sum of the flexes
		let maxw = 0;
		let flexc = 0;

		const ccount = this.#getColCount();

		for (let x = 0; x < ccount; x++) {
			const cdata = this.#getCol(x);

			// the fixed columns are not in the viewport: their width is not taken from its own
			if (cdata.fixed) {
				continue;
			}

			if (cdata.flex) {
				flexc += cdata.flex;
			}
			else {
				maxw += cdata.width;
			}
		}

		// the place left, shared by flex
		if (flexc) {
			const width = this.#viewport.dom.clientWidth;
			const delta = width - maxw;
			const fw = delta / flexc;

			for (let col = 0; col < ccount; col++) {
				const cdata = this.#getCol(col);
				if (!cdata.fixed && cdata.flex) {
					cdata.width = Math.max(cdata.flex * fw, 32);

					const cols = this.queryAll(`[data-col="${col}"]`)
					cols.forEach(c => {
						c.setStyleValue("width", cdata.width + "px");
					});
				}
			}
		}
	}

	/**
	 * Sizes the body to all the rows and the columns not fixed, the fixed part to its columns;
	 * notes when a column is fixed.
	 */
	#computeFullSize() {
		// the width of the fixed columns and of the others
		let maxw = 0;
		let maxfw = 0;

		const ccount = this.#getColCount();

		for (let x = 0; x < ccount; x++) {
			const cdata = this.#getCol(x);
			let w = 0;

			if (cdata.fixed) {
				this.#has_fixed = true;
			}

			if (cdata.width) {
				w += cdata.width;
			}

			if (cdata.fixed) {
				maxfw += w;
			}
			else {
				maxw += w;
			}
		}

		// the height of all the rows; from SCROLL_LIMIT rows, one px per row and the height of
		// a page, so that the scroll ends on the last page
		const maxr = this.#store ? this.#store.getRowCount() : 0;
		let maxh = maxr;

		if (maxr < SCROLL_LIMIT) {
			maxh *= this.#row_height;
		}
		else {
			const height = this.#body.dom.parentElement.clientHeight;
			const npage = height / this.#row_height;
			maxh = maxr - Math.floor(npage) + npage * this.#row_height;
		}

		// the body and the fixed part
		this.setStyleVariable("--fixed-width", maxfw + "px");
		this.#body.setStyleValue("height", maxh + "px");
		this.#body.setStyleValue("width", maxw + "px");
		this.#vheader.setStyleValue("height", maxh + "px");
	}

	/**
	 * Builds the inside of the grid: the viewport and its body, the titles, the footers, the fixed
	 * part; reads the row height from the stylesheet.
	 */
	#init() {
		// the body of the rows, in a viewport that scrolls it
		this.#body = new Component({ cls: "body" });

		this.#viewport = new Viewport({ content: this.#body });

		// no footer: no place for it
		if (!this.#has_footer) {
			this.setStyleVariable("--footer-height", "0");
		}

		// a scroll moves the titles and the fixed part with the body, and builds the rows in view
		this.#viewport.addDOMEvent("scroll", (ev) => {
			this.#left = this.#viewport.dom.scrollLeft;
			this.setStyleVariable("--left", -this.#left + "px");

			this.#top = this.#viewport.dom.scrollTop;
			this.setStyleVariable("--top", -this.#top + "px");

			this.#update()
		});

		// the width of the flex columns, before their titles are built
		this.#updateFlexs();

		// the titles, the fixed part, the footers
		this.#fheader = this.#buildColHeader(true);
		this.#hheader = this.#buildColHeader(false);
		this.#vheader = new Box({ cls: "row-header" })

		if (this.#has_footer) {
			this.#ffooter = this.#buildColFooter(true);
			this.#footer = this.#buildColFooter(false);
		}

		// all in the grid; the parts missing are null
		this.setContent([this.#viewport, this.#fheader, this.#hheader, this.#ffooter, this.#footer, this.#vheader]);

		// the height of a row, from the stylesheet
		{
			const rh = this.getStyleVariable("--row-height");
			this.#row_height = parseInt(rh);
		}

		// the size of the body
		this.#computeFullSize();
	}

	/**
	 * Builds the rows in view, reusing those already built, in the body and the fixed part;
	 * force: all rebuilt. Nothing while locked.
	 */
	#update(force = false) {
		// locked: nothing drawn
		if (!this.#lock) {
			const rc = this.getBoundingRect();

			// the rows in view: from the scroll, as many as the height of the grid holds
			const rowc = this.#store ? this.#store.getRowCount() : 0;
			const mul = rowc < SCROLL_LIMIT ? this.#row_height : 1;

			const start = Math.floor(this.#top / mul);
			const end = start + Math.ceil(rc.height / this.#row_height);
			const hasFixed = this.#has_fixed;

			// only when the rows in view change, or forced
			if (this.#start != start || this.#end != end || force) {

				// rows are rebuilt: the cell editor must survive
				const edit = this.#edit;
				const edit_focus = edit ? edit.editor.dom.contains( document.activeElement ) : false;
				if( edit ) {
					edit.busy = true;
				}

				// forced: no row is reused
				const rows: Component[] = [];
				const headers: Component[] = [];

				if (force) {
					this.#vis_rows.clear();
				}

				let newvis: Map<number, { h: Component, r: Component }> = new Map();

				// each row in view: reused and moved, or built; with fixed columns, in two parts
				let y = start * mul;

				for (let row = start; row < end && row < rowc; row++, y += this.#row_height) {

					let el = this.#vis_rows.get(row);

					if (hasFixed) {
						if (!el) {
							el = {
								h: this.#buildRowHeader(row, y),
								r: this.#buildRow(row, y),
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
							el = { h: null, r: this.#buildRow(row, y), };
						}
						else {
							el.r.setStyleValue("top", y + "px");
						}
					}

					rows.push(el.r);
					newvis.set(row, el);
				}

				// the fixed part ends with a filler under its last row
				if (hasFixed) {
					headers.push(new Component({ cls: "cell-out", style: { top: y + "px" } }));
				}

				// the rows built now
				this.#vis_rows = newvis;
				this.#start = start;
				this.#end = end;

				// in the body; the fixed part shown only with fixed columns
				this.#body.setContent(rows);

				if (hasFixed) {
					this.#vheader.removeClass("@hidden");
					this.#vheader.setContent(headers);
				}
				else {
					this.#vheader.addClass("@hidden");
				}

				// the editor back in its cell, unless its edition ended meanwhile
				if( edit && this.#edit===edit ) {
					this.#restoreEditor( edit, edit_focus );
				}
			}
		}
	}

	/**
	 * Unselects all the cells; notify: fires selectionChange, its selection empty.
	 */
	clearSelection(notify = true) {
		// the cells built lose their mark
		for (const ref of this.#selection.keys()) {
			const els = this.queryAll(`.cell[data-ref="${ref}"]`)
			els.forEach(el => {
				el.removeClass("selected");
			})
		}

		// then the selection, and tells it
		this.#selection.clear();

		if (notify) {
			this.fire("selectionChange", { selection: [], empty: true });
		}
	}

	/**
	 * Adds a cell to the selection, by its mkid( row, column index ), and marks it; notify: fires
	 * selectionChange.
	 */
	#addSelection(ref: number, notify = true) {
		// in the selection, marked on its cells built
		this.#selection.add(ref)

		const els = this.queryAll(`.cell[data-ref="${ref}"]`)
		els.forEach(el => {
			el.addClass("selected");
		});

		// then tells it
		if (notify) {
			const selection = this.getSelection();
			this.fire("selectionChange", { selection, empty: selection.length == 0 });
		}
	}

	/**
	 * The cells selected: their row and column index.
	 */
	getSelection(): CellRef[] {
		const selection: CellRef[] = [];

		this.#selection.forEach(x => {
			selection.push({
				row: rowOf( x ),
				col: colOf( x ),
			})
		});

		return selection;
	}

	/**
	 * The columns as the sheet holds them: their widths of the moment (dragged by the user,
	 * computed for the flex ones), their flex. Copies, to be kept (to save the widths, for
	 * instance): changing them does not change the sheet.
	 */
	getColumns( ): SpreadsheetColumn[] {
		return this.#columns.map( x => ( { ...x } ) );
	}

	/**
	 * Selects a cell, col: the column index; append: added to the selection, else alone. Fires
	 * selectionChange.
	 */
	selectItem(row: number, col: number, append = false) {
		if (!append) {
			this.clearSelection(false);
		}

		this.#addSelection(mkid(row, col), true);
	}

	// ### EDITION ###############################################################################

	/**
	 * The cell selected when it is alone; null: none or several.
	 */
	#curCell( ): CellRef {
		if( this.#selection.size!=1 ) {
			return null;
		}

		const ref = this.#selection.values().next().value as number;
		return { row: rowOf( ref ), col: colOf( ref ) };
	}

	/**
	 * True when an event comes from the editor of the cell being edited.
	 */
	#inEditor( e: Event ) {
		return !!this.#edit && this.#edit.editor.dom.contains( e.target as Node );
	}

	/**
	 * True when a cell can be edited: its column editable (for that cell), a row of the store, the
	 * grid enabled, and a content the default editor can take; col: the column index.
	 */
	#isEditable( row: number, col: number ) {
		// the column, the store, the grid
		const cdata = this.#getCol( col );
		if( !cdata?.editable || !this.#store || this.isDisabled() ) {
			return false;
		}

		// a row of the store
		if( !(row>=0) || row>=this.#store.getRowCount() ) {
			return false;
		}

		// the function of the column decides for each cell
		if( isFunction(cdata.editable) && !cdata.editable( row, col ) ) {
			return false;
		}

		// html content, images and icons cannot be edited by the default editor
		if( !cdata.editor ) {
			if( cdata.type=="image" || cdata.type=="icon" ) {
				return false;
			}

			if( this.#store.getData( row, cdata.id ) instanceof UnsafeHtml ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Writes a value in a cell, once cellChange agreed; col: the column index.
	 * @returns true if the value was written; false: the same value, refused, or out of the store
	 */
	#setCellValue( row: number, col: number, value: any ) {
		// out of the columns or of the store: nothing
		const cdata = this.#getCol( col );
		if( !cdata || !this.#store || row>=this.#store.getRowCount() ) {
			return false;
		}

		// two empty values, or two dates at the same time, are the same
		const empty = ( v: any ) => v===undefined || v===null || v==="";
		const same = ( a: any, b: any ) => {
			if( a instanceof Date && b instanceof Date ) {
				return a.getTime()==b.getTime();
			}

			return a===b || ( empty(a) && empty(b) );
		}

		// the same value: nothing written, no event
		const oldValue = this.#store.getData( row, cdata.id );
		if( same( value, oldValue ) ) {
			return false;
		}

		// the application can refuse the value, or change it
		const ev: EvCellChange = { row, col, colId: cdata.id, value, oldValue };
		this.fire( "cellChange", ev );

		if( ev.defaultPrevented ) {
			return false;
		}

		// the value of the event is written
		this.#store.setData( row, cdata.id, ev.value );
		return true;
	}

	/**
	 * Toggles an editable checkbox cell that has no custom editor; col: the column index.
	 * @returns false if the cell is not such a checkbox
	 */
	#toggleCell( row: number, col: number ) {
		const cdata = this.#getCol( col );
		if( cdata?.type!="checkbox" || cdata.editor || !this.#isEditable( row, col ) ) {
			return false;
		}

		this.#setCellValue( row, col, !this.#store.getData( row, cdata.id ) );
		return true;
	}

	/**
	 * The default editor: an input matching the column type, holding the value; clear: empty.
	 */
	#createEditor( cdata: SpreadsheetColumn, value: any, clear: boolean ): Component {
		switch( cdata.type ) {
			case "number":
			case "money":
			case "percent": {
				// any decimal accepted
				const ed = new Input( { type: "number", value: !clear && isNumber(value) ? value : undefined } );
				ed.setAttribute( "step", "any" );
				return ed;
			}

			case "date": {
				// a text is read as a date; not a date: an empty editor
				const date = isString( value ) ? new Date( value ) : value;
				return new Input( { type: "date", value: !clear && isDate( date ) ? date : undefined } );
			}

			default: {
				return new Input( { type: "text", value: clear || value===undefined || value===null ? "" : value+"" } );
			}
		}
	}

	/**
	 * The value in the editor, as the type of the column; an empty number or date: null.
	 * @returns undefined if there is nothing to write (invalid, or untouched default editor)
	 */
	#readEditor( edit: CellEdit ): any {
		const cdata = this.#getCol( edit.col );
		if( !cdata ) {
			return undefined;
		}

		// a custom editor gives its raw value, when it is valid
		if( cdata.editor ) {
			const fe = edit.editor.queryInterface<IFormElement>( "form-element" );
			return fe && fe.isValid() ? fe.getRawValue( ) : undefined;
		}

		// a number or a date the input cannot read: nothing
		const input = edit.editor as Input;
		if( (input.dom as HTMLInputElement).validity?.badInput ) {
			return undefined;
		}

		// the text, read as the type of the column
		const text = input.getValue( );
		if( text===edit.initial ) {
			return undefined;	// untouched
		}

		switch( cdata.type ) {
			case "number":
			case "money":
			case "percent": {
				const v = parseFloat( text );
				return isNaN(v) ? null : v;
			}

			case "date": {
				const [y,m,d] = text.split( "-" ).map( x => parseInt(x) );
				return y ? new Date( y, m-1, d ) : null;
			}

			default: {
				// a cell that held a number keeps a number, when the text is one
				const old = this.#store.getData( edit.row, cdata.id );
				if( isNumber(old) && text!=="" && isFinite( Number(text) ) ) {
					return Number( text );
				}

				return text;
			}
		}
	}

	/**
	 * Focuses the editor, or the first field in it, without scrolling.
	 */
	#focusEditor( editor: Component ) {
		const dom = editor.dom as HTMLElement;
		const el = dom.matches( "input,select,textarea" ) ? dom : dom.querySelector<HTMLElement>( "input,select,textarea,[tabindex]" );
		( el ?? dom ).focus( { preventScroll: true } );
	}

	/**
	 * Puts the editor back in its cell after the rows were rebuilt; focus: it gets the focus back.
	 */
	#restoreEditor( edit: CellEdit, focus: boolean ) {
		// its cell is not built any more: the edition ends, its value written
		const cell = this.query( `.cell[data-ref="${mkid(edit.row,edit.col)}"]` );
		if( !cell ) {
			edit.busy = false;
			this.#endEdit( true, focus );
			return;
		}

		// in the new cell
		if( edit.editor.dom.parentElement!=cell.dom ) {
			cell.addClass( "editing" );
			cell.appendContent( edit.editor );
		}

		// the focus it had; its focus losses count again
		if( focus ) {
			this.#focusEditor( edit.editor );
		}

		edit.busy = false;
	}

	/**
	 * The keys of the editor: Enter and Tab write the value and move the selection, Escape
	 * cancels; the other keys are the editor's.
	 */
	#on_edit_key( ev: KeyboardEvent ) {
		// the grid must not handle the editor keys (navigation)
		ev.stopPropagation( );

		// a composition in progress (IME) keeps its keys
		if( ev.isComposing ) {
			return;
		}

		switch( ev.key ) {
			// written, then the selection moves as enterMove says; shift: backwards
			case "Enter": {
				this.#endEdit( true, true );

				const move = this.props.enterMove ?? "down";
				if( move=="down" ) {
					this.navigate( ev.shiftKey ? kbNav.prev : kbNav.next );
				}
				else if( move=="right" ) {
					this.navigate( ev.shiftKey ? kbNav.left : kbNav.right );
				}

				break;
			}

			// written, then the selection moves right; shift: left
			case "Tab": {
				this.#endEdit( true, true );
				this.navigate( ev.shiftKey ? kbNav.left : kbNav.right );
				break;
			}

			// nothing written
			case "Escape": {
				this.#endEdit( false, true );
				break;
			}

			default: {
				return;
			}
		}

		// a key handled: no default, and the grid's handler is not called after it
		ev.preventDefault( );
	}

	/**
	 * Ends the edition: removes the editor and, when commit, writes its value.
	 * @param refocus - give the focus back to the grid (default: only if the editor has it)
	 */
	#endEdit( commit: boolean, refocus?: boolean ) {
		const edit = this.#edit;
		if( !edit ) {
			return;
		}

		// ended first: removing the editor fires a focusout, which must not end it again
		this.#edit = null;

		// the value, read while the editor is there
		const value = commit ? this.#readEditor( edit ) : undefined;
		const dom = edit.editor.dom;

		if( refocus===undefined ) {
			refocus = dom.contains( document.activeElement );
		}

		// the editor out of its cell, the focus back to the grid
		const cell = componentFromDOM( dom.parentElement );
		cell?.removeClass( "editing" );
		dom.remove( );

		if( refocus ) {
			(this.dom as HTMLElement).focus( { preventScroll: true } );
		}

		// then the value written: the change of the store draws the rows again
		if( value!==undefined ) {
			this.#setCellValue( edit.row, edit.col, value );
		}
	}

	/**
	 * start the edition of a cell (the cell must be built, in view, and its column editable;
	 * checkboxes without custom editor are toggled, not edited)
	 * @param row - row index
	 * @param col - column index
	 * @param clear - start with an empty editor
	 * @returns false if the cell cannot be edited
	 */
	editCell( row: number, col: number, clear = false ): boolean {
		// an edition in progress ends first, its value written
		this.#endEdit( true );

		// an editable cell, built
		const cdata = this.#getCol( col );
		if( !this.#isEditable( row, col ) || ( cdata.type=="checkbox" && !cdata.editor ) ) {
			return false;
		}

		const ref = mkid( row, col );
		const cell = this.query( `.cell[data-ref="${ref}"]` );
		if( !cell ) {
			return false;
		}

		// the cell alone selected
		if( this.#selection.size!=1 || !this.#selection.has(ref) ) {
			this.clearSelection( false );
			this.#addSelection( ref, true );
		}

		// the editor of the column, or the default one
		const value = this.#store.getData( row, cdata.id );
		const editor = cdata.editor ? cdata.editor( row, col, value ) : this.#createEditor( cdata, value, clear );
		if( !editor ) {
			return false;
		}

		// the text at start, to know if it was touched
		const edit: CellEdit = { row, col, editor };
		if( !cdata.editor ) {
			edit.initial = (editor as Input).getValue( );
		}

		// its keys
		editor.addClass( "cell-editor" );
		editor.addDOMEvent( "keydown", ( ev ) => this.#on_edit_key( ev ) );

		// avoid a second dispatch of the editor handlers by the grid
		editor.addDOMEvent( "wheel", ( ev ) => ev.stopPropagation( ) );

		// leaving the editor writes its value; not while the rows are rebuilt
		editor.addDOMEvent( "focusout", ( ev ) => {
			if( this.#edit!==edit || edit.busy ) {
				return;
			}

			// focus is moving inside the editor
			const to = ev.relatedTarget as Node;
			if( to && editor.dom.contains(to) ) {
				return;
			}

			this.#endEdit( true, false );
		});

		// in the cell, focused
		this.#edit = edit;

		cell.addClass( "editing" );
		cell.appendContent( editor );
		this.#focusEditor( editor );

		// the default editor: a number selected, a text with the caret at its end
		if( !clear && !cdata.editor ) {
			const input = editor as Input;
			if( cdata.type=="number" || cdata.type=="money" || cdata.type=="percent" ) {
				input.selectAll( );
			}
			else if( cdata.type!="date" ) {
				input.select( input.getValue().length, 0 );
			}
		}

		return true;
	}

	/**
	 * stop the current edition, if any
	 * @param commit - false to cancel
	 */
	stopEdit( commit = true ) {
		this.#endEdit( commit );
	}

	/**
	 * True while a cell is edited.
	 */
	isEditing( ) {
		return !!this.#edit;
	}
}
