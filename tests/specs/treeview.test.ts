/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file treeview.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Treeview: the line a click or a right click is on.
 * #tree, 140px high: a folder src, open, with main.ts (main) and x4.ts (x4), then readme.md
 * (readme). Its contextMenu shows a menu, as an application does. The tests follow each other on
 * the same tree.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		treeEvents: {
			last: string;				// the last click or contextMenu: "click: <id>", "contextMenu: <id>"
			prevented: boolean;			// the defaultPrevented of the last contextmenu of the document; null: none yet
		};
	}
}

/**
 * Puts the tree on the stage, once its lines are drawn; the contextmenu of the document read
 * after x4 handled it.
 */
async function mountTree( page: Page ) {
	await page.evaluate( ( ) => {
		const { Menu, Treeview } = window.x4;
		const events = { last: "", prevented: null as boolean };

		const tree = new Treeview( {
			id: "tree",
			items: [
				{ id: "src", text: "src", open: true, children: [ { id: "main", text: "main.ts" }, { id: "x4", text: "x4.ts" } ] },
				{ id: "readme", text: "readme.md" },
			],
			style: { height: "140px" },
			click: ( ev ) => {
				events.last = "click: " + ev.context;
			},
			contextMenu: ( ev ) => {
				events.last = "contextMenu: " + ev.context;
				new Menu( { items: [ { text: `Item: ${ev.context}` } ] } ).displayAt( ev.uievent.clientX, ev.uievent.clientY );
			},
		} );

		// on the document: after the handler of the tree
		document.addEventListener( "contextmenu", ( ev ) => {
			events.prevented = ev.defaultPrevented;
		} );

		window.mount( tree );
		window.treeEvents = events;
	} );

	await page.waitForSelector( "#tree .item" );
}

const tp = usePage( { setup: mountTree, viewport: { width: 1400, height: 900 } } );

/**
 * The last event of the tree, the texts of its lines selected.
 */
async function treeState( ) {
	return tp.page.evaluate( ( ) => {
		const lines = [ ...document.querySelectorAll( "#tree .item.selected" ) ];
		return {
			last: window.treeEvents.last,
			selected: lines.map( line => line.textContent.trim( ) ),
		};
	} );
}

/**
 * Clicks in the tree, under its last line.
 */
async function clickUnderTheLines( button: "left" | "right" ) {
	const box = await tp.page.locator( "#tree" ).boundingBox( );
	await tp.page.mouse.click( box.x + box.width / 2, box.y + box.height - 10, { button } );
}

test( "a click on a line: click with its id, the line selected", async ( ) => {
	await tp.page.click( "#tree .item:has-text('main.ts')" );

	const state = await treeState( );
	assert.deepEqual( state, { last: "click: main", selected: [ "main.ts" ] } );
} );

test( "a click on another line: click with its id, the selection goes to it", async ( ) => {
	await tp.page.click( "#tree .item:has-text('readme.md')" );

	const state = await treeState( );
	assert.deepEqual( state, { last: "click: readme", selected: [ "readme.md" ] } );
} );

test( "a click under the lines: no click, no line selected", async ( ) => {
	await clickUnderTheLines( "left" );

	const state = await treeState( );
	assert.deepEqual( state, { last: "click: readme", selected: [ ] } );
} );

test( "a right click on a line: the line selected, contextMenu with its id, no menu of the browser", async ( ) => {
	await tp.page.click( "#tree .item:has-text('x4.ts')", { button: "right" } );

	const state = await treeState( );
	const prevented = await tp.page.evaluate( ( ) => window.treeEvents.prevented );

	// the menu of the tree closed, for the test after
	await tp.page.keyboard.press( "Escape" );

	assert.deepEqual( state, { last: "contextMenu: x4", selected: [ "x4.ts" ] } );
	assert.equal( prevented, true );
} );

test( "a right click under the lines: contextMenu with null", async ( ) => {
	await clickUnderTheLines( "right" );

	const state = await treeState( );
	assert.equal( state.last, "contextMenu: null" );
} );
