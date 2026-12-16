/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file messagebox.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * MessageBox and InputBox: the promise of showAsync settles whatever closes the box (a button,
 * Enter, Escape); the icon of a question; their colours: a question and an InputBox in the
 * colours of a Dialog and the accent, an error in the colour of the alerts, its buttons too; in
 * the dark theme the mark of their icon white.
 * The boxes: MessageBox "Delete it ?" (yes, no), InputBox "Name" ("Ann").
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		boxes: {
			answer: Promise<string>;		// what the promise of the last box gave, "never settled" until it does
		};
	}
}

// the icon of a question, as x4 has it
const QUESTION_ICON = readFileSync( new URL( "../../src/components/messages/circle-question.svg", import.meta.url ), "utf8" );

/**
 * Prepares the place of the answers.
 */
async function prepareBoxes( page: Page ) {
	await page.evaluate( ( ) => {
		window.boxes = { answer: null };
	} );
}

const tp = usePage( { setup: prepareBoxes } );

/**
 * Whether a condition on the page becomes true within a second.
 */
async function becomes( condition: ( ) => boolean ) {
	try {
		await tp.page.waitForFunction( condition, null, { timeout: 1000 } );
		return true;
	}
	catch {
		return false;
	}
}

/**
 * Waits for the focus in the box shown, before a key is sent to it.
 */
async function boxFocused( ) {
	await becomes( ( ) => !!document.activeElement.closest( "dialog.x4dialog" ) );
}

/**
 * Closes the box shown by Escape, and waits for it to leave the page.
 */
async function escapeBox( ) {
	await boxFocused( );
	await tp.page.keyboard.press( "Escape" );
	await tp.page.waitForFunction( ( ) => !document.querySelector( "dialog.x4dialog" ) );
}

/**
 * Opens a box by showAsync (a MessageBox for "ask", an InputBox for "input"), closes it by
 * close( ), and tells whether it left the page and what its promise gave within a second.
 */
async function settle( kind: "ask" | "input", close: ( ) => Promise<void> ) {
	await tp.page.evaluate( ( kind ) => {
		const { InputBox, MessageBox } = window.x4;

		if( kind == "ask" ) {
			window.boxes.answer = MessageBox.showAsync( "Delete it ?", [ "yes", "no" ] );
		}
		else {
			window.boxes.answer = InputBox.showAsync( "Name", "Ann" );
		}
	}, kind );

	await boxFocused( );
	await close( );

	const answer = await tp.page.evaluate( ( ) => {
		const late = new Promise( resolve => setTimeout( ( ) => resolve( "never settled" ), 1000 ) );
		return Promise.race( [ window.boxes.answer, late ] );
	} );

	const closed = await tp.page.locator( "dialog.x4dialog" ).count( ) === 0;
	return { closed, answer };
}

/**
 * A click on the button of the box shown: its id is its name ("yes", "cancel").
 */
function clickButton( id: string ) {
	return async ( ) => {
		await tp.page.locator( `dialog.x4dialog button#${id}` ).click( );
	};
}

/**
 * A key pressed in the box shown.
 */
function pressKey( key: string ) {
	return async ( ) => {
		await tp.page.keyboard.press( key );
	};
}

/**
 * The colours a Dialog, the accent, the alerts and the warnings give, read from their variables.
 */
async function themeColors( ) {
	return tp.page.evaluate( ( ) => {
		const probe = document.createElement( "div" );
		document.body.appendChild( probe );

		const read = ( name: string ) => {
			probe.style.backgroundColor = `var(${name})`;
			return getComputedStyle( probe ).backgroundColor;
		};

		const colors = {
			dialog: read( "--color-dialog-caption" ),
			accent: read( "--accent-background" ),
			alert: read( "--alert-background" ),
		};

		probe.remove( );
		return colors;
	} );
}

/**
 * The colours of the last box of a class: its title bar, its icon, the fill of the icon.
 */
async function boxLook( cls: string ) {
	return tp.page.evaluate( ( cls ) => {
		const boxes = document.querySelectorAll( cls );
		const box = boxes[boxes.length - 1];
		const icon = box.querySelector( ".x4form .x4icon" );

		return {
			caption: getComputedStyle( box.querySelector( ".caption" ) ).backgroundColor,
			icon: getComputedStyle( icon ).color,
			fill: getComputedStyle( icon.querySelector( "path" ) ).fill,
		};
	}, cls );
}

/**
 * The fill of the mark ("!", "?") in the icon of the last message box.
 */
async function markFill( ) {
	return tp.page.evaluate( ( ) => {
		const boxes = document.querySelectorAll( ".x4messagebox" );
		const mark = boxes[boxes.length - 1].querySelector( ".x4form > .x4hbox > .x4icon .mark" );
		if( !mark ) {
			return "none";
		}

		return getComputedStyle( mark ).fill;
	} );
}

/**
 * Shows a MessageBox of question.
 */
async function showQuestion( ) {
	await tp.page.evaluate( ( ) => {
		window.x4.MessageBox.show( "Delete it ?", [ "yes", "no" ], "Question", "question" );
	} );
}

