/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file shortcuts.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Shortcuts: a shortcut of the application with the space bar (Ctrl+Space); a Shortcuts of its
 * own (Shift+Ctrl+Space, Ctrl+K); shortcutText; the shortcut of a view, the focus nowhere: it
 * answers while the view is shown, not while it is hidden.
 * The stage: tabs "lists" (the listbox #relist, its shortcut Delete) and "other".
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Tabs } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		keys: {
			spaces: number;		// the Ctrl+Space of the application
			hits: string[];		// the shortcuts of the Shortcuts of the test, in their order
			deletes: number;	// the Delete of the listbox
			tabs: Tabs;			// the tabs of the stage
		};
	}
}

/**
 * Adds the shortcut of the application, puts the tabs on the stage, the shortcut Delete on the
 * listbox.
 */
async function prepareShortcuts( page: Page ) {
	await page.evaluate( ( ) => {
		const { Application, Label, Listbox, Tabs } = window.x4;

		Application.instance( ).addShortcut( "Ctrl+Space", ( ) => {
			window.keys.spaces++;
		} );

		const list = new Listbox( {
			id: "relist",
			items: [ { id: "c1", text: "client 1" }, { id: "c2", text: "client 2" } ],
			style: { height: "90px" },
		} );

		list.addShortcut( "Delete", ( ) => {
			window.keys.deletes++;
		} );

		const tabs = new Tabs( { default: "lists", items: [
			{ name: "lists", title: "Lists", content: list },
			{ name: "other", title: "Other", content: new Label( { text: "another tab" } ) },
		] } );

		window.mount( tabs );
		window.keys = { spaces: 0, hits: [ ], deletes: 0, tabs };
	} );
}

const tp = usePage( { setup: prepareShortcuts } );

/**
 * Takes the focus off every element.
 */
async function focusNowhere( ) {
	await tp.page.evaluate( ( ) => {
		( document.activeElement as HTMLElement ).blur( );
	} );
}

/**
 * Shows a tab of the stage.
 */
async function selectTab( name: string ) {
	await tp.page.evaluate( ( name ) => {
		window.keys.tabs.selectTab( name );
	}, name );
}

test( "a shortcut of the application with the space bar: Ctrl+Space twice, counted twice", async ( ) => {
	await tp.page.mouse.click( 600, 400 );
	await tp.page.keyboard.press( "Control+Space" );
	await tp.page.keyboard.press( "Control+Space" );

	const spaces = await tp.page.evaluate( ( ) => window.keys.spaces );
	assert.equal( spaces, 2 );
} );

test( "a Shortcuts of its own: Shift+Ctrl+Space, then Ctrl+K", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const shortcuts = new window.x4.Shortcuts( );
		shortcuts.add( "Shift+Ctrl+Space", ( ) => window.keys.hits.push( "Shift+Ctrl+Space" ) );
		shortcuts.add( "Ctrl+K", ( ) => window.keys.hits.push( "Ctrl+K" ) );

		document.addEventListener( "keydown", ( ev ) => {
			shortcuts.handle( ev );
		} );
	} );

	await tp.page.keyboard.press( "Shift+Control+Space" );
	await tp.page.keyboard.press( "Control+k" );

	const hits = await tp.page.evaluate( ( ) => window.keys.hits );
	assert.deepEqual( hits, [ "Shift+Ctrl+Space", "Ctrl+K" ] );
} );

test( "shortcutText( \"Ctrl+Space\" ): \"Ctrl+Space\"", async ( ) => {
	const text = await tp.page.evaluate( ( ) => window.x4.shortcutText( "Ctrl+Space" ) );
	assert.equal( text, "Ctrl+Space" );
} );

test( "the shortcut of a view, the focus nowhere: it answers while the view is shown, not while it is hidden", async ( ) => {
	// the view becomes the active one
	await tp.page.locator( "#relist" ).focus( );
	await focusNowhere( );
	await tp.page.keyboard.press( "Delete" );
	const shown = await tp.page.evaluate( ( ) => window.keys.deletes );

	await selectTab( "other" );
	await focusNowhere( );
	await tp.page.keyboard.press( "Delete" );
	const hidden = await tp.page.evaluate( ( ) => window.keys.deletes );

	await selectTab( "lists" );
	await focusNowhere( );
	await tp.page.keyboard.press( "Delete" );
	const back = await tp.page.evaluate( ( ) => window.keys.deletes );

	assert.deepEqual( [ shown, hidden, back ], [ 1, 1, 2 ] );
} );
