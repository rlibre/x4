/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gridview-display.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Gridview, what it draws: the classes of the cells (cls, classifier, odd and even in the fixed
 * part), the flex columns, setColTitle, the empty view, the colours of the theme, the wheel,
 * getColumns and the renderers.
 * The grid of the persons of the fixtures: # fixed (the tens in the class tests-tens), Name and
 * City flex, Age with the class tests-age (bold); 500 px high. The tests follow each other on it; the last three use grids of their own.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { ConsoleMessage, Page } from "playwright";
import type { GridColumn, Gridview } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		displayGrid: Gridview;				// the grid of the persons
		displayColumns: GridColumn[];		// the columns given to the grid of getColumns, kept by the test
		displayColGrid: Gridview;			// the grid of getColumns
	}
}

/**
 * Puts the grid of the persons on the stage, with the rules of the classes of its cells.
 */
async function mountGrid( page: Page ) {
	await page.evaluate( ( ) => {
		const { Stylesheet } = window.x4;

		// the class of the column Age: its cells in bold; the tens of # in blue
		new Stylesheet( ).setRule( "tests-age", ".tests-age { font-weight: bold; }" );
		new Stylesheet( ).setRule( "tests-tens", ".tests-tens { color: blue; }" );

		// the columns of the persons, with these classes
		const columns = window.fixtures.makePersonColumns( );
		columns[0].classifier = ( v ) => v % 10 == 0 ? "tests-tens" : "";
		columns[3].cls = "tests-age";

		const grid = window.fixtures.makePersonGrid( { multisel: true, columns } );

		window.mount( grid );
		window.displayGrid = grid;
	} );

	await page.waitForSelector( "#persons .body .row" );
}

const tp = usePage( { setup: mountGrid } );

/**
 * The rows of the body and of the fixed part, whether the fixed part shows rows, the empty
 * messages.
 */
async function rowsShown( ) {
	return tp.page.evaluate( ( ) => {
		const grid = document.getElementById( "persons" );
		const header = grid.querySelector( ".row-header" );
		const fixedRows = header.querySelectorAll( ".row" ).length;

		return {
			body: grid.querySelectorAll( ".body .row" ).length,
			fixed: fixedRows,
			fixedShown: getComputedStyle( header ).display !== "none" && fixedRows > 0,
			empty: grid.querySelectorAll( ".body .empty" ).length,
		};
	} );
}

/**
 * The colours of the grid: its background, the background and the text of its header, the
 * background of a row and the text of its cells.
 */
async function colours( ) {
	return tp.page.evaluate( ( ) => {
		const grid = document.getElementById( "persons" );
		const styleOf = ( selector: string ) => getComputedStyle( grid.querySelector( selector ) );

		return {
			grid: getComputedStyle( grid ).backgroundColor,
			header: styleOf( ".col-header" ).backgroundColor,
			headerText: styleOf( ".col-header" ).color,
			row: styleOf( ".row:not(.selected)" ).backgroundColor,
			cellText: styleOf( ".row:not(.selected) .cell" ).color,
		};
	} );
}

/**
 * Reverses the ends of the scale of the theme on the page, as a dark theme does; off: the scale
 * of the theme back.
 */
async function setDarkScale( on: boolean ) {
	await tp.page.evaluate( ( dark ) => {
		const root = document.documentElement.style;
		root.setProperty( "--color-primary-a0", dark ? "#1e1e1e" : "" );
		root.setProperty( "--color-primary-a10", dark ? "#2c2c2c" : "" );
		root.setProperty( "--color-primary-a100", dark ? "#f0f0f0" : "" );
	}, on );
}

/**
 * The first row in view after one notch of the wheel at ( x, y ), the grid scrolled to its top
 * before.
 */
