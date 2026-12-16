/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file checkbox.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Checkbox and Switch in a Form: a boolean without value, the value with one. The looks of a
 * checkbox and of a radio with the class button: the size of their icon, and in the dark theme
 * their text read on their background.
 * The form: agree (no value), opt (value "opt-a"), duty (a Switch, value "yes"), flag (value
 * true), zero (value 0). The tests follow each other on the same components.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		checkForm: Form;		// the form of the checkboxes and the switch
	}
}

/**
 * Puts on the stage the form, the checkbox and the radio with the class button (normal and
 * with a small icon), and an outline button.
 */
async function mountChecks( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, Checkbox, Form, HBox, Radio, Stylesheet, Switch, VBox } = window.x4;
		const dot = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>`;

		// the size of an icon by a class of the application
		new Stylesheet( ).setRule( "tests-small-icon", ".tests-small-icon { --checkbox-button-icon-size: 16px; --radio-button-icon-size: 16px; }" );

		const form = new Form( { flex: false, content: [
			new Checkbox( { id: "agree", name: "agree", label: "Agree (no value)" } ),
			new Checkbox( { id: "opt", name: "opt", label: "Option (value \"opt-a\")", value: "opt-a" } ),
			new Switch( { id: "duty", name: "duty", label: "On duty (value \"yes\")", value: "yes" } ),
			new Checkbox( { id: "flag", name: "flag", label: "Flag (value true)", value: true } ),
			new Checkbox( { id: "zero", name: "zero", label: "Zero (value 0)", value: 0 } ),
		] } );

		const looks = new HBox( { content: [
			new Checkbox( { cls: "button", id: "check-button-a", label: "Bold", icon: dot, checked: true } ),
			new Checkbox( { cls: "button tests-small-icon", id: "check-small-icon", label: "Small icon", icon: dot } ),
			new Radio( { cls: "button", id: "radio-button-a", label: "Files", icon: dot, name: "looks", value: "a", checked: true } ),
			new Radio( { cls: "button tests-small-icon", id: "radio-small-icon", label: "Small icon", icon: dot, name: "small", value: "a" } ),
			new Button( { id: "outline-test", cls: "outline", label: "Outline" } ),
		] } );

		window.mount( new VBox( { content: [ form, looks ] } ) );
		window.checkForm = form;
	} );
}

const tp = usePage( { setup: mountChecks } );

/**
 * The values the form reads.
 */
async function formValues( ) {
	return tp.page.evaluate( ( ) => window.checkForm.getValues( ) );
}

test( "unchecked: false without a value, null with one", async ( ) => {
	const values = await formValues( );
	assert.deepEqual( values, { agree: false, opt: null, duty: null, flag: false, zero: null } );
} );

test( "checked by a click: true without a value, the value with one", async ( ) => {
	const ids = [ "agree", "opt", "duty", "flag", "zero" ];
	for( const id of ids ) {
		await tp.page.locator( `#${id} label` ).click( );
	}

	const values = await formValues( );
	assert.deepEqual( values, { agree: true, opt: "opt-a", duty: "yes", flag: true, zero: 0 } );
} );

test( "setValues: checked by the value, unchecked by null and false", async ( ) => {
	const checked = await tp.page.evaluate( ( ) => {
		const form = window.checkForm;
		form.setValues( { agree: true, opt: "opt-a", duty: null, flag: true } );
		form.setValues( { agree: false, opt: null, duty: "yes", flag: false } );

		const ids = [ "agree", "opt", "duty", "flag" ];
		return ids.map( id => document.querySelector<HTMLInputElement>( `#${id} input` ).checked );
	} );

	assert.deepEqual( checked, [ false, false, true, false ] );
} );

test( "a checkbox and a radio with the class button: their icon 24px, 16px by a class of the application", async ( ) => {
	const widths = await tp.page.evaluate( ( ) => {
		const widthOf = ( id: string ) => document.querySelector( `#${id} #icon` ).getBoundingClientRect( ).width;
		return {
			checkbox: widthOf( "check-button-a" ),
			checkboxSmall: widthOf( "check-small-icon" ),
			radio: widthOf( "radio-button-a" ),
			radioSmall: widthOf( "radio-small-icon" ),
		};
	} );

	assert.deepEqual( widths, { checkbox: 24, checkboxSmall: 16, radio: 24, radioSmall: 16 } );
} );

test( "dark theme: a checked checkbox and radio, a focused outline button, their text read on their background, their edge in its colour", async ( ) => {
	await tp.page.evaluate( ( ) => window.x4.Application.setTheme( "dark" ) );
	await tp.page.focus( "#outline-test" );

	// the transitions of the colours
	await tp.page.waitForTimeout( 600 );

	const looks = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;

		// the contrast of a text (WCAG) on the first background that is not transparent, from its
		// box up; and whether the edge of the box has the colour of the text
		const lookOf = ( selector: string ) => {
			const text = document.querySelector( selector );
			const box = text.closest( ".x4checkbox, .x4radio, .x4button" );

			let back = box;
			while( getComputedStyle( back ).backgroundColor === "rgba(0, 0, 0, 0)" ) {
				back = back.parentElement;
			}

			const textColor = new Color( getComputedStyle( text ).color );
			const backColor = new Color( getComputedStyle( back ).backgroundColor );
			const contrast = textColor.contrast( backColor );
			const edgeAsText = getComputedStyle( box ).borderTopColor === getComputedStyle( text ).color;

			return { contrast, edgeAsText };
		};

		return {
			checkbox: lookOf( "#check-button-a #text" ),
			radio: lookOf( "#radio-button-a #text" ),
			outline: lookOf( "#outline-test #label" ),
		};
	} );

	await tp.page.evaluate( ( ) => window.x4.Application.setTheme( "" ) );

	for( const [ name, look ] of Object.entries( looks ) ) {
		assert.ok( look.contrast >= 4.5, `${name}: contrast ${look.contrast}` );
		assert.ok( look.edgeAsText, `${name}: its edge is not in the colour of its text` );
	}
} );
