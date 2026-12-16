/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gridview-selection.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Gridview, its selection: selectItem, navigate from nothing, the page keys, the click event, the
 * keys in a grid without rows, Ctrl, Shift and Ctrl + A with multisel, and what the selection
 * becomes when the rows are sorted, filtered or deleted.
 * The grid of the persons of the fixtures (multisel): # fixed, Name, City, Age; 500 px high. Each group of tests starts on a new one, then its tests follow
 * each other on it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Gridview, kbNav } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		selectionGrid: Gridview;		// the grid of the persons of the group of tests
		selectionEvents: {
			changes: number;			// the selectionChange of the grid
			last: string[];				// the names of the last selectionChange
			clicks: { record: string, selected: string }[];		// each click: its record, the first selected then
		};
	}
}

type Move = keyof typeof kbNav;		// a move of navigate, by its name

/**
 * Puts a new grid of the persons on the stage, its events counted from zero.
 */
async function mountGrid( page: Page ) {
	await page.evaluate( ( ) => {
		const events = { changes: 0, last: null, clicks: [] };

		const grid = window.fixtures.makePersonGrid( { multisel: true } );

		grid.on( "selectionChange", ( ev ) => {
			events.changes++;
			events.last = ev.selection.map( rec => rec.name );
		} );

		// the selection read when the click is told
		grid.on( "click", ( ev ) => {
			const first = grid.getFirstSel( );
			events.clicks.push( { record: ev.context ? ev.context.name : null, selected: first ? first.name : null } );
		} );

		window.mount( grid );
		window.selectionGrid = grid;
		window.selectionEvents = events;
	} );

	await page.waitForSelector( "#persons .body .row" );
}

const tp = usePage( { setup: mountGrid } );

/**
 * The selection of the grid: the names of the rows drawn as selected, the place of the first one
 * and whether it is in view, what getSelection and getFirstSel give, the rows of the view, the
 * events.
 */
async function selectionState( ) {
	return tp.page.evaluate( ( ) => {
		const grid = window.selectionGrid;
		const selection = grid.getSelection( );
		const first = grid.getFirstSel( );
		const rows = [ ...document.querySelectorAll<HTMLElement>( "#persons .body .row.selected" ) ];

		// the first row drawn as selected is in view when the viewport shows all of it
		let index = -1;
		let visible = false;
		if( rows.length ) {
			const view = document.querySelector( "#persons .x4viewport" ).getBoundingClientRect( );
			const rc = rows[0].getBoundingClientRect( );
			index = parseInt( rows[0].dataset.row );
			visible = rc.top >= view.top - 1 && rc.bottom <= view.bottom + 1;
		}

		return {
			drawn: rows.map( row => row.querySelector( ".cell" ).textContent ),
			index,
			visible,
			selection: selection ? selection.map( rec => rec.name ) : null,
			first: first ? first.name : null,
			rows: grid.getView( ).getCount( ),
			changes: window.selectionEvents.changes,
			last: window.selectionEvents.last,
		};
	} );
}

/**
 * A click on the row at index row of the body, with the modifiers given.
 */
async function clickRow( row: number, modifiers: ( "Control" | "Shift" )[] = [ ] ) {
	await tp.page.click( `#persons .body .row[data-row="${row}"]`, { modifiers } );
}

/**
 * Waits for the sort of the column at index col (50 ms after it is asked), shown by its mark.
 */
async function sortedBy( col: number, descending: boolean ) {
	const mark = descending ? ".sorted.desc" : ".sorted:not(.desc)";
	await tp.page.waitForSelector( `#persons .col-header .cell${mark}[data-col="${col}"]` );

	// a scroll to the selected row draws the rows it brings on the scroll event
	await tp.page.waitForTimeout( 100 );
}

/**
 * The names of the persons of these ids.
 */
function persons( ...ids: number[] ) {
	return ids.map( id => "Person " + id );
}

/**
 * The names, sorted.
 */
function sorted( names: string[] ) {
	return [ ...names ].sort( );
}

/**
 * The ids selected in a new grid of 5 records, out of the document, after selectItem( 1 ) then
 * selectItem( 2 ).
 */
