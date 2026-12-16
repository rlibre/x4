/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gridview-life.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Gridview and its store over its life: out of the document and back, a store it does not show
 * anymore, setStore on a grid shown, selectItem before it is shown, in a DockingView whose layout
 * changes.
 * The grid of the persons of the fixtures (multisel): # fixed, Name, City, Age; 500 px high. Its redraws are counted by what they do: its rows put again in
 * the page (one call of an observer of its elements per redraw). Each group of tests starts on a
 * new one, then its tests follow each other on it; the last ones put other components on the
 * stage.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DataStore, DockingView, Gridview } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		lifeGrid: Gridview;			// the grid of the persons of the group of tests
		lifeCounts: {
			redraws: number;		// the redraws of the grid
			changes: number;		// its selectionChange
			dblclicks: number;		// its dblClick
		};
		lifeParent: Node;			// the place of the grid while it is out of the document
		lifeStores: { shown: DataStore, other: DataStore };	// the store the grid shows, the one it showed before
		lifeDock: DockingView;		// the DockingView of the grid and of a label
		lifeDockGrid: Gridview;		// the grid of the DockingView
		lifeFirstName: string;		// the name of the first record of the grid of the DockingView
	}
}

/**
 * Puts a new grid of the persons on the stage, its redraws and its events counted from zero.
 */
async function mountGrid( page: Page ) {
	await page.evaluate( ( ) => {
		const counts = { redraws: 0, changes: 0, dblclicks: 0 };

		const grid = window.fixtures.makePersonGrid( { multisel: true } );

		grid.on( "selectionChange", ( ) => {
			counts.changes++;
		} );

		grid.on( "dblClick", ( ) => {
			counts.dblclicks++;
		} );

		// a redraw is one task: one call of the observer
		new MutationObserver( ( ) => {
			counts.redraws++;
		} ).observe( grid.dom, { childList: true, subtree: true } );

		window.mount( grid );
		window.lifeGrid = grid;
		window.lifeCounts = counts;
	} );

	await page.waitForSelector( "#persons .body .row" );
}

const tp = usePage( { setup: mountGrid } );

/**
 * What the grid shows: its rows drawn, the records of its view and of its store, the names
 * getSelection gives, its counts.
 */
async function gridState( ) {
	return tp.page.evaluate( ( ) => {
		const grid = window.lifeGrid;
		const selection = grid.getSelection( );

		return {
			drawn: document.querySelectorAll( "#persons .body .row" ).length,
			count: grid.getView( ).getCount( ),
			store: grid.getView( ).getStore( ).count,
			selection: selection ? selection.map( rec => rec.name ) : null,
			...window.lifeCounts,
		};
	} );
}

/**
 * The redraws of the grid that action causes, in the page.
 */
async function redrawsDuring( action: ( ) => void ) {
	const before = await tp.page.evaluate( ( ) => window.lifeCounts.redraws );

	// the redraws are counted over a while: none may come late
	await tp.page.evaluate( action );
	await tp.page.waitForTimeout( 300 );

	const after = await tp.page.evaluate( ( ) => window.lifeCounts.redraws );
	return after - before;
}

/**
 * Waits for the grid to take its removal from the document or its return: it learns them from an
 * observer of the document, then builds itself again.
 */
async function letItSettle( ) {
	await tp.page.waitForTimeout( 400 );
}

/**
 * What the grid of the DockingView shows: its rows drawn, whether it is shown, and whether a name
 * written in its first record is drawn (the name put back after).
 */
async function dockGridState( token: string ) {
	const shown = await tp.page.evaluate( ( ) => {
		const dom = window.lifeDockGrid.dom;
		return {
			rows: dom.querySelectorAll( ".body .row" ).length,
			shown: dom.isConnected && dom.getBoundingClientRect( ).height > 0,
		};
	} );

	// the grid follows its store: the name changed is drawn in its rows
	const follows = await tp.page.evaluate( ( name ) => {
		const store = window.lifeDockGrid.getView( ).getStore( );
		const first = store.getByIndex( 0 );
		window.lifeFirstName = first.name;

		const changed = store.update( { ...first, name } );
		const drawn = window.lifeDockGrid.dom.querySelector( ".body" ).textContent.includes( name );
		return changed && drawn;
	}, token );

	// the name put back
	await tp.page.evaluate( ( ) => {
		const store = window.lifeDockGrid.getView( ).getStore( );
		store.update( { ...store.getByIndex( 0 ), name: window.lifeFirstName } );
	} );

	return { ...shown, follows };
}

