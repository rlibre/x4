/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file spreadsheet.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Spreadsheet: its selection by the mouse and by the code, navigate from no cell and from
 * several, the arrows that keep the selected row in view, its life out of the document and back,
 * the wheel over its fixed column, a row from 2^19.
 * The sheet of the 50 persons of the fixtures, 500px high: the columns # (0, fixed),
 * Name (1), City (2), Age (3), the id of a column its number in the store. The tests follow each
 * other on the same sheet; the last ones make its store grow.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Spreadsheet, Store } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		personSheet: {
			sheet: Spreadsheet;		// the sheet of the 50 persons
			store: Store;			// its store, a row per person
			changes: string[];		// the selection of each selectionChange, as JSON
			dblClicks: number;		// the dblClick fired
			parent: Node;			// where the sheet was, while it is out of the document
			next: Node;				// the node after it there
		};
	}
}

/**
 * Puts the sheet of the 50 persons on the stage, once its rows are drawn.
 */
async function mountSheet( page: Page ) {
	await page.evaluate( ( ) => {
		const { Spreadsheet, Store } = window.x4;
		const persons = window.fixtures.makePersonData( );

		// a row per person, a column per field: drawn once, at the unlock
		const store = new Store( );
		store.lock( );
		for( const [ row, person ] of persons.entries( ) ) {
			store.setData( row, 0, person.id );
			store.setData( row, 1, person.name );
			store.setData( row, 2, person.city );
			store.setData( row, 3, person.age );
		}
		store.setMaxRowCount( persons.length );
		store.unlock( );

		const state = { sheet: null as Spreadsheet, store, changes: [] as string[], dblClicks: 0, parent: null as Node, next: null as Node };

		// 500px high; its events counted for the tests
		state.sheet = new Spreadsheet( {
			style: { height: "500px" },
			store,
			columns: [
				{ id: 0, title: "#", width: 60, fixed: true },
				{ id: 1, title: "Name", width: 200, flex: 1 },
				{ id: 2, title: "City", width: 150, flex: 2 },
				{ id: 3, title: "Age", width: 80, align: "right" },
			],
			selectionChange: ( ev ) => {
				state.changes.push( JSON.stringify( ev.selection ) );
			},
			dblClick: ( ) => {
				state.dblClicks++;
			},
		} );

		window.mount( state.sheet );
		window.personSheet = state;
	} );

	await page.waitForSelector( ".x4spreadsheet .body .row" );
}

const tp = usePage( { setup: mountSheet } );

/**
 * The selection of the sheet, the cells drawn selected, the selectionChange fired so far.
 */
async function selectionShown( ) {
	return tp.page.evaluate( ( ) => {
		const { sheet, changes } = window.personSheet;
		return {
			selection: sheet.getSelection( ),
			drawn: document.querySelectorAll( ".x4spreadsheet .cell.selected" ).length,
			events: changes.length,
		};
	} );
}

/**
 * The first cell of the body (the column Name) in the row of this index among those drawn.
 */
function nameCell( index: number ) {
	const row = tp.page.locator( ".x4spreadsheet .body .row" ).nth( index );
	return row.locator( ".cell" ).first( );
}

/**
 * The cell selected after each move, from no cell selected, as "row,col" ("none": no cell).
 */
async function cellsFromNothing( moves: string[] ) {
	return tp.page.evaluate( ( names ) => {
		const { kbNav } = window.x4;
		const { sheet } = window.personSheet;
		const reached: Record<string, string> = { };

		for( const name of names ) {
			sheet.clearSelection( false );
			sheet.navigate( kbNav[name as keyof typeof kbNav] );

			const selection = sheet.getSelection( );
			reached[name] = selection.length ? selection[0].row + "," + selection[0].col : "none";
		}

		return reached;
	}, moves );
}

/**
 * The cell selected after a move from these cells, selected in this order (append), as
 * "row,col" ("none": no cell).
 */
async function cellFromSeveral( cells: number[][], move: "prev" | "next" ) {
	return tp.page.evaluate( ( [ from, name ] ) => {
		const { kbNav } = window.x4;
		const { sheet } = window.personSheet;

		sheet.clearSelection( false );
		for( const [ row, col ] of from ) {
			sheet.selectItem( row, col, true );
		}

		sheet.navigate( kbNav[name] );

		const selection = sheet.getSelection( );
		return selection.length ? selection[0].row + "," + selection[0].col : "none";
	}, [ cells, move ] as const );
}

/**
 * Writes a token as the name of the first person, tells whether the sheet draws it, then puts
 * the name back.
 */
