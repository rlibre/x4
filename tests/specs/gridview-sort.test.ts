/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gridview-sort.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Gridview, its sort: by a double click on a header, by sortCol (50 ms later, no wait cursor), a
 * column that is not sortable by hand, the mark of the sorted column, a grid that leaves the
 * document and comes back, a grid sorted by its props.
 * The grid of the persons of the fixtures: # fixed and sortable: false, Name, City, Age; 500 px
 * high. The tests follow each other on it; the last one puts
 * a grid of its own on the stage.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Gridview } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		sortGrid: Gridview;		// the grid of the persons
		sortParent: Node;		// the place of the grid while it is out of the document
	}
}

/**
 * Puts the grid of the persons on the stage.
 */
async function mountGrid( page: Page ) {
	await page.evaluate( ( ) => {
		const grid = window.fixtures.makePersonGrid( );

		window.mount( grid );
		window.sortGrid = grid;
	} );

	await page.waitForSelector( "#persons .body .row" );
}

const tp = usePage( { setup: mountGrid } );

/**
 * What a grid shows: the first cell of each row of its body, and the marks of its header
 * ("<data-col> asc" or "<data-col> desc").
 */
async function shownBy( selector: string ) {
	return tp.page.evaluate( ( grid ) => {
		const rows = [ ...document.querySelectorAll( grid + " .body .row" ) ];
		const sorted = [ ...document.querySelectorAll<HTMLElement>( grid + " .col-header .cell.sorted" ) ];

		return {
			rows: rows.map( row => row.querySelector( ".cell" ).textContent ),
			marks: sorted.map( cell => cell.dataset.col + ( cell.classList.contains( "desc" ) ? " desc" : " asc" ) ),
		};
	}, selector );
}

/**
 * The marks of the header of the grid of the persons once they are expected ones, or after 2 s.
 */
async function marksOnceSorted( expected: string[] ) {
	// the sort is done 50 ms after it is asked: its mark with it
	const reached = tp.page.waitForFunction( ( want ) => {
		const sorted = [ ...document.querySelectorAll<HTMLElement>( "#persons .col-header .cell.sorted" ) ];
		const marks = sorted.map( cell => cell.dataset.col + ( cell.classList.contains( "desc" ) ? " desc" : " asc" ) );
		return JSON.stringify( marks ) === JSON.stringify( want );
	}, expected, { timeout: 2000 } );

	// not reached: the assertion of the test says what was found
	await reached.catch( ( ) => null );

	const shown = await shownBy( "#persons" );
	return shown.marks;
}

/**
 * A double click on the title of the header of a column of the grid of the persons.
 */
async function doubleClickHeader( col: number ) {
	await tp.page.dblclick( `#persons .col-header .cell[data-col="${col}"] .title` );
}

/**
 * Takes the grid of the persons out of the document, then puts it back at its place.
 */
async function outAndBack( ) {
	await tp.page.evaluate( ( ) => {
		const dom = window.sortGrid.dom;
		const parent = dom.parentNode;

		dom.remove( );
		window.sortParent = parent;
	} );

	// the grid learns that it left, and comes back, from an observer of the document: given time
	await tp.page.waitForTimeout( 400 );

	await tp.page.evaluate( ( ) => {
		window.sortParent.appendChild( window.sortGrid.dom );
	} );

	await tp.page.waitForTimeout( 400 );
}

test( "sortable: false: double clicks on its title leave the rows in their order, with no mark", async ( ) => {
	const before = await shownBy( "#persons" );

	// the first would sort ascending (the same order), the second descending
	await doubleClickHeader( 0 );
	await doubleClickHeader( 0 );

	// nothing is expected: given the time of a sort (50 ms)
	await tp.page.waitForTimeout( 200 );
	const after = await shownBy( "#persons" );
	const classes = await tp.page.locator( "#persons .col-header.fixed .cell[data-col=\"0\"]" ).getAttribute( "class" );

	assert.deepEqual( after.rows.slice( 0, 3 ), before.rows.slice( 0, 3 ) );
	assert.ok( !classes.includes( "sorted" ), classes );
} );

test( "sortCol sorts a column that is not sortable by hand", async ( ) => {
	await tp.page.evaluate( ( ) => window.sortGrid.sortCol( "id", false ) );

	const marks = await marksOnceSorted( [ "0 desc" ] );
	const shown = await shownBy( "#persons" );

	assert.deepEqual( marks, [ "0 desc" ] );
	assert.equal( shown.rows[0], "Person 50" );
} );

