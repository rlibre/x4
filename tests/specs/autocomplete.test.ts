/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file autocomplete.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * AutoComplete under minChars, and the autocomplete of the browser in a Form.
 * The form #town-form, in autoComplete: false, holds #autocomplete (minChars 2, the cities of
 * the fixtures that start with the text). The tests follow each other on the same field.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		autoCompleteForm: Form;		// the form of the field, without the autocomplete of the browser
	}
}

/**
 * Puts on the stage the form and its AutoComplete.
 */
async function mountForm( page: Page ) {
	await page.evaluate( ( ) => {
		const { AutoComplete, Form } = window.x4;
		const { CITIES } = window.fixtures;

		const town = new AutoComplete( {
			id: "autocomplete", name: "town", label: "Town", labelWidth: 50, minChars: 2,
			search: ( ev ) => {
				const text = ev.text.toLowerCase( );
				const found = CITIES.filter( city => city.toLowerCase( ).startsWith( text ) );
				ev.setItems( found.map( ( city, i ) => ( { id: i, text: city } ) ) );
			},
		} );

		const form = new Form( { id: "town-form", flex: false, autoComplete: false, content: town } );

		window.mount( form );
		window.autoCompleteForm = form;
	} );
}

const tp = usePage( { setup: mountForm } );

/**
 * The suggestions shown, [] when the list of the AutoComplete (a DropdownList of class
 * autocomplete) is closed.
 */
async function shownSuggestions( ) {
	return tp.page.evaluate( ( ) => {
		const lists = [ ...document.querySelectorAll<HTMLElement>( ".x4dropdownlist.autocomplete" ) ];
		const open = lists.find( list => {
			const seen = !list.classList.contains( "x4hidden" ) && list.getBoundingClientRect( ).height > 0;
			return list.isConnected && seen;
		} );

		if( !open ) {
			return [];
		}

		const lines = open.innerText.split( "\n" );
		return lines.filter( line => line !== "" );
	} );
}

test( "\"Ly\" typed: Lyon suggested", async ( ) => {
	await tp.page.locator( "#autocomplete input" ).click( );
	await tp.page.keyboard.type( "Ly" );

	// the search waits 250 ms after the last key
	await tp.page.waitForTimeout( 500 );

	assert.deepEqual( await shownSuggestions( ), [ "Lyon" ] );
} );

test( "erased under minChars: the list closed", async ( ) => {
	await tp.page.keyboard.press( "Backspace" );
	await tp.page.keyboard.press( "Backspace" );
	await tp.page.waitForTimeout( 100 );

	assert.deepEqual( await shownSuggestions( ), [ ] );
} );

test( "↓ on the empty field: a new search, every city, not the suggestions of \"Ly\"", async ( ) => {
	await tp.page.keyboard.press( "ArrowDown" );
	await tp.page.waitForTimeout( 100 );

	const shown = await shownSuggestions( );
	await tp.page.keyboard.press( "Escape" );

	assert.equal( shown.length, 5 );
} );

test( "autoComplete false: autocomplete=\"off\" on the <form>, none on its fields, an added field too", async ( ) => {
	const form = await tp.page.evaluate( ( ) => {
		const { TextEdit } = window.x4;
		window.autoCompleteForm.appendContent( new TextEdit( { name: "added1", label: "added1", labelWidth: 50 } ) );

		const dom = document.getElementById( "town-form" );
		const fields = [ ...dom.querySelectorAll( "input" ) ];
		const withOwn = fields.filter( field => field.hasAttribute( "autocomplete" ) );

		return {
			attr: dom.getAttribute( "autocomplete" ),
			fields: fields.length,
			own: withOwn.length,
			added: dom.querySelector( "input[name=added1]" ) !== null,
		};
	} );

	assert.equal( form.attr, "off" );
	assert.ok( form.added, "the field was not added" );
	assert.equal( form.fields, 2 );
	assert.equal( form.own, 0 );
} );