async function followsItsStore( token: string ) {
	await tp.page.evaluate( ( text ) => {
		window.personSheet.store.setData( 0, 1, text );
	}, token );

	// a token never drawn: the wait fails, read as false
	const drawn = await tp.page.waitForFunction( ( text ) => {
		const body = window.personSheet.sheet.dom.querySelector<HTMLElement>( ".body" );
		return body.innerText.includes( text );
	}, token, { timeout: 2000 } ).then( ( ) => true, ( ) => false );

	await tp.page.evaluate( ( ) => {
		window.personSheet.store.setData( 0, 1, "Person 1" );
	} );

	return drawn;
}

/**
 * The rows drawn in the body of the sheet.
 */
async function rowsDrawn( ) {
	return tp.page.evaluate( ( ) => {
		return window.personSheet.sheet.dom.querySelectorAll( ".body .row" ).length;
	} );
}

// ### Selection ################################################################

test( "a click on a cell selects it", async ( ) => {
	await nameCell( 2 ).click( );

	const shown = await selectionShown( );
	assert.deepEqual( shown.selection, [ { row: 2, col: 1 } ] );
} );

test( "a click on a column header leaves the selection as it was, or empty", async ( ) => {
	const before = await selectionShown( );
	await tp.page.click( '.x4spreadsheet .col-header .cell[data-col="2"]' );
	const after = await selectionShown( );

	const isSame = JSON.stringify( after.selection ) === JSON.stringify( before.selection );
	const isEmpty = after.selection.length === 0;
	assert.ok( isSame || isEmpty, JSON.stringify( after.selection ) );
} );

test( "clearSelection: no cell selected, none drawn selected, one selectionChange, empty", async ( ) => {
	await nameCell( 2 ).click( );
	const before = await selectionShown( );

	await tp.page.evaluate( ( ) => {
		window.personSheet.sheet.clearSelection( );
	} );

	const cleared = await selectionShown( );
	const lastEvent = await tp.page.evaluate( ( ) => window.personSheet.changes.at( -1 ) );

	assert.deepEqual( cleared.selection, [ ] );
	assert.equal( cleared.drawn, 0 );
	assert.equal( cleared.events, before.events + 1 );
	assert.equal( lastEvent, "[]" );
} );

// ### navigate #################################################################

test( "navigate with no cell selected: next, pgdn, left, right, first go to the first cell", async ( ) => {
	const reached = await cellsFromNothing( [ "next", "pgdn", "left", "right", "first" ] );

	assert.deepEqual( reached, { next: "0,0", pgdn: "0,0", left: "0,0", right: "0,0", first: "0,0" } );
} );

test( "navigate with no cell selected: prev, pgup, last go to the last row, column 0", async ( ) => {
	const reached = await cellsFromNothing( [ "prev", "pgup", "last" ] );
	const lastRow = await tp.page.evaluate( ( ) => window.personSheet.store.getRowCount( ) - 1 );

	const lastCell = lastRow + ",0";
	assert.deepEqual( reached, { prev: lastCell, pgup: lastCell, last: lastCell } );
} );

test( "navigate from (5, 2) then (10, 0): up from the top cell, down from the bottom one", async ( ) => {
	const up = await cellFromSeveral( [ [ 5, 2 ], [ 10, 0 ] ], "prev" );
	const down = await cellFromSeveral( [ [ 5, 2 ], [ 10, 0 ] ], "next" );

	assert.equal( up, "4,2" );
	assert.equal( down, "11,0" );
} );

test( "navigate from (10, 0) then (5, 2): up from the top cell, down from the bottom one", async ( ) => {
	const up = await cellFromSeveral( [ [ 10, 0 ], [ 5, 2 ] ], "prev" );
	const down = await cellFromSeveral( [ [ 10, 0 ], [ 5, 2 ] ], "next" );

	assert.equal( up, "4,2" );
	assert.equal( down, "11,0" );
} );

