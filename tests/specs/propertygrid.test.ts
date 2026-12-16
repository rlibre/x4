/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file propertygrid.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * PropertyGrid: its editors have no id; live, a callback at each key; setPropValue finds its
 * editors.
 * The grid #pgrid: "label" (a string, "Save", live), "count" (a number, 3, live), "on" (a
 * boolean, false); the label #pgrid-last shows the last callback. The tests follow each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { PropertyGrid } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		pgrid: PropertyGrid;		// the grid of the three properties
	}
}

/**
 * Puts the grid on the stage, in a box of its height, and the label of the last callback.
 */
async function mountGrid( page: Page ) {
	await page.evaluate( ( ) => {
		const { Label, PropertyGrid, VBox } = window.x4;
		const last = new Label( { id: "pgrid-last", text: "" } );

		const tell = ( name: string, value: any ) => {
			last.setText( `${name}: ${value}` );
		};

		// a property "label": a name that is also an id inside the components
		const grid = new PropertyGrid( { id: "pgrid", flex: true, groups: [ { title: "Props", items: [
			{ name: "label", type: "string", value: "Save", live: true, callback: tell },
			{ name: "count", type: "number", value: 3, live: true, callback: tell },
			{ name: "on", type: "boolean", value: false, callback: tell },
		] } ] } );

		// a PropertyGrid does not take the height it is given: a box of its height
		window.mount( [
			new VBox( { style: { height: "150px", overflow: "hidden" }, content: grid } ),
			last,
		] );

		window.pgrid = grid;
	} );
}

const tp = usePage( { setup: mountGrid } );

/**
 * The text of the last callback.
 */
async function lastCallback( ) {
	const text = await tp.page.locator( "#pgrid-last" ).textContent( );
	return text.trim( );
}

test( "its editors have no id: a property \"label\" is not #label", async ( ) => {
	const withId = await tp.page.evaluate( ( ) => document.querySelectorAll( "#pgrid .row [id]:is(input, select)" ).length );
	assert.equal( withId, 0 );
} );

test( "live on a text: a callback at each key", async ( ) => {
	const field = tp.page.locator( "#pgrid .row input[type=text]" ).first( );
	await field.click( );
	await field.press( "End" );

	await tp.page.keyboard.type( "d" );
	const first = await lastCallback( );
	await tp.page.keyboard.type( "!" );
	const second = await lastCallback( );

	assert.equal( first, "label: Saved" );
	assert.equal( second, "label: Saved!" );
} );

test( "live on a number: a callback at each key", async ( ) => {
	const field = tp.page.locator( "#pgrid .row input[type=number]" ).first( );
	await field.click( );
	await field.press( "End" );
	await tp.page.keyboard.type( "5" );

	assert.equal( await lastCallback( ), "count: 35" );
} );

test( "setPropValue finds its editors", async ( ) => {
	const shown = await tp.page.evaluate( ( ) => {
		window.pgrid.setPropValue( "label", "Open" );
		window.pgrid.setPropValue( "count", 7 );
		window.pgrid.setPropValue( "on", true );

		const rows = document.querySelectorAll( "#pgrid .row" );
		return [
			rows[0].querySelector( "input" ).value,
			rows[1].querySelector( "input" ).value,
			rows[2].querySelector( "input" ).checked,
		];
	} );

	assert.deepEqual( shown, [ "Open", "7", true ] );
} );