/**
 * Shows a MessageBox of error, its buttons a filled one and an outline one.
 */
async function showError( ) {
	await tp.page.evaluate( ( ) => {
		window.x4.MessageBox.show( "The file cannot be saved.", [ "retry", "cancel.outline" ] );
	} );
}

test( "MessageBox.showAsync, the button Yes: the box closed, the promise gives \"yes\"", async ( ) => {
	const result = await settle( "ask", clickButton( "yes" ) );
	assert.deepEqual( result, { closed: true, answer: "yes" } );
} );

test( "MessageBox.showAsync, Escape: the box closed, the promise gives null", async ( ) => {
	const result = await settle( "ask", pressKey( "Escape" ) );
	assert.deepEqual( result, { closed: true, answer: null } );
} );

test( "InputBox.showAsync, Enter: the box closed, the promise gives the value", async ( ) => {
	const result = await settle( "input", pressKey( "Enter" ) );
	assert.deepEqual( result, { closed: true, answer: "Ann" } );
} );

test( "InputBox.showAsync, the button Cancel: the box closed, the promise gives null", async ( ) => {
	const result = await settle( "input", clickButton( "cancel" ) );
	assert.deepEqual( result, { closed: true, answer: null } );
} );

test( "InputBox.showAsync, Escape: the box closed, the promise gives null", async ( ) => {
	const result = await settle( "input", pressKey( "Escape" ) );
	assert.deepEqual( result, { closed: true, answer: null } );
} );

test( "a question: the icon of a question (circle-question.svg), not the one of an error", async ( ) => {
	await showQuestion( );

	const shown = await tp.page.evaluate( ( ) => {
		const boxes = document.querySelectorAll( ".x4messagebox" );
		const paths = boxes[boxes.length - 1].querySelectorAll( ".x4icon path" );
		return [ ...paths ].map( path => path.getAttribute( "d" ) );
	} );

	await escapeBox( );

	// the paths of the file, in their order
	const drawn = [ ...QUESTION_ICON.matchAll( / d="([^"]*)"/g ) ].map( match => match[1] );
	assert.deepEqual( shown, drawn );
} );

test( "a question: the title bar of a Dialog, its icon in the accent", async ( ) => {
	const theme = await themeColors( );

	await showQuestion( );
	const look = await boxLook( ".x4messagebox" );
	await escapeBox( );

	assert.equal( look.caption, theme.dialog );
	assert.equal( look.icon, theme.accent );
} );

test( "an error (no icon_type): its title bar and its icon in the colour of the alerts", async ( ) => {
	const theme = await themeColors( );

	await tp.page.evaluate( ( ) => {
		window.x4.MessageBox.showAsync( "Delete it ?", [ "yes", "no" ] );
	} );
	const look = await boxLook( ".x4messagebox" );
	await escapeBox( );

	assert.equal( look.caption, theme.alert );
	assert.equal( look.icon, theme.alert );
} );

test( "an error: a filled button in the colour of the alerts, the focus of an outline one too", async ( ) => {
	const theme = await themeColors( );

	// the mouse away from the buttons: a button under it has the colour of the hover
	await tp.page.mouse.move( 990, 590 );

	// the focus on the outline button once the box has given it to its own
	await showError( );
	await boxFocused( );
	await tp.page.evaluate( ( ) => {
		document.querySelector<HTMLElement>( ".x4messagebox.error #cancel" ).focus( );
	} );

	// the transition of the border of the focused button
	await tp.page.waitForTimeout( 400 );

	const buttons = await tp.page.evaluate( ( ) => {
		const box = document.querySelector( ".x4messagebox.error" );
		return {
			filled: getComputedStyle( box.querySelector( "#retry" ) ).backgroundColor,
			outlineFocus: getComputedStyle( box.querySelector( "#cancel" ) ).borderTopColor,
		};
	} );

	await escapeBox( );

	assert.equal( buttons.filled, theme.alert );
	assert.equal( buttons.outlineFocus, theme.alert );
} );

test( "an InputBox: the title bar of a Dialog, its pen in the accent", async ( ) => {
	const theme = await themeColors( );

	await tp.page.evaluate( ( ) => {
		window.x4.InputBox.showAsync( "Name", "Ann" );
	} );
	const look = await boxLook( ".x4inputbox" );
	await escapeBox( );

	assert.equal( look.caption, theme.dialog );
	assert.equal( look.icon, theme.accent );
	assert.equal( look.fill, theme.accent );
} );

test( "dark theme: the \"!\" of an error and the \"?\" of a question white in the disc of their icon", async ( ) => {
	await tp.page.evaluate( ( ) => window.x4.Application.setTheme( "dark" ) );

	await showError( );
	const error = await markFill( );
	await escapeBox( );

	await showQuestion( );
	const question = await markFill( );
	await escapeBox( );

	await tp.page.evaluate( ( ) => window.x4.Application.setTheme( "" ) );

	assert.equal( error, "rgb(255, 255, 255)" );
	assert.equal( question, "rgb(255, 255, 255)" );
} );