test( "the arrows keep the selected row in view, the column 0 fixed; the page does not scroll", async ( ) => {
	/**
	 * The selected row, whether its cell is inside the viewport of the sheet, the scroll of
	 * the page.
	 */
	const where = ( ) => tp.page.evaluate( ( ) => {
		const { sheet } = window.personSheet;
		const selected = sheet.getSelection( )[0];
		const pageScroll = document.scrollingElement.scrollTop;
		const viewport = sheet.dom.querySelector( ".body" ).parentElement.getBoundingClientRect( );
		const cell = sheet.dom.querySelector( ".body .cell.selected" );

		if( !cell ) {
			return { row: selected ? selected.row : null, inside: false, pageScroll };
		}

		// 1px of margin: the border of the cell
		const rect = cell.getBoundingClientRect( );
		const inside = rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1;
		return { row: selected.row, inside, pageScroll };
	} );

	// from the top of the column Name, focused for the keys
	await tp.page.evaluate( ( ) => {
		const { sheet } = window.personSheet;
		sheet.selectItem( 0, 1 );
		sheet.focus( );
	} );

	const steps = [];
	for( const key of [ "ArrowDown", "ArrowUp" ] ) {
		for( let i = 0; i < 25; i++ ) {
			await tp.page.keyboard.press( key );

			// the rows are built again on the scroll event of the viewport, after the key
			await tp.page.waitForTimeout( 30 );
			steps.push( await where( ) );
		}
	}

	const hidden = steps.filter( step => !step.inside ).map( step => step.row );
	const pageMoved = steps.some( step => step.pageScroll != 0 );

	assert.deepEqual( hidden, [ ], "rows out of view" );
	assert.equal( pageMoved, false );
} );

// ### Out of the document and back #############################################

test( "it draws its rows and follows its store", async ( ) => {
	const rows = await rowsDrawn( );
	const follows = await followsItsStore( "Changed in the document" );

	assert.ok( rows > 0, "no row drawn" );
	assert.ok( follows, "a change of the store not drawn" );
} );

test( "out of the document and back: it draws its rows and follows its store", async ( ) => {
	// out, as in a dialog closed
	await tp.page.evaluate( ( ) => {
		const state = window.personSheet;
		state.parent = state.sheet.dom.parentNode;
		state.next = state.sheet.dom.nextSibling;
		state.sheet.dom.remove( );
	} );

	// the "removed" of x4 comes from a MutationObserver: handled before the sheet comes back
	await tp.page.waitForTimeout( 400 );

	// then back, as in the same dialog opened again
	await tp.page.evaluate( ( ) => {
		const state = window.personSheet;
		state.parent.insertBefore( state.sheet.dom, state.next );
	} );

	await tp.page.waitForSelector( ".x4spreadsheet .body .row" );

	const rows = await rowsDrawn( );
	const follows = await followsItsStore( "Changed once back" );

	assert.ok( rows > 0, "no row drawn" );
	assert.ok( follows, "a change of the store not drawn" );
} );

test( "back in the document: a double click fires dblClick once", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.personSheet.dblClicks = 0;
	} );

	await nameCell( 1 ).dblclick( );

	const dblClicks = await tp.page.evaluate( ( ) => window.personSheet.dblClicks );
	assert.equal( dblClicks, 1 );
} );

// ### Many rows ################################################################

// the store grows to 300 rows here
test( "300 rows: a notch of the wheel over the fixed column scrolls one row", async ( ) => {
	// from 300 rows, one pixel of the scroll bar is one row
	await tp.page.evaluate( ( ) => {
		const { store } = window.personSheet;

		store.lock( );
		for( let row = 50; row < 300; row++ ) {
			store.setData( row, 0, row + 1 );
			store.setData( row, 1, "Person " + ( row + 1 ) );
		}
		store.setMaxRowCount( 300 );
		store.unlock( );

		document.querySelector( ".x4spreadsheet .x4viewport" ).scrollTo( 0, 0 );
	} );

	// the scroll event of the viewport handled, its rows built again, before the wheel
	await tp.page.waitForTimeout( 200 );

	const fixed = await tp.page.locator( ".x4spreadsheet .row-header .row .cell" ).nth( 2 ).boundingBox( );
	await tp.page.mouse.move( fixed.x + fixed.width / 2, fixed.y + fixed.height / 2 );
	await tp.page.mouse.wheel( 0, 100 );

	// a wheel left to the browser scrolls smoothly: its end waited
	await tp.page.waitForTimeout( 300 );

	const scrolled = await tp.page.evaluate( ( ) => document.querySelector( ".x4spreadsheet .x4viewport" ).scrollTop );
	assert.equal( scrolled, 1 );
} );

// the store grows to 700 001 rows here
test( "a row from 2^19 (its cell id negative): selectItem( 600000, 1 ) gives the row 600000", async ( ) => {
	const selection = await tp.page.evaluate( ( ) => {
		const { sheet, store } = window.personSheet;
		store.setMaxRowCount( 700001 );
		sheet.selectItem( 600000, 1 );
		return sheet.getSelection( );
	} );

	assert.deepEqual( selection, [ { row: 600000, col: 1 } ] );
} );