test( "sortCol: no wait cursor; the view sorted and drawn a moment later", async ( ) => {
	const during = await tp.page.evaluate( ( ) => {
		window.sortGrid.sortCol( "age", false );
		return document.body.style.cursor;
	} );

	// the ages go from 20 to 59: the oldest first
	await tp.page.waitForFunction( ( ) => window.sortGrid.getView( ).getByIndex( 0 ).age === 59 );

	const after = await tp.page.evaluate( ( ) => {
		const cell = document.querySelector( "#persons .body .row[data-row=\"0\"] .cell[data-col=\"3\"]" );
		return { drawnAge: cell.textContent, cursor: document.body.style.cursor };
	} );

	assert.notEqual( during, "wait" );
	assert.deepEqual( after, { drawnAge: "59", cursor: "" } );
} );

test( "a double click on a header marks its column, ascending", async ( ) => {
	await doubleClickHeader( 1 );

	const marks = await marksOnceSorted( [ "1 asc" ] );
	assert.deepEqual( marks, [ "1 asc" ] );
} );

test( "a second double click on it reverses it", async ( ) => {
	await doubleClickHeader( 1 );

	const marks = await marksOnceSorted( [ "1 desc" ] );
	assert.deepEqual( marks, [ "1 desc" ] );
} );

test( "sortCol on another column: one mark, on that column", async ( ) => {
	await tp.page.evaluate( ( ) => window.sortGrid.sortCol( "age", true ) );

	const marks = await marksOnceSorted( [ "3 asc" ] );
	assert.deepEqual( marks, [ "3 asc" ] );
} );

test( "a double click on a third column: one mark, on that column", async ( ) => {
	await doubleClickHeader( 2 );

	const marks = await marksOnceSorted( [ "2 asc" ] );
	assert.deepEqual( marks, [ "2 asc" ] );
} );

test( "out of the document and back: the rows in the same order, the column still marked", async ( ) => {
	// sorted by Age by hand, descending
	await doubleClickHeader( 3 );
	await marksOnceSorted( [ "3 asc" ] );
	await doubleClickHeader( 3 );
	const marked = await marksOnceSorted( [ "3 desc" ] );

	const before = await shownBy( "#persons" );
	await outAndBack( );
	const after = await shownBy( "#persons" );

	assert.deepEqual( marked, [ "3 desc" ] );
	assert.deepEqual( after.rows.slice( 0, 5 ), before.rows.slice( 0, 5 ) );
	assert.deepEqual( after.marks, [ "3 desc" ] );
} );

test( "back in the document, a double click on the sorted column reverses it", async ( ) => {
	await doubleClickHeader( 3 );

	const marks = await marksOnceSorted( [ "3 asc" ] );
	assert.deepEqual( marks, [ "3 asc" ] );
} );

// last: it puts another grid on the stage
test( "sorted by its props, put in the document long after it was made: its rows sorted, its column marked", async ( ) => {
	// by age, the oldest first
	await tp.page.evaluate( ( ) => {
		const { DataStore, Gridview } = window.x4;
		const data = [
			{ id: 1, name: "Ann", city: "Lyon", age: 30 },
			{ id: 2, name: "Bob", city: "Torino", age: 50 },
			{ id: 3, name: "Cid", city: "Lyon", age: 40 },
		];

		const grid = new Gridview( {
			id: "sorted-grid",
			width: 400,
			height: 160,
			store: new DataStore( { model: new window.fixtures.PersonModel( ), data } ),
			columns: [
				{ id: "name", title: "Name", width: 150 },
				{ id: "age", title: "Age", width: 100 },
			],
			sort: { field_id: "age", asc: false },
		} );

		window.sortGrid = grid;
	} );

	// long after the grid was made: its sort of 50 ms is over
	await tp.page.waitForTimeout( 500 );
	await tp.page.evaluate( ( ) => window.mount( window.sortGrid ) );
	await tp.page.waitForSelector( "#sorted-grid .body .row" );

	const shown = await shownBy( "#sorted-grid" );

	assert.deepEqual( shown.rows, [ "Bob", "Cid", "Ann" ] );
	assert.deepEqual( shown.marks, [ "1 desc" ] );
} );