// ### out of the document and back ############################################

test( "a click on the third row selects Person 3", async ( ) => {
	await tp.page.click( "#persons .body .row[data-row=\"2\"]" );

	const state = await gridState( );
	assert.ok( state.drawn > 0, JSON.stringify( state ) );
	assert.deepEqual( state.selection, [ "Person 3" ] );
} );

test( "out of the document, the grid is not redrawn by its store", async ( ) => {
	// as the grid of a dialog that is closed
	await tp.page.evaluate( ( ) => {
		const dom = window.lifeGrid.dom;
		window.lifeParent = dom.parentNode;
		dom.remove( );
	} );

	await letItSettle( );

	// Person 3, the selected one, and Person 10
	const redraws = await redrawsDuring( ( ) => {
		const store = window.lifeGrid.getView( ).getStore( );
		store.delete( 3 );
		store.delete( 10 );
	} );

	assert.equal( redraws, 0 );
} );

test( "back in the document: the records of the moment; the record deleted left the selection, with an event", async ( ) => {
	// as when the dialog is opened again
	await tp.page.evaluate( ( ) => {
		window.lifeParent.appendChild( window.lifeGrid.dom );
	} );

	await letItSettle( );

	// the click of the first test fired one selectionChange
	const state = await gridState( );
	assert.ok( state.drawn > 0, JSON.stringify( state ) );
	assert.deepEqual( [ state.count, state.store ], [ 48, 48 ] );
	assert.deepEqual( [ state.selection, state.changes ], [ null, 2 ] );
} );

test( "back, the grid follows its store again: one redraw", async ( ) => {
	const redraws = await redrawsDuring( ( ) => {
		window.lifeGrid.getView( ).getStore( ).delete( 20 );
	} );

	const state = await gridState( );
	assert.equal( state.count, 47 );
	assert.equal( redraws, 1 );
} );

test( "one double click on a row: one dblClick", async ( ) => {
	await tp.page.dblclick( "#persons .body .row[data-row=\"1\"]" );

	const state = await gridState( );
	assert.equal( state.dblclicks, 1 );
} );

// ### a store it does not show anymore ########################################

test( "a store the grid does not show anymore does not redraw it", async ( ) => {
	await mountGrid( tp.page );

	// setStore redraws the grid itself: that redraw passes before the one counted
	await redrawsDuring( ( ) => {
		const grid = window.lifeGrid;
		const other = grid.getView( ).getStore( );
		const shown = window.fixtures.makePersons( );

		grid.setStore( shown );
		window.lifeStores = { shown, other };
	} );

	const redraws = await redrawsDuring( ( ) => {
		window.lifeStores.other.delete( 1 );
	} );

	assert.equal( redraws, 0 );
} );

test( "the store the grid shows redraws it once", async ( ) => {
	const redraws = await redrawsDuring( ( ) => {
		window.lifeStores.shown.delete( 2 );
	} );

	assert.equal( redraws, 1 );
} );

test( "the same store given again by setStore: still one redraw for a change", async ( ) => {
	await tp.page.evaluate( ( ) => {
		for( let i = 0; i < 5; i++ ) {
			window.lifeGrid.setStore( window.lifeStores.shown );
		}
	} );

	const redraws = await redrawsDuring( ( ) => {
		window.lifeStores.shown.delete( 3 );
	} );

	assert.equal( redraws, 1 );
} );

// ### setStore on a grid shown ################################################

test( "setStore on a grid shown: drawn at once; a selected id the new store lacks leaves, with an event", async ( ) => {
	await mountGrid( tp.page );

	const shown = await tp.page.evaluate( ( ) => {
		const { DataStore } = window.x4;
		const grid = window.lifeGrid;

		// the person 40 selected, the events counted from there
		grid.selectItem( 40 );
		window.lifeCounts.changes = 0;

		const data = [ 1, 2, 3 ].map( id => ( { id, name: "New " + id, city: "Lyon", age: 30 } ) );
		grid.setStore( new DataStore( { model: new window.fixtures.PersonModel( ), data } ) );

		// the cells of the column Name (data-col 1)
		const cells = [ ...document.querySelectorAll( "#persons .body .row .cell[data-col=\"1\"]" ) ];
		return { names: cells.map( cell => cell.textContent ), selection: grid.getSelection( ), changes: window.lifeCounts.changes };
	} );

	assert.deepEqual( shown, { names: [ "New 1", "New 2", "New 3" ], selection: null, changes: 1 } );
} );

