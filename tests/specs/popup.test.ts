/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file popup.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Popup autoClose: a press outside the popups closes the newest group first, then the others at
 * the next presses; a press in a popup closes the groups opened over it, not its own.
 * The cases: a popup and a menu over it (#the-popup, #the-menu); a popup with its own context
 * menu and a ColorInput; a menu and its sub menu (the same group). Each test closes what it
 * opened by a press outside, at (950, 520): the empty stage.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		popups: {
			openPopupAndMenu( ): void;		// a popup (autoClose), then a menu over it: two groups
			openWithContextMenu( ): void;	// a popup (autoClose) with a ColorInput, its context menu on a right click
			openSubmenus( ): void;			// a menu whose items open sub menus
		};
	}
}

/**
 * Puts on window the functions that open the popups of the tests.
 */
async function preparePopups( page: Page ) {
	await page.evaluate( ( ) => {
		const { ColorInput, Label, Menu, Popup, VBox } = window.x4;
		const items = [ { text: "One" }, { text: "Two" } ];

		const openPopupAndMenu = ( ) => {
			const popup = new Popup( { autoClose: true, content: new Label( { text: "a popup" } ) } );
			popup.dom.id = "the-popup";
			popup.displayAt( 400, 100 );

			const menu = new Menu( { items: [ { text: "one" }, { text: "two" } ] } );
			menu.dom.id = "the-menu";
			menu.displayAt( 420, 140 );
		};

		// a Popup has no background of its own
		const openWithContextMenu = ( ) => {
			const popup = new Popup( {
				autoClose: true,
				style: { padding: "12px", width: "240px", background: "white", border: "1px solid #999" },
				content: new VBox( { content: [
					new Label( { text: "A popup" } ),
					new Label( { text: "Right click in it: its context menu" } ),
					new ColorInput( { color: "#8ad0f5", picker: true } ),
				] } ),
			} );

			popup.addDOMEvent( "contextmenu", ( ev ) => {
				ev.preventDefault( );
				new Menu( { items } ).displayAt( ev.clientX, ev.clientY );
			} );

			popup.displayAt( 300, 100 );
		};

		const openSubmenus = ( ) => {
			const sub = ( ) => new Menu( { items: [ { text: "First" }, { text: "Second" } ] } );
			const menu = new Menu( { items: [
				{ text: "New", menu: sub( ) },
				{ text: "Open a recent file", menu: sub( ) },
				{ text: "A plain item" },
			] } );

			menu.displayAt( 100, 100 );
		};

		window.popups = { openPopupAndMenu, openWithContextMenu, openSubmenus };
	} );
}

const tp = usePage( { setup: preparePopups } );

/**
 * Whether #the-popup and #the-menu are in the page.
 */
async function popupAndMenu( ) {
	return tp.page.evaluate( ( ) => ( {
		popup: !!document.getElementById( "the-popup" ),
		menu: !!document.getElementById( "the-menu" ),
	} ) );
}

/**
 * The popups shown: the menus, the color pickers, the others.
 */
async function popupCounts( ) {
	return tp.page.evaluate( ( ) => ( {
		menus: document.querySelectorAll( ".x4menu" ).length,
		pickers: document.querySelectorAll( ".x4colorinput-popup" ).length,
		popups: document.querySelectorAll( ".x4popup:not(.x4menu):not(.x4colorinput-popup)" ).length,
	} ) );
}

/**
 * A press on the empty stage, outside every popup.
 */
async function pressOutside( ) {
	await tp.page.mouse.click( 950, 520 );
}

test( "a press outside closes the newest group, a second one the group under it", async ( ) => {
	await tp.page.evaluate( ( ) => window.popups.openPopupAndMenu( ) );
	const opened = await popupAndMenu( );

	await tp.page.mouse.click( 950, 500 );
	const first = await popupAndMenu( );

	await pressOutside( );
	const second = await popupAndMenu( );

	assert.deepEqual( opened, { popup: true, menu: true } );
	assert.deepEqual( first, { popup: true, menu: false } );
	assert.deepEqual( second, { popup: false, menu: false } );
} );

test( "a press in a popup closes the menu over it, the popup stays", async ( ) => {
	await tp.page.evaluate( ( ) => window.popups.openPopupAndMenu( ) );

	const box = await tp.page.locator( "#the-popup" ).boundingBox( );
	await tp.page.mouse.click( box.x + 10, box.y + box.height / 2 );
	const inside = await popupAndMenu( );

	await pressOutside( );

	assert.deepEqual( inside, { popup: true, menu: false } );
} );

test( "a popup and its context menu: a click on its swatch closes the menu, opens the picker; a press elsewhere in the popup closes the picker", async ( ) => {
	await tp.page.evaluate( ( ) => window.popups.openWithContextMenu( ) );

	// the context menu, by a right click near the bottom right corner of the popup
	const popup = tp.page.locator( ".x4popup:not(.x4menu)" ).first( );
	const box = await popup.boundingBox( );
	await tp.page.mouse.click( box.x + box.width - 10, box.y + box.height - 6, { button: "right" } );
	const withMenu = await popupCounts( );

	await popup.locator( ".x4colorinput .picker" ).click( );
	await tp.page.waitForSelector( ".x4colorinput-popup" );
	const withPicker = await popupCounts( );

	await tp.page.getByText( "A popup", { exact: true } ).click( );
	const elsewhere = await popupCounts( );

	await pressOutside( );

	assert.deepEqual( withMenu, { menus: 1, pickers: 0, popups: 1 } );
	assert.deepEqual( withPicker, { menus: 0, pickers: 1, popups: 1 } );
	assert.deepEqual( elsewhere, { menus: 0, pickers: 0, popups: 1 } );
} );

test( "a menu and its sub menu: a press in the menu keeps the sub menu (the same group), a press outside closes both", async ( ) => {
	await tp.page.evaluate( ( ) => window.popups.openSubmenus( ) );

	// the sub menu opens after a delay of the item
	const item = await tp.page.locator( ".x4menu .x4cmenuitem", { hasText: "New" } ).boundingBox( );
	await tp.page.mouse.move( item.x + 20, item.y + item.height / 2 );
	await tp.page.waitForFunction( ( ) => document.querySelectorAll( ".x4menu" ).length == 2 );

	// a press on the padding of the menu, then the same delay: the sub menu is still there
	const menu = await tp.page.locator( ".x4menu" ).first( ).boundingBox( );
	await tp.page.mouse.click( menu.x + 20, menu.y + 3 );
	await tp.page.waitForTimeout( 600 );
	const inMenu = await popupCounts( );

	await pressOutside( );
	const outside = await popupCounts( );

	assert.equal( inMenu.menus, 2 );
	assert.equal( outside.menus, 0 );
} );
