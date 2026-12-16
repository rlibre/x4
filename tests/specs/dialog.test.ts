/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dialog.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Dialog: its content, the focus on its first field at each opening, the keys Enter and
 * Ctrl+Enter, the focus given back when a modal box closes, showAsync on the same dialog
 * several times.
 * The page: a TextEdit #page-field and a number #page-other. The dialog #content-dialog: OK its
 * default button, closable, closed by its buttons; #dialog-first and a second TextEdit, a
 * TextArea #dialog-note, an element contenteditable #dialog-editable.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dialog } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		dialogs: {
			dialog: Dialog;		// #content-dialog, shown by the tests
		};
	}
}

/**
 * Puts the fields of the page on the stage, builds the dialog.
 */
async function mountDialog( page: Page ) {
	await page.evaluate( ( ) => {
		const { Component, Dialog, Input, TextArea, TextEdit, VBox } = window.x4;

		window.mount( new VBox( { content: [
			new TextEdit( { id: "page-field", label: "Field", labelWidth: 60 } ),
			new Input( { type: "number", id: "page-other", placeholder: "another field" } ),
		] } ) );

		const dialog: Dialog = new Dialog( { id: "content-dialog", title: "A dialog", buttons: [ "ok.default", "cancel" ], closable: true, btnclick: ( ) => dialog.close( ), content: [
			new TextEdit( { id: "dialog-first", label: "First", labelWidth: 60 } ),
			new TextEdit( { label: "Second", labelWidth: 60 } ),
			new TextArea( { id: "dialog-note", label: "Note" } ),
			new Component( { id: "dialog-editable", attrs: { contenteditable: true }, content: "editable", style: { border: "1px dashed #888", padding: "4px" } } ),
		] } );

		window.dialogs = { dialog };
	} );
}

const tp = usePage( { setup: mountDialog } );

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
 * Whether the dialog is shown.
 */
async function dialogShown( ) {
	return tp.page.evaluate( ( ) => !!document.getElementById( "content-dialog" )?.offsetParent );
}

/**
 * Shows the dialog, once it has given the focus to its first field.
 */
async function showDialog( ) {
	await tp.page.evaluate( ( ) => {
		window.dialogs.dialog.show( );
	} );

	await becomes( ( ) => !!document.activeElement.closest( "#dialog-first" ) );
}

test( "a dialog given a content: its content shown, the focus on its first field at each opening", async ( ) => {
	await showDialog( );
	const content = await tp.page.locator( "#content-dialog" ).textContent( );
	const firstFocused = await becomes( ( ) => !!document.activeElement.closest( "#dialog-first" ) );

	// closed by Escape, opened again
	await tp.page.keyboard.press( "Escape" );
	await showDialog( );
	const againFocused = await becomes( ( ) => !!document.activeElement.closest( "#dialog-first" ) );

	await tp.page.keyboard.press( "Escape" );

	assert.ok( content.includes( "First" ) && content.includes( "Second" ), content );
	assert.ok( firstFocused, "first opening" );
	assert.ok( againFocused, "second opening" );
} );

test( "Enter in a TextEdit clicks the default button: the dialog closes", async ( ) => {
	await showDialog( );

	await tp.page.locator( "#dialog-first input" ).focus( );
	await tp.page.keyboard.press( "Enter" );
	const closed = await becomes( ( ) => !document.getElementById( "content-dialog" )?.offsetParent );

	assert.ok( closed );
} );

test( "Enter in a TextArea: a new line, the dialog stays; Ctrl+Enter clicks OK; a textarea is not isContentEditable", async ( ) => {
	await showDialog( );

	const note = tp.page.locator( "#dialog-note textarea" );
	await note.fill( "" );
	await note.focus( );
	await tp.page.keyboard.type( "a" );
	await tp.page.keyboard.press( "Enter" );
	await tp.page.keyboard.type( "b" );

	const value = await note.inputValue( );
	const stays = await dialogShown( );
	const contentEditable = await note.evaluate( el => el.isContentEditable );

	await tp.page.keyboard.press( "Control+Enter" );
	const closed = await becomes( ( ) => !document.getElementById( "content-dialog" )?.offsetParent );

	assert.equal( value, "a\nb" );
	assert.ok( stays, "closed by Enter" );
	assert.equal( contentEditable, false );
	assert.ok( closed, "not closed by Ctrl+Enter" );
} );

