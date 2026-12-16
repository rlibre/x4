/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file form.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Form: validate when the validator changes values, setValidator twice, and its flex.
 * The form: a Rating "note" (1), a SimpleTextArea "comment" ("good"), two radios "size" (S, L).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		ratingForm: Form;		// the form of the rating, the comment and the radios
	}
}

/**
 * Puts the form on the stage, once its rating has drawn its stars.
 */
async function mountForm( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, HBox, Input, Rating, SimpleTextArea } = window.x4;

		const form = new Form( { flex: false, content: [
			new Rating( { id: "rating", name: "note", value: 1 } ),
			new SimpleTextArea( { id: "comment", name: "comment", value: "good", style: { height: "80px" } } ),
			new HBox( { content: [
				new Input( { type: "radio", name: "size", value: "S" } ),
				new Input( { type: "radio", name: "size", value: "L" } ),
			] } ),
		] } );

		window.mount( form );
		window.ratingForm = form;
	} );

	await page.waitForSelector( "#rating .item svg" );
}

const tp = usePage( { setup: mountForm } );

/**
 * What the fields show: the values of the form, the stars lit, the comment, the sizes checked.
 */
async function fieldsShown( ) {
	return tp.page.evaluate( ( ) => {
		const sizes = [ ...document.querySelectorAll<HTMLInputElement>( "input[name=size]" ) ];
		return {
			values: window.ratingForm.getValues( ),
			lit: document.querySelectorAll( "#rating .item.checked" ).length,
			comment: ( document.getElementById( "comment" ) as HTMLTextAreaElement ).value,
			sizes: sizes.filter( input => input.checked ).map( input => input.value ),
		};
	} );
}

test( "validate writes back in the fields the values its validator changed", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.ratingForm.setValidator( ( values ) => {
			values.note = 4;
			values.comment = "GOOD";
			values.size = "L";
			return true;
		} );

		window.ratingForm.validate( );
	} );

	const shown = await fieldsShown( );

	assert.equal( shown.lit, 4 );
	assert.equal( shown.values.note, 4 );
	assert.equal( shown.comment, "GOOD" );
	assert.deepEqual( shown.sizes, [ "L" ] );
} );

test( "a second setValidator replaces the first one", async ( ) => {
	const validated = await tp.page.evaluate( ( ) => {
		window.ratingForm.setValidator( ( values ) => {
			values.note = 2;
			return true;
		} );

		return window.ratingForm.validate( );
	} );

	const shown = await fieldsShown( );

	assert.equal( validated.note, 2 );
	assert.equal( shown.lit, 2 );
} );

// last: it puts other components on the stage
test( "flex: false, the height of its content, what follows under it; by default, the free height", async ( ) => {
	const boxes = await tp.page.evaluate( ( ) => {
		const { Form, Label, TextEdit, VBox } = window.x4;

		window.mount( new VBox( { style: { height: "160px" }, content: [
			new Form( { id: "noflex-form", flex: false, content: new TextEdit( { label: "Field", labelWidth: 50 } ) } ),
			new Label( { id: "after-noflex", text: "just under the form" } ),
			new Form( { id: "flex-form", content: new Label( { text: "a Form by default: the free height" } ) } ),
		] } ) );

		const rectOf = ( selector: string ) => document.querySelector( selector ).getBoundingClientRect( );
		const noflex = rectOf( "#noflex-form" );
		const after = rectOf( "#after-noflex" );
		const flex = rectOf( "#flex-form" );
		const field = rectOf( "#noflex-form .x4textedit" );

		return {
			noflexHeight: Math.round( noflex.height ),
			holdsItsField: noflex.top <= field.top && field.bottom <= noflex.bottom + 1,
			labelUnder: after.top >= noflex.bottom - 1,
			flexHeight: Math.round( flex.height ),
		};
	} );

	assert.ok( boxes.noflexHeight > 0, JSON.stringify( boxes ) );
	assert.ok( boxes.holdsItsField, JSON.stringify( boxes ) );
	assert.ok( boxes.labelUnder, JSON.stringify( boxes ) );
	assert.ok( boxes.flexHeight > boxes.noflexHeight, JSON.stringify( boxes ) );
} );
