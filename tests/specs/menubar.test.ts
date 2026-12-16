/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file menubar.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * MenuBar: a click opens the menu of a title under it, a second one closes it; while a menu is
 * open, the mouse on another title opens that one; an item or a press outside closes it; a title
 * disabled opens nothing; a tap on another title opens that one; the menus given by a function
 * are built at each opening.
 * The bar #menubar: File, Edit, View (built by functions: Save disabled until #menubar-modify is
 * clicked, Undo with the count of the changes, the checks of View), Tools (disabled), Help (an
 * icon). The label #menubar-info: the last command. The tests follow each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the bar on the stage, the button Modify and the label of the commands under it.
 */
async function mountMenuBar( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, HBox, Label, Menu, MenuBar, VBox } = window.x4;
		const help = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="currentColor"/></svg>`;
		const info = new Label( { id: "menubar-info", text: "command: -" } );
		const state = { modified: false, changes: 0, wrap: true, numbers: false };

		const run = ( name: string ) => {
			return ( ) => {
				info.setText( "command: " + name );
			};
		};

		const bar = new MenuBar( { id: "menubar", items: [
			{ text: "File", items: ( ) => [
				{ text: "New", shortcut: "Mod+N", click: run( "New" ) },
				{ text: "Open…", shortcut: "Mod+O", click: run( "Open" ) },
				{ text: "Open recent", menu: new Menu( { items: [ { text: "notes.md", click: run( "notes.md" ) } ] } ) },
				"-",
				{ text: "Save", shortcut: "Mod+S", disabled: !state.modified, click: ( ) => {
					state.modified = false;
					info.setText( "command: Save" );
				} },
				{ text: "Save as…", shortcut: "Shift+Mod+S", click: run( "Save as" ) },
			] },
			{ text: "Edit", items: ( ) => [
				{ text: state.changes ? `Undo (${state.changes} changes)` : "Undo", shortcut: "Mod+Z", disabled: !state.changes, click: ( ) => {
					state.changes--;
					info.setText( "command: Undo" );
				} },
				"-",
				{ text: "Cut", shortcut: "Mod+X", click: run( "Cut" ) },
				{ text: "Copy", shortcut: "Mod+C", click: run( "Copy" ) },
			] },
			{ text: "View", items: ( ) => [
				{ text: "Word wrap", checked: state.wrap, click: ( ) => {
					state.wrap = !state.wrap;
				} },
				{ text: "Line numbers", checked: state.numbers, click: ( ) => {
					state.numbers = !state.numbers;
				} },
			] },
			{ text: "Tools", disabled: true, items: [ { text: "Never shown" } ] },
			{ text: "Help", icon: help, items: [ { text: "About", click: run( "About" ) } ] },
		] } );

		const modify = new Button( { id: "menubar-modify", label: "Modify", click: ( ) => {
			state.modified = true;
			state.changes++;
		} } );

		window.mount( new VBox( { content: [ bar, new HBox( { content: [ modify, info ] } ) ] } ) );
	} );
}

// the page of the mouse, and the one of a finger
const tp = usePage( { setup: mountMenuBar } );
const touch = usePage( { setup: mountMenuBar, hasTouch: true } );

/**
 * A title of the bar.
 */
function title( text: string ) {
	return tp.page.locator( "#menubar .x4cmenubaritem", { hasText: text } );
}

/**
 * An item of the menu shown.
 */
function item( text: string ) {
	return tp.page.locator( ".x4menu .x4cmenuitem", { hasText: text } );
}

/**
 * What is shown: the menus open, the titles opened, the items of the menus ("(disabled)" after
 * a disabled one), the label of the commands.
 */
async function barState( ) {
	return tp.page.evaluate( ( ) => {
		const opened = [ ...document.querySelectorAll( "#menubar .x4cmenubaritem.opened" ) ];
		const items = [ ...document.querySelectorAll( ".x4menu .x4cmenuitem" ) ];

		const itemText = ( el: Element ) => {
			const text = el.querySelector( "#text" ).textContent;
			if( el.hasAttribute( "disabled" ) ) {
				return text + " (disabled)";
			}

			return text;
		};

		return {
			menus: document.querySelectorAll( ".x4menu" ).length,
			opened: opened.map( el => el.textContent ).join( "," ),
			items: items.map( itemText ),
			info: document.getElementById( "menubar-info" ).textContent,
		};
	} );
}

/**
 * A press on the empty stage, outside the bar and the menus.
 */
async function pressOutside( ) {
	await tp.page.mouse.click( 700, 500 );
}

test( "a click on File: its menu under it, the title opened, Save disabled", async ( ) => {
	await title( "File" ).click( );

	const state = await barState( );
	const titleBox = await title( "File" ).boundingBox( );
	const menuBox = await tp.page.locator( ".x4menu" ).boundingBox( );

	assert.equal( state.menus, 1 );
	assert.equal( state.opened, "File" );
	assert.equal( state.items[0], "New" );
	assert.ok( state.items.includes( "Save (disabled)" ), state.items.join( "," ) );
	assert.ok( Math.abs( menuBox.y - ( titleBox.y + titleBox.height ) ) <= 1, `menu at ${menuBox.y}` );
	assert.ok( Math.abs( menuBox.x - titleBox.x ) <= 1, `menu at ${menuBox.x}` );
} );

test( "a second click on File closes its menu", async ( ) => {
	await title( "File" ).click( );

	const state = await barState( );
	assert.equal( state.menus, 0 );
	assert.equal( state.opened, "" );
} );

test( "the mouse on a title, no menu open: nothing opens", async ( ) => {
	await title( "Edit" ).hover( );

	// what would open on the hover
	await tp.page.waitForTimeout( 100 );

	const state = await barState( );
	assert.equal( state.menus, 0 );
} );

test( "File open, the mouse on Edit: the menu of Edit", async ( ) => {
	await title( "File" ).click( );
	await title( "Edit" ).hover( );

	const state = await barState( );
	assert.equal( state.menus, 1 );
	assert.equal( state.opened, "Edit" );
	assert.equal( state.items[0], "Undo (disabled)" );
} );

test( "View open, the mouse on one of its items then on Edit at once: the menu of Edit stays open", async ( ) => {
	await pressOutside( );
	await title( "View" ).click( );
	await item( "Word wrap" ).hover( );
	await title( "Edit" ).hover( );

	// past the delay of the item (400 ms), which would open its own things
	await tp.page.waitForTimeout( 600 );

	const state = await barState( );
	assert.equal( state.menus, 1 );
	assert.equal( state.opened, "Edit" );
} );

test( "a click on an item: the menu closed, its command run", async ( ) => {
	await item( "Cut" ).click( );

	const state = await barState( );
	assert.equal( state.menus, 0 );
	assert.equal( state.opened, "" );
	assert.equal( state.info, "command: Cut" );
} );

test( "a press outside closes the menu", async ( ) => {
	await title( "View" ).click( );
	await pressOutside( );

	const state = await barState( );
	assert.equal( state.menus, 0 );
	assert.equal( state.opened, "" );
} );

test( "a title disabled opens nothing", async ( ) => {
	await title( "Tools" ).click( { force: true } );

	const state = await barState( );
	assert.equal( state.menus, 0 );
} );

test( "File open, the mouse on Help then a click on it: Help opened by the mouse, closed by the click", async ( ) => {
	await title( "File" ).click( );
	await title( "Help" ).click( );

	const state = await barState( );
	assert.equal( state.menus, 0 );
	assert.equal( state.opened, "" );
} );

test( "a finger: a tap on File, on Help, on Help again opens File, then Help, then closes", async ( ) => {
	const tap = async ( text: string ) => {
		const box = await touch.page.locator( "#menubar .x4cmenubaritem", { hasText: text } ).boundingBox( );
		await touch.page.touchscreen.tap( box.x + box.width / 2, box.y + box.height / 2 );
	};

	// the titles opened, the count of the menus
	const opened = ( ) => touch.page.evaluate( ( ) => {
		const titles = [ ...document.querySelectorAll( "#menubar .x4cmenubaritem.opened" ) ];
		return titles.map( el => el.textContent ).join( "," ) + "/" + document.querySelectorAll( ".x4menu" ).length;
	} );

	await tap( "File" );
	const tapFile = await opened( );
	await tap( "Help" );
	const tapHelp = await opened( );
	await tap( "Help" );
	const tapAgain = await opened( );

	assert.deepEqual( [ tapFile, tapHelp, tapAgain ], [ "File/1", "Help/1", "/0" ] );
} );

test( "the menus given by a function are built at each opening: after a change, Save enabled, Undo with the count", async ( ) => {
	await tp.page.click( "#menubar-modify" );

	await title( "File" ).click( );
	const file = await barState( );
	await title( "Edit" ).hover( );
	const edit = await barState( );

	await item( "Undo" ).click( );

	assert.ok( file.items.includes( "Save" ), file.items.join( "," ) );
	assert.equal( edit.items[0], "Undo (1 changes)" );
} );

test( "View: the check of an option tells its state at the opening", async ( ) => {
	await title( "View" ).click( );
	await item( "Word wrap" ).click( );
	await title( "View" ).click( );

	const wrapIcon = await item( "Word wrap" ).locator( "#icon" ).innerHTML( );
	const numbersIcon = await item( "Line numbers" ).locator( "#icon" ).innerHTML( );

	await pressOutside( );

	assert.equal( wrapIcon, "" );
	assert.equal( numbersIcon, "" );
} );
