/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file keyboard.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The virtual keyboard (Keyboard, fr-FR), used with the mouse: a double click on a key, the pad
 * of a number field, backspace clicked once, at the start of the text and on a selection; and
 * with a finger, in a second page that has a touch screen: a double tap, backspace tapped once.
 * The stage: #kb-text (a TextEdit) and #kb-number (an Input of type number); the keyboard, in
 * the body, shown while one of them has the focus; the input events of #kb-text are counted.
 * The tests follow each other on the same fields.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		keyboardTest: {
			inputs: number;		// the input events of the field of #kb-text, since a test set it to 0
		};
	}
}

/**
 * Puts the two fields and the keyboard on the stage; counts the input events of #kb-text.
 */
async function mountKeyboard( page: Page ) {
	await page.evaluate( ( ) => {
		const { Input, Keyboard, TextEdit, VBox } = window.x4;
		const state = { inputs: 0 };

		const text = new TextEdit( { id: "kb-text", name: "kbtext", label: "Keyboard", labelWidth: 60 } );
		const number = new Input( { type: "number", id: "kb-number", name: "kbnumber", placeholder: "number, keyboard" } );
		const keyboard = new Keyboard( { locale: "fr-FR" } );

		text.dom.querySelector( "input" ).addEventListener( "input", ( ) => {
			state.inputs++;
		} );

		window.mount( new VBox( { content: [ text, number ] } ) );
		window.keyboardTest = state;

		// the keyboard is placed at the bottom of the page: it goes in the body, out of the
		// application
		document.body.appendChild( keyboard.dom );
	} );
}

const VIEWPORT = { width: 1200, height: 900 };

// the page of the mouse, and the one of a finger
const tp = usePage( { setup: mountKeyboard, viewport: VIEWPORT } );
const touch = usePage( { setup: mountKeyboard, viewport: VIEWPORT, hasTouch: true } );

// the key backspace: its data-key is 2, the code of this character
const BACKSPACE = "\u0002";

/**
 * The middle of the key of a character: the key whose data-key is its code.
 */
async function keyCenter( page: Page, char: string ) {
	const code = char.charCodeAt( 0 );
	const box = await page.locator( `#v-keyboard [data-key="${code}"]` ).first( ).boundingBox( );
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Gives the focus to a field: the keyboard shows itself.
 */
async function focusField( page: Page, selector: string ) {
	await page.locator( selector ).focus( );

	// the keyboard comes up with an animation
	await page.waitForTimeout( 400 );
}

/**
 * Puts a text in #kb-text, selects start to end, presses backspace once, by a click or a tap:
 * the text, the caret as "start-end", the input events it gave.
 */
async function pressBackspace( page: Page, how: "click" | "tap", text: string, start: number, end: number ) {
	const field = page.locator( "#kb-text input" );
	await focusField( page, "#kb-text input" );
	await field.fill( text );

	await field.evaluate( ( input: HTMLInputElement, range ) => {
		input.setSelectionRange( range[0], range[1] );
		window.keyboardTest.inputs = 0;
	}, [ start, end ] );

	const backspace = await keyCenter( page, BACKSPACE );
	if( how == "tap" ) {
		await page.touchscreen.tap( backspace.x, backspace.y );
	}
	else {
		await page.mouse.click( backspace.x, backspace.y );
	}

	// a held key repeats after a delay: let it pass, to see a press gives one only
	await page.waitForTimeout( 700 );

	const value = await field.inputValue( );
	const caret = await field.evaluate( ( input: HTMLInputElement ) => `${input.selectionStart}-${input.selectionEnd}` );
	const inputs = await page.evaluate( ( ) => window.keyboardTest.inputs );
	return { value, caret, inputs };
}

/**
 * True when the focus is in #kb-text.
 */
async function focusInText( page: Page ) {
	return page.evaluate( ( ) => document.activeElement.closest( "#kb-text" ) !== null );
}

test( "a double click on \"a\" writes \"aa\", the focus stays in the field", async ( ) => {
	await tp.page.locator( "#kb-text input" ).click( );

	// the keyboard comes up with an animation
	await tp.page.waitForTimeout( 400 );

	const key = await keyCenter( tp.page, "a" );
	await tp.page.mouse.dblclick( key.x, key.y );

	const text = await tp.page.locator( "#kb-text input" ).inputValue( );

	assert.equal( text, "aa" );
	assert.ok( await focusInText( tp.page ), "the focus left the field" );
} );

test( "a number field: the keyboard of numbers, \"1\" then \"2\" give 12", async ( ) => {
	await focusField( tp.page, "#kb-number" );
	const numberMode = await tp.page.evaluate( ( ) => document.querySelector( "#v-keyboard #kb" ).classList.contains( "number" ) );

	for( const char of "12" ) {
		const key = await keyCenter( tp.page, char );
		await tp.page.mouse.click( key.x, key.y );
	}

	assert.ok( numberMode, "not the keyboard of numbers" );
	assert.equal( await tp.page.locator( "#kb-number" ).inputValue( ), "12" );
} );

test( "backspace clicked once: one letter less", async ( ) => {
	const result = await pressBackspace( tp.page, "click", "abcdefghij", 10, 10 );
	assert.equal( result.value, "abcdefghi" );
} );

test( "backspace with the caret at 0: the text and the caret unchanged, no input event", async ( ) => {
	const result = await pressBackspace( tp.page, "click", "abc", 0, 0 );
	assert.deepEqual( result, { value: "abc", caret: "0-0", inputs: 0 } );
} );

test( "backspace on a selection: it is removed, the caret at its start, one input event", async ( ) => {
	const result = await pressBackspace( tp.page, "click", "abcdef", 1, 3 );
	assert.deepEqual( result, { value: "adef", caret: "1-1", inputs: 1 } );
} );

test( "a finger: a double tap on \"a\" writes \"aa\", the focus stays in the field", async ( ) => {
	await touch.page.locator( "#kb-text input" ).tap( );

	// the keyboard comes up with an animation
	await touch.page.waitForTimeout( 400 );

	// two taps close together, as a double tap
	const key = await keyCenter( touch.page, "a" );
	await touch.page.touchscreen.tap( key.x, key.y );
	await touch.page.waitForTimeout( 80 );
	await touch.page.touchscreen.tap( key.x, key.y );
	await touch.page.waitForTimeout( 300 );

	const text = await touch.page.locator( "#kb-text input" ).inputValue( );

	assert.equal( text, "aa" );
	assert.ok( await focusInText( touch.page ), "the focus left the field" );
} );

test( "a finger: backspace tapped once, one letter less", async ( ) => {
	const result = await pressBackspace( touch.page, "tap", "abcdefghij", 10, 10 );
	assert.equal( result.value, "abcdefghi" );
} );