test( "setStore( null ): no row, the empty message", async ( ) => {
	const shown = await tp.page.evaluate( ( ) => {
		window.lifeGrid.setStore( null );

		return {
			rows: document.querySelectorAll( "#persons .body .row" ).length,
			empty: document.querySelectorAll( "#persons .body .empty" ).length,
		};
	} );

	assert.deepEqual( shown, { rows: 0, empty: 1 } );
} );

// ### selectItem before it is shown ###########################################

test( "selectItem before the grid is shown: its row selected once it is", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { DataStore, Gridview } = window.x4;
		const data = [
			{ id: 1, name: "Ann", city: "Lyon", age: 30 },
			{ id: 2, name: "Bob", city: "Torino", age: 50 },
			{ id: 3, name: "Cid", city: "Lyon", age: 40 },
		];

		const grid = new Gridview( {
			id: "early-grid",
			width: 400,
			height: 160,
			store: new DataStore( { model: new window.fixtures.PersonModel( ), data } ),
			columns: [
				{ id: "name", title: "Name", width: 150 },
				{ id: "age", title: "Age", width: 100 },
			],
		} );

		// an error here fails the test
		grid.selectItem( 2, true );
		window.mount( grid );
	} );

	await tp.page.waitForSelector( "#early-grid .body .row" );

	const selected = await tp.page.evaluate( ( ) => {
		const rows = [ ...document.querySelectorAll( "#early-grid .row.selected" ) ];
		return rows.map( row => row.querySelector( ".cell" ).textContent );
	} );

	assert.deepEqual( selected, [ "Bob" ] );
} );

// ### in a DockingView ########################################################

test( "in a DockingView, as a tab: the grid draws its rows and follows its store", async ( ) => {
	// the grid and a label, two contents as tabs
	await tp.page.evaluate( ( ) => {
		const { DockingView, Gridview, Label } = window.x4;

		const grid = new Gridview( {
			flex: 1,
			store: window.fixtures.makePersons( ),
			columns: [
				{ id: "name", title: "Name", width: 200 },
				{ id: "age", title: "Age", width: 80 },
			],
		} );

		const dock = new DockingView( {
			id: "dock",
			style: { height: "400px" },
			panels: [
				{ id: "grid", title: "Grid", kind: "content", content: grid },
				{ id: "note", title: "Note", kind: "content", content: new Label( { text: "a note" } ) },
			],
			layout: {
				left: { size: 0, root: null },
				right: { size: 0, root: null },
				content: { type: "stack", size: 0, panels: [ "grid", "note" ], active: "grid" },
				floats: [],
				hidden: [],
			},
		} );

		window.mount( dock );
		window.lifeDock = dock;
		window.lifeDockGrid = grid;
	} );

	await letItSettle( );
	const state = await dockGridState( "Changed: in the document" );

	assert.ok( state.rows > 0, JSON.stringify( state ) );
	assert.ok( state.follows, JSON.stringify( state ) );
} );

test( "after resetLayout, the grid still draws its rows and follows its store", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.lifeDock.resetLayout( );
	} );

	await letItSettle( );
	const state = await dockGridState( "Changed: resetLayout" );

	assert.ok( state.rows > 0, JSON.stringify( state ) );
	assert.ok( state.follows, JSON.stringify( state ) );
} );

test( "after a click on the other tab and back, the grid still draws its rows and follows its store", async ( ) => {
	const tab = ( title: string ) => tp.page.locator( "#dock" ).getByText( title, { exact: true } ).first( );

	await tab( "Note" ).click( );
	await letItSettle( );

	await tab( "Grid" ).click( );
	await letItSettle( );

	const state = await dockGridState( "Changed: tab Grid" );
	assert.ok( state.rows > 0, JSON.stringify( state ) );
	assert.ok( state.follows, JSON.stringify( state ) );
} );