async function rowAfterNotch( x: number, y: number ): Promise<number> {
	// waits: the scroll of the browser, then the rows it brings drawn
	await tp.page.evaluate( ( ) => document.querySelector( "#persons .x4viewport" ).scrollTo( 0, 0 ) );
	await tp.page.waitForTimeout( 200 );

	await tp.page.mouse.move( x, y );
	await tp.page.mouse.wheel( 0, 100 );
	await tp.page.waitForTimeout( 300 );

	return tp.page.evaluate( ( ) => {
		const view = document.querySelector( "#persons .x4viewport" ).getBoundingClientRect( );
		const rows = [ ...document.querySelectorAll<HTMLElement>( "#persons .body .row" ) ];
		const top = rows.find( row => row.getBoundingClientRect( ).bottom > view.top + 2 );
		return parseInt( top.dataset.row );
	} );
}

/**
 * Where the wheel is turned: over the fixed column, over the scrolled part.
 */
async function wheelPoints( ) {
	const fixed = await tp.page.locator( "#persons .row-header .row .cell" ).first( ).boundingBox( );
	const body = await tp.page.locator( "#persons .body .row[data-row=\"1\"] .cell" ).first( ).boundingBox( );

	return {
		overFixed: { x: fixed.x + fixed.width / 2, y: fixed.y + fixed.height * 2.5 },
		overBody: { x: body.x + body.width / 2, y: body.y + body.height * 1.5 },
	};
}

test( "cls: each cell of its column has the class, no cell of another column, and its rule applies", async ( ) => {
	const marks = await tp.page.evaluate( ( ) => {
		const grid = document.getElementById( "persons" );

		// the rows of the part that scrolls: the fixed part has its own rows, without the column Age
		const rows = grid.querySelectorAll( ".body .row:has(.cell[data-col=\"3\"])" ).length;
		const marked = [ ...grid.querySelectorAll<HTMLElement>( ".body .row .tests-age" ) ];
		const columns = [ ...new Set( marked.map( cell => cell.dataset.col ) ) ];

		return { rows, marked: marked.length, columns, bold: getComputedStyle( marked[0] ).fontWeight };
	} );

	assert.ok( marks.rows > 0, JSON.stringify( marks ) );
	assert.equal( marks.marked, marks.rows );
	assert.deepEqual( marks.columns, [ "3" ] );
	assert.equal( marks.bold, "700" );
} );

test( "a fixed column: its classifier marks its cells; its rows are odd or even as those of the body", async ( ) => {
	const fixed = await tp.page.evaluate( ( ) => {
		const grid = document.getElementById( "persons" );

		// the cells of the fixed part: the class where the id is a multiple of 10, only there
		const cells = [ ...grid.querySelectorAll( ".row-header .cell" ) ];
		const wrong = cells.filter( cell => {
			const isTen = parseInt( cell.textContent ) % 10 == 0;
			return isTen !== cell.classList.contains( "tests-tens" );
		} );
		const tens = cells.filter( cell => cell.classList.contains( "tests-tens" ) );

		// odd or even: the class of a row, "" when it has none
		const parity = ( row: Element ) => {
			if( row.classList.contains( "odd" ) ) {
				return "odd";
			}

			return row.classList.contains( "even" ) ? "even" : "";
		};

		const fixedRows = [ ...grid.querySelectorAll<HTMLElement>( ".row-header .row" ) ];
		const unlike = fixedRows.filter( row => {
			const body = grid.querySelector( `.body .row[data-row="${row.dataset.row}"]` );
			return !body || parity( row ) === "" || parity( row ) !== parity( body );
		} );

		return { tens: tens.length, wrong: wrong.length, rows: fixedRows.length, unlike: unlike.length };
	} );

	assert.ok( fixed.tens > 0, JSON.stringify( fixed ) );
	assert.equal( fixed.wrong, 0 );
	assert.ok( fixed.rows > 0, JSON.stringify( fixed ) );
	assert.equal( fixed.unlike, 0 );
} );

test( "with a fixed column, the flex columns fill the width of the grid", async ( ) => {
	const spaceLeft = await tp.page.evaluate( ( ) => {
		const grid = document.getElementById( "persons" );
		const rightOf = ( cells: NodeListOf<Element> ) => {
			const rights = [ ...cells ].map( cell => Math.round( cell.getBoundingClientRect( ).right ) );
			return Math.max( ...rights );
		};

		// the right edge of the viewport, without its scroll bar
		const viewport = grid.querySelector( ".x4viewport" );
		const edge = Math.round( viewport.getBoundingClientRect( ).left ) + viewport.clientWidth;

		// where the last column ends, in the header and in the first row
		const header = rightOf( grid.querySelectorAll( ".col-header:not(.fixed) .cell" ) );
		const row = rightOf( grid.querySelector( ".body .row" ).querySelectorAll( ".cell" ) );

		return edge - Math.max( header, row );
	} );

	assert.equal( spaceLeft, 0 );
} );

