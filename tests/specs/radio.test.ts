/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file radio.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Radio.checkValue: the radios of its group, wherever they are in its form, not those of another
 * form, of the page or of a dialog.
 * The first form: #level-a and #level-b, a group "rank", each in a box of its own. The second
 * form: a group "rank" too, B checked.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dialog, Form, Radio } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		radios: {
			levelA: Radio;		// A of the group "rank" of the first form
			first: Form;		// the form of #level-a and #level-b
			second: Form;		// another form, with its own group "rank"
			dialog: Dialog;		// a dialog with its own group "rank", while a test shows it
			dialogA: Radio;		// A of the group of the dialog
		};
	}
}

/**
 * Puts the two forms on the stage.
 */
async function mountForms( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, HBox, Radio, VBox } = window.x4;

		const levelA = new Radio( { id: "level-a", name: "rank", value: "A", label: "A" } );
		const levelB = new Radio( { id: "level-b", name: "rank", value: "B", label: "B" } );
		const first = new Form( { flex: false, content: [
			new HBox( { content: levelA } ),
			new HBox( { content: levelB } ),
		] } );

		const second = new Form( { id: "second-form", flex: false, content: [
			new Radio( { name: "rank", value: "A", label: "A (2nd form)" } ),
			new Radio( { name: "rank", value: "B", label: "B (2nd form)", checked: true } ),
		] } );

		window.mount( new VBox( { content: [ first, second ] } ) );
		window.radios = { levelA, first, second, dialog: null, dialogA: null };
	} );
}

const tp = usePage( { setup: mountForms } );

/**
 * The radios "rank" checked: those of the first form, of the second, of the dialog when shown.
 */
async function checkedStates( ) {
	return tp.page.evaluate( ( ) => {
		const checkedOf = ( selector: string ) => {
			const inputs = [ ...document.querySelectorAll<HTMLInputElement>( selector ) ];
			return inputs.map( input => input.checked );
		};

		return {
			first: checkedOf( "#level-a input, #level-b input" ),
			second: checkedOf( "#second-form input[name=rank]" ),
			dialog: checkedOf( "dialog input[name=rank]" ),
		};
	} );
}

test( "checkValue checks the radio of its group that is in another box of its form", async ( ) => {
	await tp.page.evaluate( ( ) => window.radios.levelA.checkValue( "B" ) );

	const states = await checkedStates( );
	assert.deepEqual( states.first, [ false, true ] );
} );

test( "two forms: checkValue in the first leaves the second as it is; each reads its own group", async ( ) => {
	await tp.page.evaluate( ( ) => window.radios.levelA.checkValue( "A" ) );

	const states = await checkedStates( );
	const values = await tp.page.evaluate( ( ) => ( {
		first: window.radios.first.getValues( ).rank,
		second: window.radios.second.getValues( ).rank,
	} ) );

	assert.deepEqual( states.second, [ false, true ] );
	assert.deepEqual( values, { first: "A", second: "B" } );
} );

test( "a dialog with its own group: checkValue in it leaves the page, on the page leaves the dialog", async ( ) => {
	// the page at B, then a dialog shown over it
	await tp.page.evaluate( ( ) => {
		const { Dialog, Form, Radio } = window.x4;
		window.radios.levelA.checkValue( "B" );

		const a = new Radio( { name: "rank", value: "A", label: "A (dialog)" } );
		const b = new Radio( { name: "rank", value: "B", label: "B (dialog)" } );
		const dialog = new Dialog( { title: "Radios", buttons: [ "ok" ], form: new Form( { content: [ a, b ] } ) } );

		dialog.show( );
		window.radios.dialog = dialog;
		window.radios.dialogA = a;
	} );

	await tp.page.evaluate( ( ) => window.radios.dialogA.checkValue( "A" ) );
	const inDialog = await checkedStates( );

	await tp.page.evaluate( ( ) => window.radios.levelA.checkValue( "A" ) );
	const onPage = await checkedStates( );

	await tp.page.evaluate( ( ) => window.radios.dialog.close( ) );

	assert.deepEqual( inDialog.dialog, [ true, false ] );
	assert.deepEqual( inDialog.first, [ false, true ] );
	assert.deepEqual( onPage.first, [ true, false ] );
	assert.deepEqual( onPage.dialog, [ true, false ] );
} );