async function selectedAfterTwo( multisel: boolean ) {
	return tp.page.evaluate( ( isMulti ) => {
		const { DataStore, Gridview } = window.x4;
		const data = [ 1, 2, 3, 4, 5 ].map( id => ( { id, name: "P" + id, city: "Lyon", age: 30 } ) );

		const grid = new Gridview( {
			multisel: isMulti,
			store: new DataStore( { model: new window.fixtures.PersonModel( ), data } ),
			columns: [ { id: "name", title: "Name", width: 100 } ],
		} );

		grid.selectItem( 1, false );
		grid.selectItem( 2, false );

		const selection = grid.getSelection( ) ?? [];
		return selection.map( rec => rec.id );
	}, multisel );
}

/**
 * The index of the row each move selects, from nothing selected.
 */
async function rowsAfterMoves( moves: Move[] ) {
	return tp.page.evaluate( ( names ) => {
		const { kbNav } = window.x4;
		const grid = window.selectionGrid;
		const view = grid.getView( );

		const rows: number[] = [];
		for( const name of names ) {
			grid.clearSelection( );
			grid.navigate( kbNav[name] );

			const rec = grid.getFirstSel( );
			rows.push( rec ? view.indexOfId( view.getRecId( rec ) ) : -1 );
		}

		return rows;
	}, moves );
}

/**
 * Selects the record id (scrolled to it), scrolls the grid to its end when asked, presses key;
 * gives the row then selected and whether it is in view.
 */
async function pressFrom( id: number, key: string, scrollToEnd = false ) {
	await tp.page.evaluate( ( recId ) => {
		const grid = window.selectionGrid;
		grid.clearSelection( );
		grid.selectItem( recId );
		grid.focus( );
	}, id );

	// the selection out of view
	if( scrollToEnd ) {
		await tp.page.evaluate( ( ) => {
			const viewport = document.querySelector( "#persons .x4viewport" );
			viewport.scrollTop = viewport.scrollHeight;
		} );
	}

	// the scrolls draw the rows they bring on their event
	await tp.page.waitForTimeout( 100 );
	await tp.page.keyboard.press( key );
	await tp.page.waitForTimeout( 200 );

	const state = await selectionState( );
	return { row: state.index, inView: state.visible };
}

// ### selectItem ##############################################################

test( "selectItem without multisel: the only row selected", async ( ) => {
	const ids = await selectedAfterTwo( false );
	assert.deepEqual( ids, [ 2 ] );
} );

test( "selectItem with multisel: added to the selection", async ( ) => {
	const ids = await selectedAfterTwo( true );
	assert.deepEqual( ids, [ 1, 2 ] );
} );

// ### navigate from nothing, the page keys ####################################

test( "navigate with nothing selected: next, pgdn and first select the first row", async ( ) => {
	const rows = await rowsAfterMoves( [ "next", "pgdn", "first" ] );
	assert.deepEqual( rows, [ 0, 0, 0 ] );
} );

test( "navigate with nothing selected: prev, pgup and last select the last row", async ( ) => {
	const rows = await rowsAfterMoves( [ "prev", "pgup", "last" ] );
	assert.deepEqual( rows, [ 49, 49, 49 ] );
} );

test( "Page Up from the row 3, at the top: the row 0, in view", async ( ) => {
	const up = await pressFrom( 4, "PageUp" );
	assert.deepEqual( up, { row: 0, inView: true } );
} );

test( "Page Down from the row 47, at the bottom: the row 49, in view", async ( ) => {
	const down = await pressFrom( 48, "PageDown" );
	assert.deepEqual( down, { row: 49, inView: true } );
} );

test( "Page Down from the row 2 scrolled out of view: a row further, in view", async ( ) => {
	const away = await pressFrom( 3, "PageDown", true );

	assert.ok( away.row > 2, JSON.stringify( away ) );
	assert.ok( away.inView, JSON.stringify( away ) );
} );

// ### the click event, the keys without rows ##################################

test( "a click on a row fires click once, with its record, already selected", async ( ) => {
	await mountGrid( tp.page );

	await clickRow( 4 );

	const clicks = await tp.page.evaluate( ( ) => window.selectionEvents.clicks );
	assert.deepEqual( clicks, [ { record: "Person 5", selected: "Person 5" } ] );
} );

test( "a click in a header fires no click", async ( ) => {
	await tp.page.click( "#persons .col-header .cell[data-col=\"2\"] .title" );

	const clicks = await tp.page.evaluate( ( ) => window.selectionEvents.clicks );
	assert.equal( clicks.length, 1 );
} );

