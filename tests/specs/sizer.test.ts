/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file sizer.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The sizers (CSizer, HSizer): the sizer of a HSplitBox sizes the panel beside it and fires
 * resize; the sizer of a column of a grid: 16px at least, a pointercancel ends its drag, a double
 * click makes the column flex again, without sorting it.
 * The grids: a Gridview and a Spreadsheet of the 50 persons, the columns # (fixed, 60px), Name
 * (200px, flex 1), City (150px, flex 2), Age (80px, not flex). Each group of tests mounts its own
 * components; the tests of the double click follow each other on the same grid.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Component } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		sizers: {
			mountSplit( ): void;							// a HSplitBox #split: a flex panel, then #split-right (150px)
			mountGrid( kind: "gridview" | "spreadsheet" ): void;	// one grid alone on the stage
			sizerOf( selector: string ): Component;			// the component of a sizer of the page
			events: number;									// the events counted on a sizer
		};
	}
}

/**
 * Puts on window the functions that mount the split box and the grids.
 */
async function prepareSizers( page: Page ) {
	await page.evaluate( ( ) => {
		const { DataStore, Gridview, HSplitBox, Panel, Spreadsheet, Store, componentFromDOM } = window.x4;
		const { PersonModel, makePersonData } = window.fixtures;

		const mountSplit = ( ) => {
			window.mount( new HSplitBox( { id: "split", height: 100, content: [
				new Panel( { title: "left", flex: true } ),
				new Panel( { id: "split-right", title: "right", width: 150 } ),
			] } ) );
		};

		const makeGridview = ( ) => {
			return new Gridview( {
				flex: 1,
				store: new DataStore( { model: new PersonModel( ), data: makePersonData( ) } ),
				columns: [
					{ id: "id", title: "#", width: 60, fixed: true, sortable: false },
					{ id: "name", title: "Name", width: 200, flex: 1 },
					{ id: "city", title: "City", width: 150, flex: 2 },
					{ id: "age", title: "Age", width: 80, align: "right" },
				],
			} );
		};

		// the same columns: the id of a column is its number in the store
		const makeSpreadsheet = ( ) => {
			const store = new Store( );
			const persons = makePersonData( );

			store.lock( );
			persons.forEach( ( person, row ) => {
				store.setData( row, 0, person.id );
				store.setData( row, 1, person.name );
				store.setData( row, 2, person.city );
				store.setData( row, 3, person.age );
			} );
			store.setMaxRowCount( persons.length );
			store.unlock( );

			return new Spreadsheet( {
				flex: 1,
				store,
				columns: [
					{ id: 0, title: "#", width: 60, fixed: true },
					{ id: 1, title: "Name", width: 200, flex: 1 },
					{ id: 2, title: "City", width: 150, flex: 2 },
					{ id: 3, title: "Age", width: 80, align: "right" },
				],
			} );
		};

		const mountGrid = ( kind: "gridview" | "spreadsheet" ) => {
			if( kind == "gridview" ) {
				window.mount( makeGridview( ) );
			}
			else {
				window.mount( makeSpreadsheet( ) );
			}
		};

		const sizerOf = ( selector: string ) => componentFromDOM( document.querySelector( selector ) );

		window.sizers = { mountSplit, mountGrid, sizerOf, events: 0 };
	} );
}

const tp = usePage( { setup: prepareSizers } );

/**
 * Mounts a grid alone, once its rows are drawn.
 */
async function mountGrid( kind: "gridview" | "spreadsheet" ) {
	await tp.page.evaluate( ( kind ) => window.sizers.mountGrid( kind ), kind );
	await tp.page.waitForSelector( `.x4${kind} .body .row` );
}

/**
 * Drags from the center of a box by dx, in a few steps, the button held.
 */
async function dragBy( box: { x: number, y: number, width: number, height: number }, dx: number, steps: number ) {
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;

	await tp.page.mouse.move( x, y );
	await tp.page.mouse.down( );
	await tp.page.mouse.move( x + dx, y, { steps } );
	await tp.page.mouse.up( );
}

/**
 * The width of the header cell of the second column sizer of the grid (Name).
 */
async function nameHeaderWidth( ) {
	return tp.page.evaluate( ( ) => {
		const sizer = document.querySelectorAll( ".x4gridview .x4csizer" )[1];
		return Math.round( sizer.parentElement.getBoundingClientRect( ).width );
	} );
}

// ### HSplitBox and the min width of a column ################################

test( "a HSplitBox: its sizer (hsize-next) sizes the second panel and fires resize", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.sizers.mountSplit( );
		window.sizers.events = 0;
		window.sizers.sizerOf( "#split .x4hsizer" ).on( "resize", ( ) => {
			window.sizers.events++;
		} );
	} );

	const rightWidth = ( ) => tp.page.evaluate( ( ) => Math.round( document.getElementById( "split-right" ).getBoundingClientRect( ).width ) );
	const before = await rightWidth( );

	const sizer = await tp.page.locator( "#split .x4hsizer" ).boundingBox( );
	await dragBy( sizer, -50, 5 );

	const after = await rightWidth( );
	const resizes = await tp.page.evaluate( ( ) => window.sizers.events );

	assert.ok( after > before + 40, `${before} → ${after}px` );
	assert.ok( resizes > 0, "no resize" );
} );

test( "a column of a Gridview dragged 400px to the left: 16px wide (the min-width of a cell), its body cells too", async ( ) => {
	await mountGrid( "gridview" );

	const sizer = await tp.page.locator( ".x4gridview .x4csizer" ).nth( 1 ).boundingBox( );
	await dragBy( sizer, -400, 8 );

	const widths = await tp.page.evaluate( ( ) => {
		const cell = document.querySelectorAll( ".x4gridview .x4csizer" )[1].parentElement;
		const bodyCell = document.querySelector( `.x4gridview .body [data-col="${cell.dataset.col}"]` );

		let body = -1;
		if( bodyCell ) {
			body = Math.round( bodyCell.getBoundingClientRect( ).width );
		}

		return { header: Math.round( cell.getBoundingClientRect( ).width ), body, style: cell.style.width };
	} );

	assert.deepEqual( widths, { header: 16, body: 16, style: "16px" } );
} );

