/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file spreadsheet-store.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The Store of a Spreadsheet and the sheet that shows it: the row count from setData and
 * setMaxRowCount, rows past 2^19, a date given as a text, the selection when the store changes,
 * setStore, navigate without rows or without a store.
 * The sheet #sheet-setdata: its store filled by setData only, "one", "two", "three" in the
 * column 0 (Value), the column 1 (Note) empty, "2026-03-15" at (0, 2) in the column When, of
 * type date. Under it the Gridview #grid-dates: a date column given "2026-03-15" and "abc".
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Spreadsheet, Store } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		setDataSheet: {
			sheet: Spreadsheet;		// the sheet #sheet-setdata
			store: Store;			// its store, as it was built
			events: number[];		// the length of the selection of each selectionChange
		};
	}
}

/**
 * Puts the sheet filled by setData and the Gridview of dates on the stage, both built anew,
 * once the cells of the sheet are drawn.
 */
async function mountSheets( page: Page ) {
	await page.evaluate( ( ) => {
		const { DataStore, Gridview, Spreadsheet, Store, VBox } = window.x4;
		const { DatedModel } = window.fixtures;

		// the rows from setData only; a date as a text, as it comes from json
		const store = new Store( );
		store.setData( 0, 0, "one" );
		store.setData( 1, 0, "two" );
		store.setData( 2, 0, "three" );
		store.setData( 0, 2, "2026-03-15" );

		const events: number[] = [];
		const sheet = new Spreadsheet( {
			id: "sheet-setdata",
			style: { height: "120px" },
			store,
			columns: [
				{ id: 0, title: "Value", width: 120, editable: true },
				{ id: 1, title: "Note", width: 120, editable: true },
				{ id: 2, title: "When", width: 120, type: "date", editable: true },
			],
			selectionChange: ( ev ) => {
				events.push( ev.selection.length );
			},
		} );

		// a date as a text, and a text that is not a date
		const dated = new DataStore( { model: new DatedModel( ), data: [
			{ id: 1, born: "2026-03-15" },
			{ id: 2, born: "abc" },
		] } );

		const grid = new Gridview( {
			id: "grid-dates",
			style: { height: "100px" },
			store: dated,
			columns: [
				{ id: "id", title: "#", width: 40 },
				{ id: "born", title: "Born", width: 140, type: "date" },
			],
		} );

		window.mount( new VBox( { content: [ sheet, grid ] } ) );
		window.setDataSheet = { sheet, store, events };
	} );

	await page.waitForSelector( "#sheet-setdata .body .cell" );
}

const tp = usePage( { setup: mountSheets } );

/**
 * The texts of the cells drawn in the body of a grid or a sheet.
 */
async function cellTexts( id: string ) {
	return tp.page.evaluate( ( gridId ) => {
		const cells = [ ...document.querySelectorAll( `#${gridId} .body .cell` ) ];
		return cells.map( cell => cell.textContent );
	}, id );
}

/**
 * The cells selected in the sheet, as "row:col" joined by commas.
 */
async function selectedCells( ) {
	return tp.page.evaluate( ( ) => {
		const selection = window.setDataSheet.sheet.getSelection( );
		return selection.map( cell => cell.row + ":" + cell.col ).join( "," );
	} );
}

/**
 * Each move of navigate on the sheet as it is: "name:returned:cells selected", or the error
 * thrown.
 */
async function navigateAll( ) {
	return tp.page.evaluate( ( ) => {
		const { kbNav } = window.x4;
		const { sheet } = window.setDataSheet;
		const moves = [ "first", "last", "next", "prev", "left", "right", "pgdn", "pgup" ] as const;

		return moves.map( name => {
			try {
				const moved = sheet.navigate( kbNav[name] );
				return name + ":" + moved + ":" + sheet.getSelection( ).length;
			}
			catch( e ) {
				return name + ": thrown " + e.message;
			}
		} );
	} );
}

// ### The Store alone ##########################################################

