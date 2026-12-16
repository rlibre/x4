/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file resized.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The event "resized": a Gridview shows the same thing whether it is given to the ancestors of
 * the node that changed size, or not (x4 keeps it on its node: unbubbleEvents).
 * The frame #frame: the Gridview of the 50 persons beside a box #spacer (200px). At each step
 * the window changes size, then the box: the size of the grid, the widths of its header cells
 * and of the cells of its first row are read. A run as x4 is, then a run with "resized" given
 * to the ancestors: the two give the same numbers.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		mountFrame( ): void;		// mounts a new frame: the grid, the box beside it
	}
}

/**
 * Puts on window the function that mounts the frame.
 */
async function prepareFrame( page: Page ) {
	await page.evaluate( ( ) => {
		const { DataStore, Gridview, HBox, Label, VBox } = window.x4;
		const { PersonModel, makePersonData } = window.fixtures;

		window.mountFrame = ( ) => {
			// a HBox centers its children: the grid stretched, it has no height of its own
			const grid = new Gridview( {
				flex: 1,
				stretch: true,
				multisel: true,
				store: new DataStore( { model: new PersonModel( ), data: makePersonData( ) } ),
				columns: [
					{ id: "id", title: "#", width: 60, fixed: true, sortable: false },
					{ id: "name", title: "Name", width: 200, flex: 1 },
					{ id: "city", title: "City", width: 150, flex: 2 },
					{ id: "age", title: "Age", width: 80, align: "right" },
				],
			} );

			const frame = new HBox( { id: "frame", flex: 1, content: [
				grid,
				new VBox( { id: "spacer", width: 200, content: new Label( { text: "a box beside the grid" } ) } ),
			] } );

			window.mount( frame );
		};
	} );
}

const tp = usePage( { setup: prepareFrame } );

/**
 * The size of the grid, the widths of its header cells and of the cells of its first row, its
 * count of rows.
 */
async function measure( ) {
	// the observers, then the redraw
	await tp.page.waitForTimeout( 400 );

	return tp.page.evaluate( ( ) => {
		const grid = document.querySelector( ".x4gridview" );
		const widthOf = ( el: Element ) => Math.round( el.getBoundingClientRect( ).width * 10 ) / 10;

		return {
			grid: widthOf( grid ),
			height: Math.round( grid.getBoundingClientRect( ).height ),
			header: [ ...grid.querySelectorAll( ".col-header .cell" ) ].map( widthOf ),
			row0: [ ...grid.querySelectorAll( ".row[data-row=\"0\"] .cell" ) ].map( widthOf ),
			rows: grid.querySelectorAll( ".row" ).length,
		};
	} );
}

/**
 * Sets the width of the box beside the grid.
 */
async function setSpacerWidth( width: string ) {
	await tp.page.evaluate( ( width ) => {
		document.getElementById( "spacer" ).style.width = width;
	}, width );
}

/**
 * Mounts a new frame in a window of 1000x600, then changes the window and the box: what the grid
 * shows at each step.
 */
async function runSteps( ) {
	await tp.page.setViewportSize( { width: 1000, height: 600 } );
	await tp.page.evaluate( ( ) => window.mountFrame( ) );
	await tp.page.waitForSelector( ".x4gridview .row" );

	const steps = [ ];
	steps.push( { name: "start 1000x600", ...await measure( ) } );

	await tp.page.setViewportSize( { width: 700, height: 400 } );
	steps.push( { name: "window 700x400", ...await measure( ) } );

	await tp.page.setViewportSize( { width: 1200, height: 800 } );
	steps.push( { name: "window 1200x800", ...await measure( ) } );

	await setSpacerWidth( "400px" );
	steps.push( { name: "box 400 wide", ...await measure( ) } );

	await setSpacerWidth( "100px" );
	steps.push( { name: "box 100 wide", ...await measure( ) } );

	return steps;
}

// what the grid showed in the run as x4 is
let asIs: Awaited<ReturnType<typeof runSteps>> = null;

test( "x4 as it is: the grid follows the window and the box beside it", async ( ) => {
	asIs = await runSteps( );

	// the window wider, then the box narrower: a wider grid each time
	const widths = asIs.map( step => step.grid );
	assert.ok( widths[2] > widths[1], JSON.stringify( widths ) );
	assert.ok( widths[4] > widths[3], JSON.stringify( widths ) );
} );

// last: it gives "resized" to the ancestors, then puts back the rule of x4
test( "\"resized\" given to the ancestors too: the grid shows the same thing at each step", async ( ) => {
	await tp.page.evaluate( ( ) => {
		Reflect.deleteProperty( window.x4.unbubbleEvents, "resized" );
	} );

	const up = await runSteps( );

	await tp.page.evaluate( ( ) => {
		window.x4.unbubbleEvents.resized = 2;
	} );

	assert.deepEqual( up, asIs );
} );