test( "a pointerdown then a pointercancel: stop fired, the moves without a button after it do not size the column", async ( ) => {
	await mountGrid( "gridview" );

	// the sizer of Name, given an id for the locator
	await tp.page.evaluate( ( ) => {
		document.querySelectorAll( ".x4gridview .x4csizer" )[1].id = "col-sizer";

		window.sizers.events = 0;
		window.sizers.sizerOf( "#col-sizer" ).on( "stop", ( ) => {
			window.sizers.events++;
		} );
	} );

	const sizer = tp.page.locator( "#col-sizer" );
	const box = await sizer.boundingBox( );
	const before = await nameHeaderWidth( );

	// no pointerup: the browser took the pointer
	await sizer.dispatchEvent( "pointerdown", { pointerId: 1, pageX: box.x + 2, pageY: box.y + 5, bubbles: true } );
	await sizer.dispatchEvent( "pointercancel", { pointerId: 1, bubbles: true } );

	await tp.page.mouse.move( box.x + 2, box.y + 5 );
	await tp.page.mouse.move( box.x - 60, box.y + 5, { steps: 3 } );
	await tp.page.mouse.move( box.x + 2, box.y + 5 );

	const after = await nameHeaderWidth( );
	const stops = await tp.page.evaluate( ( ) => window.sizers.events );

	assert.equal( stops, 1 );
	assert.equal( after, before );
} );

// ### A double click on the sizer of a column ################################

/**
 * The widths of the columns Name, City and Age of a grid, of its body and of its viewport, and
 * the count of its sorted columns.
 */
async function measure( kind: "gridview" | "spreadsheet" ) {
	// the sort of a column waits 50 ms: one would be seen
	await tp.page.waitForTimeout( 300 );

	return tp.page.evaluate( ( kind ) => {
		const grid = document.querySelector( `.x4${kind}` );
		const widthOf = ( el: Element ) => Math.round( el.getBoundingClientRect( ).width );

		const cells = [ ...grid.querySelectorAll<HTMLElement>( ".col-header:not(.fixed) .cell" ) ];
		const header = Object.fromEntries( cells.map( cell => [ cell.dataset.col, widthOf( cell ) ] ) );

		return {
			name: header[1],
			city: header[2],
			age: header[3],
			body: widthOf( grid.querySelector( ".body" ) ),
			sorted: grid.querySelectorAll( ".col-header .cell.sorted" ).length,
		};
	}, kind );
}

type Widths = Awaited<ReturnType<typeof measure>>;

/**
 * The body as wide as its columns (each width is rounded by itself: 1px between them is the
 * rounding), and no column sorted.
 */
function assertConsistent( widths: Widths ) {
	const columns = widths.name + widths.city + widths.age;
	assert.ok( Math.abs( widths.body - columns ) <= 1, `body ${widths.body}, columns ${columns}` );
	assert.equal( widths.sorted, 0, "a column was sorted" );
}

/**
 * Double clicks on the sizer of a column of a grid.
 */
async function doubleClickSizer( kind: "gridview" | "spreadsheet", col: number ) {
	const box = await tp.page.locator( `.x4${kind} .col-header .cell[data-col="${col}"] .x4csizer` ).boundingBox( );
	await tp.page.mouse.dblclick( box.x + box.width / 2, box.y + box.height / 2 );
}

for( const kind of [ "gridview", "spreadsheet" ] as const ) {

	// the widths at the start, Name and City flex: the tests of this grid compare with them
	let start: Widths = null;

	// the widths after the double click on Name
	let back: Widths = null;

	test( `${kind}: the sizer of a flex column dragged 150px wider: that width, not flex`, async ( ) => {
		await tp.page.setViewportSize( { width: 1000, height: 600 } );
		await mountGrid( kind );
		start = await measure( kind );

		const box = await tp.page.locator( `.x4${kind} .col-header .cell[data-col="1"] .x4csizer` ).boundingBox( );
		await dragBy( box, 150, 5 );
		const dragged = await measure( kind );

		assertConsistent( start );
		assertConsistent( dragged );
		assert.equal( dragged.name, start.name + 150 );
	} );

	test( `${kind}: a double click on its sizer makes it flex again, its share given back`, async ( ) => {
		await doubleClickSizer( kind, 1 );
		back = await measure( kind );

		assertConsistent( back );
		assert.equal( back.name, start.name );
		assert.equal( back.city, start.city );
	} );

	test( `${kind}: a second double click changes nothing, the column stays flex: it follows the window`, async ( ) => {
		await doubleClickSizer( kind, 1 );
		const again = await measure( kind );

		// frozen by the second double click, it would keep its width
		await tp.page.setViewportSize( { width: 1100, height: 600 } );
		const wider = await measure( kind );
		await tp.page.setViewportSize( { width: 1000, height: 600 } );

		assertConsistent( again );
		assertConsistent( wider );
		assert.equal( again.name, back.name );
		assert.equal( again.city, back.city );
		assert.ok( wider.name > back.name, `${back.name} → ${wider.name}px` );
	} );

	test( `${kind}: a double click on the sizer of a column that is not flex makes it flex`, async ( ) => {
		await doubleClickSizer( kind, 3 );
		const age = await measure( kind );

		assertConsistent( age );
		assert.ok( age.age > start.age, `${start.age} → ${age.age}px` );
	} );
}
