/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file enterkey.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The key Enter out of a dialog (in a dialog: dialog.test.ts): in a TextArea a new line, the
 * focus stays; in a field of a Form it clicks no button (a Button is type="button", unless its
 * attrs say "submit"); a Form with one field and no button is not sent.
 * The form: a TextArea #resizable, a TextEdit #textedit, a Button. The form #lone-form: one
 * field #lone-field.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		enter: {
			clicks: string[];		// the tags of the elements of the form clicked
			submits: boolean[];		// for each submit of #lone-form: whether it was prevented
			marker: string;			// "still here" until the page is reloaded
		};
	}
}

/**
 * Puts the two forms on the stage, their clicks and their submits watched.
 */
async function mountForms( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, Form, Input, TextArea, TextEdit, VBox } = window.x4;
		window.enter = { clicks: [ ], submits: [ ], marker: "still here" };

		const form = new Form( { flex: false, content: [
			new TextArea( { id: "resizable", label: "Resizable", name: "remark", resize: true } ),
			new TextEdit( { id: "textedit", name: "memo", label: "Memo", labelWidth: 60 } ),
			new Button( { label: "A button" } ),
		] } );

		const lone = new Form( { id: "lone-form", flex: false, content: new Input( { type: "text", id: "lone-field" } ) } );

		window.mount( new VBox( { content: [ form, lone ] } ) );

		// the clicks are taken before the elements see them
		form.dom.addEventListener( "click", ( ev ) => {
			window.enter.clicks.push( ( ev.target as HTMLElement ).tagName );
		}, true );

		lone.dom.addEventListener( "submit", ( ev ) => {
			window.enter.submits.push( ev.defaultPrevented );
		} );
	} );
}

const tp = usePage( { setup: mountForms } );

test( "Enter in a TextArea out of a dialog: a new line, the focus stays in it", async ( ) => {
	const area = tp.page.locator( "#resizable textarea" );
	await area.fill( "" );
	await area.focus( );

	await tp.page.keyboard.type( "x" );
	await tp.page.keyboard.press( "Enter" );
	await tp.page.keyboard.type( "y" );

	const value = await area.inputValue( );
	const focused = await area.evaluate( el => el === document.activeElement );

	assert.equal( value, "x\ny" );
	assert.ok( focused );
} );

test( "Enter in a field of a Form: no button of the form is clicked", async ( ) => {
	await tp.page.locator( "#textedit input" ).focus( );
	await tp.page.keyboard.press( "Enter" );

	// a click would come at once, with the key
	const clicks = await tp.page.evaluate( ( ) => window.enter.clicks );
	assert.deepEqual( clicks, [ ] );
} );

test( "a Form with one field and no button: not sent, its submit prevented, no reload", async ( ) => {
	await tp.page.locator( "#lone-field" ).focus( );
	await tp.page.keyboard.press( "Enter" );

	// Enter may not reach the form (the application moves the focus): sent by the code too
	await tp.page.evaluate( ( ) => {
		document.querySelector<HTMLInputElement>( "#lone-field" ).form.requestSubmit( );
	} );

	// the time a reload of the page would take to start
	await tp.page.waitForTimeout( 300 );

	const sent = await tp.page.evaluate( ( ) => ( {
		marker: window.enter.marker,
		submits: window.enter.submits,
	} ) );

	assert.equal( sent.marker, "still here" );
	assert.ok( sent.submits.length > 0, "no submit" );
	assert.ok( sent.submits.every( prevented => prevented ), JSON.stringify( sent.submits ) );
} );

test( "a Button is type=\"button\", attrs.type kept", async ( ) => {
	const types = await tp.page.evaluate( ( ) => {
		const { Button } = window.x4;
		const plain = new Button( { label: "a" } );
		const submit = new Button( { label: "b", attrs: { type: "submit" } } );
		return [ ( plain.dom as HTMLButtonElement ).type, ( submit.dom as HTMLButtonElement ).type ];
	} );

	assert.deepEqual( types, [ "button", "submit" ] );
} );
