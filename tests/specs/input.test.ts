/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file input.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Input: the decimals of a number by its step, placeholder and readonly by type, the radios of
 * a form that is not in a component or not in the document, null and undefined that empty the
 * field, and required on a checkbox, a group of radios and a text. setValue takes a string:
 * a number given to it is out of its type, not tested.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "a number shows the decimals of its step, 4 at most", async ( ) => {
	const shown = await tp.page.evaluate( ( ) => {
		// the text of a number field of this step and this value
		const textOf = ( step: number, value: number ) => {
			const input = new window.x4.Input( { type: "number", step, value } );
			return ( input.dom as HTMLInputElement ).value;
		};

		return {
			"0.25": textOf( 0.25, 1.25 ),
			"2.5": textOf( 2.5, 2.5 ),
			"0.1": textOf( 0.1, 1.23 ),
			"2": textOf( 2, 3 ),
			"0.00001": textOf( 0.00001, 1.123456 ),
			"0.01": textOf( 0.01, 10 ),
			"0.3": textOf( 0.3, 0.9 ),
		};
	} );

	assert.deepEqual( shown, {
		"0.25": "1.25",
		"2.5": "2.5",
		"0.1": "1.2",
		"2": "3",
		"0.00001": "1.1235",
		"0.01": "10.00",
		"0.3": "0.9",
	} );
} );

test( "placeholder on a number, not on a date; readonly on a date and a time", async ( ) => {
	const attrs = await tp.page.evaluate( ( ) => {
		const { Input } = window.x4;
		return {
			numberPlaceholder: new Input( { type: "number", placeholder: "0,00" } ).dom.getAttribute( "placeholder" ),
			datePlaceholder: new Input( { type: "date", placeholder: "x" } ).dom.getAttribute( "placeholder" ),
			dateReadonly: new Input( { type: "date", readonly: true } ).dom.hasAttribute( "readonly" ),
			timeReadonly: new Input( { type: "time", readonly: true } ).dom.hasAttribute( "readonly" ),
		};
	} );

	assert.deepEqual( attrs, {
		numberPlaceholder: "0,00",
		datePlaceholder: null,
		dateReadonly: true,
		timeReadonly: true,
	} );
} );

test( "the radios of a form: getValues gives the checked one, under a div or out of the document", async ( ) => {
	const values = await tp.page.evaluate( ( ) => {
		const { Form, Input } = window.x4;

		// a form of two radios, S checked
		const makeForm = ( ) => new Form( { content: [
			new Input( { type: "radio", name: "size", value: "S", checked: true } ),
			new Input( { type: "radio", name: "size", value: "L" } ),
		] } );

		// under a div of the document that is not a component
		const div = document.createElement( "div" );
		document.body.appendChild( div );
		const inDiv = makeForm( );
		div.appendChild( inDiv.dom );
		const underDiv = inDiv.getValues( );
		div.remove( );

		// never in the document
		const outside = makeForm( ).getValues( );

		return { underDiv: underDiv.size, outside: outside.size };
	} );

	assert.deepEqual( values, { underDiv: "S", outside: "S" } );
} );

test( "null and undefined empty the field, by setValue and by the form", async ( ) => {
	const texts = await tp.page.evaluate( ( ) => {
		const { Form, Input } = window.x4;
		const input = new Input( { name: "name", value: "a text" } );
		const form = new Form( { content: input } );
		const field = input.dom as HTMLInputElement;

		input.setValue( null );
		const byNull = field.value;

		input.setValue( "a text" );
		input.setValue( undefined );
		const byUndefined = field.value;

		input.setValue( "a text" );
		form.setValues( { name: null } );
		const byForm = field.value;

		return { byNull, byUndefined, byForm };
	} );

	assert.deepEqual( texts, { byNull: "", byUndefined: "", byForm: "" } );
} );

test( "required: a checkbox, a group of radios, a text are valid once checked or filled", async ( ) => {
	const validity = await tp.page.evaluate( ( ) => {
		const { Input } = window.x4;

		// in a form element of its own: the radios of a group are found in it
		const form = document.createElement( "form" );
		document.body.appendChild( form );

		const add = ( props: ConstructorParameters<typeof Input>[0] ) => {
			const input = new Input( props );
			form.appendChild( input.dom );
			return input;
		};

		const plain = add( { type: "checkbox", name: "plain", required: true } );
		const yes = add( { type: "checkbox", name: "yes", value: "yes", required: true } );
		const radioA = add( { type: "radio", name: "group", value: "a", required: true } );
		const radioB = add( { type: "radio", name: "group", value: "b", required: true } );
		const text = add( { type: "text", name: "text", required: true } );

		const before = {
			plain: plain.isValid( ),
			yes: yes.isValid( ),
			radios: [ radioA.isValid( ), radioB.isValid( ) ],
			text: text.isValid( ),
		};

		plain.setCheck( true );
		yes.setCheck( true );
		radioB.setCheck( true );
		text.setValue( "abc" );

		const after = {
			plain: plain.isValid( ),
			yes: yes.isValid( ),
			radios: [ radioA.isValid( ), radioB.isValid( ) ],
			text: text.isValid( ),
		};

		form.remove( );
		return { before, after };
	} );

	assert.deepEqual( validity.before, { plain: false, yes: false, radios: [ false, false ], text: false } );
	assert.deepEqual( validity.after, { plain: true, yes: true, radios: [ true, true ], text: true } );
} );