test( "setColTitle on the fixed column: its header shows the new title", async ( ) => {
	await tp.page.evaluate( ( ) => window.displayGrid.setColTitle( "id", "N°" ) );

	const title = await tp.page.locator( "#persons .col-header.fixed .cell .title" ).first( ).textContent( );
	assert.equal( title, "N°" );
} );

test( "setColTitle on another column: its header shows the new title", async ( ) => {
	await tp.page.evaluate( ( ) => window.displayGrid.setColTitle( "name", "Who" ) );

	const title = await tp.page.locator( "#persons .col-header:not(.fixed) .cell .title" ).first( ).textContent( );
	assert.equal( title, "Who" );
} );

test( "a view filtered to nothing: the empty message, the fixed part emptied; the filter off, all back", async ( ) => {
	const before = await rowsShown( );

	await tp.page.evaluate( ( ) => window.displayGrid.getView( ).filter( { op: "empty-result" } ) );
	const emptied = await rowsShown( );

	await tp.page.evaluate( ( ) => window.displayGrid.getView( ).filter( ) );
	const back = await rowsShown( );

	assert.ok( before.fixed > 0, JSON.stringify( before ) );
	assert.equal( emptied.empty, 1 );
	assert.equal( emptied.fixedShown, false );
	assert.equal( back.body, before.body );
	assert.equal( back.fixed, before.fixed );
} );

test( "the colours of the theme: white backgrounds, black texts; a reversed scale, those of the scale", async ( ) => {
	const white = "rgb(255, 255, 255)";
	const black = "rgb(0, 0, 0)";

	const light = await colours( );

	await setDarkScale( true );
	const dark = await colours( );

	// the scale of the theme back, for the tests after
	await setDarkScale( false );
	const back = await colours( );

	// the rows are transparent: the background of the grid
	assert.deepEqual( [ light.grid, light.header, light.headerText, light.cellText ], [ white, white, black, black ] );
	assert.deepEqual( [ dark.grid, dark.header ], [ "rgb(30, 30, 30)", "rgb(30, 30, 30)" ] );
	assert.deepEqual( [ dark.headerText, dark.cellText ], [ "rgb(240, 240, 240)", "rgb(240, 240, 240)" ] );
	assert.deepEqual( back, light );
} );

test( "50 rows: the wheel over the fixed column scrolls, as over the rest", async ( ) => {
	const { overFixed, overBody } = await wheelPoints( );

	const body = await rowAfterNotch( overBody.x, overBody.y );
	const fixed = await rowAfterNotch( overFixed.x, overFixed.y );

	assert.ok( fixed >= 1 && fixed <= body + 2, `over the body: ${body}, over the fixed column: ${fixed}` );
} );

// last on the grid of the persons: it gives its store 300 records
test( "300 rows: one notch of the wheel is one row, over the scrolled part and over the fixed column", async ( ) => {
	const { overFixed, overBody } = await wheelPoints( );

	// over 200 rows, one pixel of the scroll bar is one row
	await tp.page.evaluate( ( ) => {
		const records = [];
		for( let id = 1; id <= 300; id++ ) {
			records.push( { id, name: "Person " + id, city: "Lyon", age: 20 + id % 40 } );
		}

		window.displayGrid.getView( ).getStore( ).setData( records );
	} );

	const body = await rowAfterNotch( overBody.x, overBody.y );
	const fixed = await rowAfterNotch( overFixed.x, overFixed.y );

	assert.deepEqual( { body, fixed }, { body: 1, fixed: 1 } );
} );