test( "a grid without rows: the arrow keys select nothing, and fire nothing", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.getView( ).filter( { op: "empty-result" } ) );

	// the filter took the selected row away, with its event: counted from here
	await tp.page.evaluate( ( ) => {
		window.selectionEvents.changes = 0;
		window.selectionGrid.focus( );
	} );

	for( const key of [ "ArrowDown", "ArrowUp", "End", "Home", "PageDown" ] ) {
		await tp.page.keyboard.press( key );
	}

	const state = await selectionState( );
	assert.deepEqual( [ state.rows, state.selection, state.changes ], [ 0, null, 0 ] );
} );

// ### multisel ################################################################

test( "multisel: a click selects one row", async ( ) => {
	await mountGrid( tp.page );

	await clickRow( 1 );

	const state = await selectionState( );
	assert.deepEqual( state.selection, persons( 2 ) );
} );

test( "Ctrl + click adds a row; the event gives all that is selected; getFirstSel the first", async ( ) => {
	await clickRow( 3, [ "Control" ] );

	const state = await selectionState( );
	assert.deepEqual( state.selection, persons( 2, 4 ) );
	assert.deepEqual( state.drawn, persons( 2, 4 ) );
	assert.deepEqual( state.last, persons( 2, 4 ) );
	assert.equal( state.changes, 2 );
	assert.equal( state.first, "Person 2" );
} );

test( "Ctrl + click on a selected row takes it off", async ( ) => {
	await clickRow( 1, [ "Control" ] );

	const state = await selectionState( );
	assert.deepEqual( state.selection, persons( 4 ) );
	assert.deepEqual( state.drawn, persons( 4 ) );
	assert.equal( state.changes, 3 );
} );

test( "Shift + click selects from the last row selected to this one, with one event", async ( ) => {
	await clickRow( 6, [ "Shift" ] );

	const state = await selectionState( );
	assert.deepEqual( sorted( state.selection ), persons( 4, 5, 6, 7 ) );
	assert.equal( state.drawn.length, 4 );
	assert.equal( state.changes, 4 );
	assert.equal( state.last.length, 4 );
} );

test( "a second Shift + click starts from the same row", async ( ) => {
	await clickRow( 1, [ "Shift" ] );

	const state = await selectionState( );
	assert.deepEqual( sorted( state.selection ), persons( 2, 3, 4 ) );
} );

test( "sorted: the same records are selected", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.sortCol( "age", false ) );
	await sortedBy( 3, true );

	const state = await selectionState( );
	assert.deepEqual( sorted( state.selection ), persons( 2, 3, 4 ) );
} );

test( "filtered: only the selected records still in the view stay, with an event", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.getView( ).filter( { op: "=", field: "city", value: "Torino" } ) );

	const state = await selectionState( );
	assert.deepEqual( state.selection, persons( 3 ) );
	assert.deepEqual( state.last, persons( 3 ) );
} );

test( "a click alone selects one row again", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.getView( ).filter( null ) );
	await clickRow( 0 );

	const state = await selectionState( );
	assert.equal( state.selection.length, 1 );
	assert.equal( state.drawn.length, 1 );
} );

test( "Ctrl + A selects every record of the view", async ( ) => {
	await tp.page.keyboard.press( "Control+a" );

	const state = await selectionState( );
	assert.equal( state.selection.length, 50 );
	assert.equal( state.last.length, 50 );
} );

test( "a click after Ctrl + A selects one row", async ( ) => {
	await clickRow( 2 );

	const state = await selectionState( );
	assert.equal( state.selection.length, 1 );
	assert.equal( state.drawn.length, 1 );
} );

test( "selectAll selects every record of the view", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.selectAll( ) );

	const state = await selectionState( );
	assert.equal( state.selection.length, 50 );
	assert.equal( state.last.length, 50 );
} );

// ### the selection follows its records #######################################

test( "a click on the third row selects Person 3", async ( ) => {
	await mountGrid( tp.page );

	await clickRow( 2 );

	const state = await selectionState( );
	assert.deepEqual( [ state.drawn, state.first, state.changes ], [ persons( 3 ), "Person 3", 1 ] );
} );