test( "a Store filled by setData only: its row count from the rows written", async ( ) => {
	const rowCount = await tp.page.evaluate( ( ) => {
		const store = new window.x4.Store( );
		store.setData( 0, 0, "a" );
		store.setData( 1, 0, "b" );
		store.setData( 2, 0, "c" );
		return store.getRowCount( );
	} );

	assert.equal( rowCount, 3 );
} );

test( "setMaxRowCount( 1 ) then ( 3 ): the rows 1 and 2 come back empty", async ( ) => {
	const values = await tp.page.evaluate( ( ) => {
		const store = new window.x4.Store( );
		store.setData( 0, 0, "a" );
		store.setData( 1, 0, "b" );
		store.setData( 2, 0, "c" );

		store.setMaxRowCount( 1 );
		store.setMaxRowCount( 3 );
		return [ store.getData( 1, 0 ) ?? null, store.getData( 2, 0 ) ?? null ];
	} );

	assert.deepEqual( values, [ null, null ] );
} );

test( "rows from 2^19: removeRow( 5 ) moves the rows 600000 and 10 up by one", async ( ) => {
	const moved = await tp.page.evaluate( ( ) => {
		const store = new window.x4.Store( );
		store.setData( 600000, 0, "a" );
		store.setData( 10, 0, "b" );

		store.removeRow( 5 );
		return { a: store.getData( 599999, 0 ) ?? null, b: store.getData( 9, 0 ) ?? null };
	} );

	assert.deepEqual( moved, { a: "a", b: "b" } );
} );

test( "rows from 2^19: setMaxRowCount( 600001 ) from 700001 keeps the row 600000", async ( ) => {
	const kept = await tp.page.evaluate( ( ) => {
		const store = new window.x4.Store( );
		store.setData( 600000, 1, "c" );

		store.setMaxRowCount( 700001 );
		store.setMaxRowCount( 600001 );
		return store.getData( 600000, 1 ) ?? null;
	} );

	assert.equal( kept, "c" );
} );

// ### The sheet filled by setData ##############################################

test( "a sheet whose store is filled by setData only draws its three rows", async ( ) => {
	const texts = await cellTexts( "sheet-setdata" );
	assert.ok( texts.includes( "three" ), texts.join( "," ) );
} );

test( "a date column given a text: the date shown in the format of the language", async ( ) => {
	const texts = await cellTexts( "sheet-setdata" );
	assert.ok( texts.includes( "15/03/2026" ), texts.join( "," ) );
} );

test( "editCell on a date given as a text: its date editor holds the date", async ( ) => {
	const edited = await tp.page.evaluate( ( ) => {
		const { sheet } = window.setDataSheet;
		sheet.editCell( 0, 2 );

		const editor = document.querySelector<HTMLInputElement>( '#sheet-setdata input[type="date"]' );
		const value = editor ? editor.value : null;

		// the edition cancelled, for the tests after
		sheet.stopEdit( false );
		return value;
	} );

	assert.equal( edited, "2026-03-15" );
} );

test( "a Gridview date column: a date given as a text shown in the format of the language, a text that is not a date drawn too", async ( ) => {
	const texts = await cellTexts( "grid-dates" );

	// "2": the id of the row of "abc"
	assert.ok( texts.includes( "15/03/2026" ), texts.join( "," ) );
	assert.ok( texts.includes( "2" ), texts.join( "," ) );
} );

// ### The selection when the store changes #####################################

test( "an empty cell selected stays selected when the store changes elsewhere, no selectionChange", async ( ) => {
	const events = await tp.page.evaluate( ( ) => {
		const { sheet, store, events } = window.setDataSheet;
		sheet.selectItem( 1, 1 );

		events.length = 0;
		store.setData( 0, 0, "ONE" );
		return events.length;
	} );

	const selected = await selectedCells( );

	assert.equal( selected, "1:1" );
	assert.equal( events, 0 );
} );