test( "Enter in an element contenteditable: a new line, the dialog stays", async ( ) => {
	await showDialog( );

	const zone = tp.page.locator( "#dialog-editable" );
	await zone.click( );
	await tp.page.keyboard.press( "End" );
	await tp.page.keyboard.press( "Enter" );
	await tp.page.keyboard.type( "c" );

	const lines = await zone.evaluate( el => el.innerText.split( "\n" ).filter( line => line ).length );
	const stays = await dialogShown( );

	await tp.page.keyboard.press( "Escape" );

	assert.equal( lines, 2 );
	assert.ok( stays );
} );

test( "a MessageBox over a field of the page: the focus in the box, then back on the field when it closes", async ( ) => {
	await tp.page.locator( "#page-field input" ).focus( );
	await tp.page.evaluate( ( ) => {
		window.x4.MessageBox.showAsync( "Delete it ?", [ "yes", "no" ] );
	} );

	const inBox = await becomes( ( ) => !document.activeElement.closest( "#page-field" ) );
	await tp.page.keyboard.press( "Escape" );
	const back = await becomes( ( ) => !!document.activeElement.closest( "#page-field" ) );

	assert.ok( inBox, "the focus stayed on the field" );
	assert.ok( back, "the focus is not back on the field" );
} );

test( "an InputBox over a field of a Dialog: the focus back on that field, then Enter clicks OK of the Dialog", async ( ) => {
	await showDialog( );
	await tp.page.locator( "#dialog-first input" ).focus( );
	await tp.page.evaluate( ( ) => {
		window.x4.InputBox.showAsync( "Name", "Ann" );
	} );
	await becomes( ( ) => !!document.activeElement.closest( ".x4inputbox" ) );

	await tp.page.keyboard.press( "Escape" );
	const back = await becomes( ( ) => !!document.activeElement.closest( "#dialog-first" ) );

	await tp.page.keyboard.press( "Enter" );
	const closed = await becomes( ( ) => !document.getElementById( "content-dialog" )?.offsetParent );

	assert.ok( back, "the focus is not back on the field of the Dialog" );
	assert.ok( closed, "Enter did not click OK" );
} );

test( "a ProgressionBox closed by the code: the focus back on the field; moved elsewhere while it was open, it stays there", async ( ) => {
	await tp.page.locator( "#page-field input" ).focus( );

	const progress = await tp.page.evaluate( async ( ) => {
		const { ProgressionBox } = window.x4;
		const wait = ( ms: number ) => new Promise( resolve => setTimeout( resolve, ms ) );
		const onField = ( ) => !!document.activeElement.closest( "#page-field" );

		// opened, then closed: the focus back
		let box = new ProgressionBox( "focus" );
		box.show( );
		await wait( 100 );
		box.show( false );
		const kept = onField( );

		// the user went elsewhere while it was open
		box = new ProgressionBox( "focus moved" );
		box.show( );
		await wait( 100 );
		document.querySelector<HTMLElement>( "#page-other" ).focus( );
		box.show( false );
		const moved = document.activeElement.id === "page-other";

		return { kept, moved };
	} );

	assert.deepEqual( progress, { kept: true, moved: true } );
} );

test( "showAsync on the same dialog several times: each opening resolves with its own button", async ( ) => {
	const answers = await tp.page.evaluate( async ( ) => {
		const { Dialog } = window.x4;
		const wait = ( ms: number ) => new Promise( resolve => setTimeout( resolve, ms ) );
		const dialog = new Dialog( { title: "Test", buttons: [ "ok", "cancel" ], content: [ ] } );

		// an opening, then a button (or a close) a little later
		const open = async ( end: ( ) => void ) => {
			const answer = dialog.showAsync( );
			await wait( 50 );
			end( );
			return answer;
		};

		const first = await open( ( ) => dialog.fire( "btnclick", { button: "ok" } ) );
		const second = await open( ( ) => dialog.fire( "btnclick", { button: "cancel" } ) );
		const third = await open( ( ) => dialog.close( ) );

		// then opened by show( ), a button: the listeners of the old openings are gone, nothing
		// closes it
		let closed = 0;
		dialog.on( "closed", ( ) => {
			closed++;
		} );
		dialog.show( );
		await wait( 50 );
		dialog.fire( "btnclick", { button: "ok" } );
		await wait( 50 );

		const result = { first, second, third, closed, stillOpen: dialog.dom.isConnected };
		dialog.close( );

		return result;
	} );

	assert.equal( answers.first, "ok" );
	assert.equal( answers.second, "cancel" );
	assert.equal( answers.third, null );
	assert.equal( answers.closed, 0 );
	assert.ok( answers.stillOpen );
} );