test( "sorted by sortCol: Person 3 is still selected, and no event", async ( ) => {
	await tp.page.evaluate( ( ) => window.selectionGrid.sortCol( "age", false ) );
	await sortedBy( 3, true );

	const state = await selectionState( );
	assert.deepEqual( [ state.selection, state.changes ], [ persons( 3 ), 1 ] );
} );

test( "sorted by a double click on a header: Person 3 still selected, no event, shown where it went", async ( ) => {
	await tp.page.dblclick( "#persons .col-header .cell[data-col=\"2\"] .title" );
	await sortedBy( 2, false );

	const state = await selectionState( );
	assert.deepEqual( [ state.drawn, state.first, state.changes ], [ persons( 3 ), "Person 3", 1 ] );
	assert.ok( state.visible, JSON.stringify( state ) );
} );

test( "reversed by a second double click: Person 3 still selected and shown", async ( ) => {
	await tp.page.dblclick( "#persons .col-header .cell[data-col=\"2\"] .title" );
	await sortedBy( 2, true );

	const state = await selectionState( );
	assert.deepEqual( [ state.drawn, state.changes ], [ persons( 3 ), 1 ] );
	assert.ok( state.visible, JSON.stringify( state ) );
} );

test( "the arrow down selects the row under the one of Person 3", async ( ) => {
	const before = await selectionState( );

	await tp.page.keyboard.press( "ArrowDown" );

	const state = await selectionState( );
	assert.deepEqual( [ state.index, state.changes ], [ before.index + 1, 2 ] );
} );

test( "a record that is not selected is deleted: the selection stays", async ( ) => {
	const before = await selectionState( );

	await tp.page.evaluate( ( name ) => {
		const store = window.selectionGrid.getView( ).getStore( );
		const other = store.find( rec => rec.name !== name );
		store.delete( other.id );
	}, before.first );

	const state = await selectionState( );
	assert.deepEqual( [ state.first, state.rows, state.changes ], [ before.first, 49, 2 ] );
} );

test( "the selected record is deleted: nothing is selected, with an event", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const grid = window.selectionGrid;
		grid.getView( ).getStore( ).delete( grid.getFirstSel( ).id );
	} );

	const state = await selectionState( );
	assert.deepEqual( [ state.selection, state.drawn, state.changes ], [ null, [ ], 3 ] );
} );

test( "a filter that keeps the selected record: it stays selected, no event", async ( ) => {
	await clickRow( 0 );

	await tp.page.evaluate( ( ) => {
		const city = window.selectionGrid.getFirstSel( ).city;
		window.selectionGrid.getView( ).filter( { op: "=", field: "city", value: city } );
	} );

	const state = await selectionState( );
	assert.ok( state.first !== null, JSON.stringify( state ) );
	assert.deepEqual( [ state.drawn, state.changes ], [ [ state.first ], 4 ] );
} );

test( "a filter that hides the selected record: nothing is selected, with an event", async ( ) => {
	// a city of the fixtures other than the one of the selected record
	await tp.page.evaluate( ( ) => {
		const city = window.selectionGrid.getFirstSel( ).city;
		const elsewhere = city === "Lyon" ? "Torino" : "Lyon";
		window.selectionGrid.getView( ).filter( { op: "=", field: "city", value: elsewhere } );
	} );

	const state = await selectionState( );
	assert.deepEqual( [ state.selection, state.drawn, state.changes ], [ null, [ ], 5 ] );
} );

test( "alone in the view, a record stays selected", async ( ) => {
	await clickRow( 1 );
	const clicked = await selectionState( );

	await tp.page.evaluate( ( name ) => window.selectionGrid.getView( ).filter( { op: "=", field: "name", value: name } ), clicked.first );

	const state = await selectionState( );
	assert.ok( state.first !== null, JSON.stringify( state ) );
	assert.deepEqual( [ state.rows, state.changes ], [ 1, 6 ] );
} );

test( "a click under the rows: nothing is selected, with an event", async ( ) => {
	// one row left: there is room under it
	const view = await tp.page.locator( "#persons .x4viewport" ).boundingBox( );
	await tp.page.mouse.click( view.x + view.width / 2, view.y + view.height - 10 );

	const state = await selectionState( );
	assert.deepEqual( [ state.selection, state.changes ], [ null, 7 ] );
} );