// the store of the sheet has 2 rows from here
test( "a cell of a row taken off by setMaxRowCount leaves the selection: one selectionChange, empty", async ( ) => {
	const events = await tp.page.evaluate( ( ) => {
		const { sheet, store, events } = window.setDataSheet;
		sheet.selectItem( 2, 0 );

		events.length = 0;
		store.setMaxRowCount( 2 );
		return [ ...events ];
	} );

	const selected = await selectedCells( );

	assert.equal( selected, "" );
	assert.deepEqual( events, [ 0 ] );
} );

// ### setStore #################################################################

test( "setStore( another store ): a change of the old one does not draw the sheet again", async ( ) => {
	// a sheet as built: the tests before took a row off its store
	await mountSheets( tp.page );

	const redrawn = await tp.page.evaluate( ( ) => {
		const { sheet, store } = window.setDataSheet;

		const other = new window.x4.Store( );
		other.setData( 0, 0, "other" );
		sheet.setStore( other );

		// a redraw replaces the rows: a mark on one tells whether it was drawn again
		const row = document.querySelector<HTMLElement>( "#sheet-setdata .body .row" );
		row.dataset.mark = "1";

		store.setData( 0, 0, "changed" );
		return !document.querySelector( '#sheet-setdata .body .row[data-mark="1"]' );
	} );

	assert.equal( redrawn, false );
} );

test( "setStore( null ) with a cell selected, then a change of the old stores: no error", async ( ) => {
	const thrown = await tp.page.evaluate( ( ) => {
		const { sheet, store } = window.setDataSheet;
		const other = new window.x4.Store( );
		sheet.setStore( other );

		sheet.selectItem( 0, 0 );
		sheet.setStore( null );

		try {
			store.setData( 1, 0, "again" );
			other.setData( 1, 0, "again" );
			return null;
		}
		catch( e ) {
			return e.message;
		}
	} );

	assert.equal( thrown, null );
} );

test( "the same store given twice: a change is shown, the sheet drawn once, as when given once", async ( ) => {
	const drawn = await tp.page.evaluate( ( ) => {
		const { sheet, store } = window.setDataSheet;
		const body = document.querySelector( "#sheet-setdata .body" );

		/**
		 * The changes of the rows of the sheet made by one change of the store.
		 */
		const mutationsOf = ( value: string ) => {
			const watcher = new MutationObserver( ( ) => {
			} );
			watcher.observe( body, { childList: true } );
			store.setData( 0, 0, value );

			const count = watcher.takeRecords( ).length;
			watcher.disconnect( );
			return count;
		};

		// given once; a first change draws its rows, so that both counts start from them (the
		// sheet may have been drawn without a store since the test before)
		sheet.setStore( store );
		store.setData( 0, 0, "drawn" );
		const once = mutationsOf( "once" );

		sheet.setStore( store );
		sheet.setStore( store );
		const twice = mutationsOf( "same store" );

		return { once, twice, shown: body.textContent.includes( "same store" ) };
	} );

	assert.ok( drawn.shown, "the change not shown" );
	assert.ok( drawn.once > 0, "not drawn by a change" );
	assert.equal( drawn.twice, drawn.once );
} );

// ### navigate without rows ####################################################

test( "an empty store: no move of navigate selects a cell, none returns true, no selectionChange", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { sheet, events } = window.setDataSheet;
		sheet.clearSelection( false );
		sheet.setStore( new window.x4.Store( ) );
		events.length = 0;
	} );

	const moves = await navigateAll( );
	const fired = await tp.page.evaluate( ( ) => window.setDataSheet.events.length );

	const nothing = moves.filter( move => move.endsWith( ":false:0" ) );
	assert.deepEqual( nothing, moves );
	assert.equal( fired, 0 );
} );

test( "no store: no move of navigate selects a cell, no error", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.setDataSheet.sheet.setStore( null );
	} );

	const moves = await navigateAll( );

	const nothing = moves.filter( move => move.endsWith( ":false:0" ) );
	assert.deepEqual( nothing, moves );
} );