test( "the columns given stay the caller's: sortCol and setColTitle change the grid's own", async ( ) => {
	// a grid of 600 x 300, its columns kept by the test
	await tp.page.evaluate( ( ) => {
		const { DataStore, Gridview } = window.x4;
		const columns: GridColumn[] = [
			{ id: "name", title: "Name", width: 200, flex: 1 },
			{ id: "city", title: "City", width: 150 },
		];

		const data = [ 1, 2, 3 ].map( id => ( { id, name: "P" + id, city: "C" + id, age: 30 } ) );
		const store = new DataStore( { model: new window.fixtures.PersonModel( ), data } );
		const grid = new Gridview( { store, columns, style: { width: "600px", height: "300px" } } );

		window.mount( grid );
		window.displayColumns = columns;
		window.displayColGrid = grid;
	} );

	// sortCol sorts 50 ms later: done when the header shows it
	await tp.page.evaluate( ( ) => {
		window.displayColGrid.sortCol( "city", false );
		window.displayColGrid.setColTitle( "city", "Town" );
	} );
	await tp.page.waitForSelector( ".x4gridview .col-header .cell.sorted" );

	const caller = await tp.page.evaluate( ( ) => {
		const [ name, city ] = window.displayColumns;

		// sens is not a member of GridColumn: the grid would write it in a column it sorts
		const citySens = ( city as GridColumn & { sens?: string } ).sens ?? null;
		return { nameWidth: name.width, nameFlex: name.flex, cityWidth: city.width, citySens, cityTitle: city.title };
	} );

	assert.deepEqual( caller, { nameWidth: 200, nameFlex: 1, cityWidth: 150, citySens: null, cityTitle: "City" } );
} );

test( "getColumns gives copies of the columns as the grid holds them: computed widths, titles", async ( ) => {
	const held = await tp.page.evaluate( ( ) => {
		const columns = window.displayColGrid.getColumns( );
		const nameWidth = columns[0].width;

		// a width written in a copy does not reach the grid
		columns[0].width = 1;
		const apart = window.displayColGrid.getColumns( )[0].width !== 1;

		return { nameWidth, cityTitle: columns[1].title, apart };
	} );

	// the width of name computed by its flex
	assert.notEqual( held.nameWidth, 200 );
	assert.equal( held.cityTitle, "Town" );
	assert.ok( held.apart );
} );

test( "renderers: a column that is no field of the model is drawn by its own; a null field leaves its cell empty", async ( ) => {
	// what the console says while the grid is drawn: console.assert is not taken by the page
	const said: string[] = [];
	const listen = ( message: ConsoleMessage ) => {
		if( message.type( ) === "assert" ) {
			said.push( message.text( ) );
		}
	};

	tp.page.on( "console", listen );

	// "actions" is no field of the model; the city of Bob is null
	await tp.page.evaluate( ( ) => {
		const { Button, DataStore, Gridview, Label } = window.x4;
		const data = [
			{ id: 1, name: "Ann", city: "Lyon", age: 30 },
			{ id: 2, name: "Bob", city: null, age: 40 },
		];

		window.mount( new Gridview( {
			id: "actions-grid",
			width: 400,
			height: 160,
			store: new DataStore( { model: new window.fixtures.PersonModel( ), data } ),
			columns: [
				{ id: "name", title: "Name", width: 100 },
				{ id: "city", title: "City", width: 120, renderer: rec => new Label( { text: "city: " + rec.city } ) },
				{ id: "actions", title: "", width: 120, renderer: rec => new Button( { label: "Edit " + rec.id } ) },
			],
		} ) );
	} );

	await tp.page.waitForSelector( "#actions-grid .body .row" );
	tp.page.off( "console", listen );

	const cells = await tp.page.evaluate( ( ) => {
		const rows = [ ...document.querySelectorAll( "#actions-grid .body .row" ) ];
		return rows.map( row => {
			const rowCells = [ ...row.querySelectorAll( ".cell" ) ];
			return rowCells.map( cell => cell.textContent );
		} );
	} );

	assert.deepEqual( cells, [ [ "Ann", "city: Lyon", "Edit 1" ], [ "Bob", "", "Edit 2" ] ] );
	assert.deepEqual( said, [], "nothing said about a field the model does not have" );
} );
