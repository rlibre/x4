/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file spreadsheet-columns.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The columns of a Spreadsheet: the classes of their cells and rows, on the fixed part and on
 * empty cells; the columns given stay the caller's, getColumns gives those of the sheet.
 * The sheet #sheet-classes: rows 0 to 2; the column 0 fixed, its cellClassifier gives c-fixed;
 * the column 1, empty, gives c-other and has the cls col-other; rowClassifier gives r-odd to the
 * row 1. The sheet #sheet-columns, 600 x 200: its columns from an array of the test, "a" (width
 * 100, flex 1) and "b" (width 80).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Spreadsheet, SpreadsheetColumn } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		columnSheet: {
			sheet: Spreadsheet;					// the sheet #sheet-columns
			columns: SpreadsheetColumn[];		// the columns given to it
		};
	}
}

/**
 * Puts the two sheets on the stage, once the cells of the first one are in the document.
 */
async function mountSheets( page: Page ) {
	await page.evaluate( ( ) => {
		const { Spreadsheet, Store, VBox } = window.x4;

		// the column 1 left empty
		const classStore = new Store( );
		classStore.setData( 0, 0, "a" );
		classStore.setData( 1, 0, "b" );
		classStore.setData( 2, 0, "c" );

		const classSheet = new Spreadsheet( {
			id: "sheet-classes",
			style: { height: "120px" },
			store: classStore,
			rowClassifier: ( row ) => {
				return row % 2 ? "r-odd" : "";
			},
			columns: [
				{ id: 0, title: "Fixed", width: 80, fixed: true, cellClassifier: ( ) => "c-fixed" },
				{ id: 1, title: "Other", width: 120, cellClassifier: ( ) => "c-other", cls: "col-other" },
			],
		} );

		// the columns kept by the test, to read them after the sheet sized them
		const columns: SpreadsheetColumn[] = [
			{ id: 0, title: "a", width: 100, flex: 1 },
			{ id: 1, title: "b", width: 80 },
		];

		const columnStore = new Store( );
		columnStore.setData( 0, 0, "x" );

		const columnSheet = new Spreadsheet( {
			id: "sheet-columns",
			store: columnStore,
			columns,
			style: { width: "600px", height: "200px" },
		} );

		window.mount( new VBox( { content: [ classSheet, columnSheet ] } ) );
		window.columnSheet = { sheet: columnSheet, columns };
	} );

	// the cells of the column Other are empty: attached, maybe without a size
	await page.waitForSelector( "#sheet-classes .body .cell", { state: "attached" } );
	await page.waitForSelector( "#sheet-columns .body .cell" );
}

const tp = usePage( { setup: mountSheets } );

/**
 * The count of the elements of #sheet-classes that match a selector.
 */
async function countOf( selector: string ) {
	return tp.page.evaluate( ( inSheet ) => {
		return document.querySelectorAll( "#sheet-classes " + inSheet ).length;
	}, selector );
}

test( "the cellClassifier of a fixed column: its 3 cells have its class", async ( ) => {
	const count = await countOf( '.row-header .cell[data-col="0"].c-fixed' );
	assert.equal( count, 3 );
} );

test( "the cellClassifier of an empty column: its 3 cells have its class", async ( ) => {
	const count = await countOf( '.body .cell[data-col="1"].c-other' );
	assert.equal( count, 3 );
} );

test( "the cls of a column: its 3 cells have it", async ( ) => {
	const count = await countOf( '.body .cell[data-col="1"].col-other' );
	assert.equal( count, 3 );
} );

test( "the rowClassifier: the row 1 has its class in the body and in the fixed part", async ( ) => {
	const inBody = await countOf( ".body .row.r-odd" );
	const inFixed = await countOf( ".row-header .row.r-odd" );

	assert.equal( inBody, 1 );
	assert.equal( inFixed, 1 );
} );

test( "the columns given stay the caller's: a keeps width 100 and flex 1", async ( ) => {
	const caller = await tp.page.evaluate( ( ) => {
		const [ a ] = window.columnSheet.columns;
		return { width: a.width, flex: a.flex };
	} );

	assert.deepEqual( caller, { width: 100, flex: 1 } );
} );

test( "getColumns: the width of a computed by its flex", async ( ) => {
	const width = await tp.page.evaluate( ( ) => window.columnSheet.sheet.getColumns( )[0].width );

	// the free width of the 600px of the sheet, beside b
	assert.ok( width > 100, `width ${width}` );
} );

test( "getColumns gives copies: a width written in them does not change the sheet", async ( ) => {
	const width = await tp.page.evaluate( ( ) => {
		const { sheet } = window.columnSheet;
		const copies = sheet.getColumns( );
		copies[0].width = 1;
		return sheet.getColumns( )[0].width;
	} );

	assert.notEqual( width, 1 );
} );
