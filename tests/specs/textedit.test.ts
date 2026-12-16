/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file textedit.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * TextEdit: its props go to the box or to the input, not to both. "Memo" has a style, a tooltip
 * and dom_events keydown and focus that count their calls; "Tall row" is in a row higher than
 * it. The tests follow each other on the same fields.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		textEditCounts: { keydown: number, focus: number };	// the calls of the dom_events of "Memo"
	}
}

/**
 * Puts the two TextEdit on the stage, in a form, with the tooltips of x4 started.
 */
async function mountFields( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, HBox, TextEdit, initTooltips } = window.x4;
		const counts = { keydown: 0, focus: 0 };

		initTooltips( );

		const memo = new TextEdit( {
			id: "textedit", name: "memo", label: "Memo", labelWidth: 60,
			style: { margin: "8px 0" }, tooltip: "a TextEdit",
			dom_events: {
				keydown: ( ) => {
					counts.keydown++;
				},
				focus: ( ) => {
					counts.focus++;
				},
			},
		} );

		const tall = new TextEdit( { id: "textedit-tall", label: "Tall row", labelWidth: 60, value: "stretched" } );
		const tallRow = new HBox( { style: { minHeight: "48px" }, content: tall } );

		window.mount( new Form( { flex: false, content: [ memo, tallRow ] } ) );
		window.textEditCounts = counts;
	} );
}

const tp = usePage( { setup: mountFields } );

test( "its style goes to the box, not to the input", async ( ) => {
	const margins = await tp.page.evaluate( ( ) => {
		const box = document.getElementById( "textedit" );
		const input = box.querySelector( "input" );
		return { box: getComputedStyle( box ).marginTop, input: input.style.margin };
	} );

	assert.deepEqual( margins, { box: "8px", input: "" } );
} );

test( "its tooltip, on the box: shown once over its label", async ( ) => {
	await tp.page.locator( "#textedit #label" ).hover( );
	await tp.page.waitForTimeout( 600 );

	const shown = await tp.page.evaluate( ( ) => {
		const tips = [ ...document.querySelectorAll<HTMLElement>( ".x4tooltip" ) ];
		const visible = tips.filter( tip => tip.isConnected && tip.offsetParent !== null );
		return visible.map( tip => tip.textContent );
	} );

	// away from the field, for the tests after
	await tp.page.mouse.move( 900, 550 );

	assert.equal( shown.length, 1 );
	assert.ok( shown[0].includes( "a TextEdit" ), shown[0] );
} );

test( "its dom_events go to the input: one focus, one keydown per key", async ( ) => {
	await tp.page.locator( "#textedit input" ).click( );
	await tp.page.keyboard.type( "abc" );

	const counts = await tp.page.evaluate( ( ) => window.textEditCounts );
	assert.deepEqual( counts, { keydown: 3, focus: 1 } );
} );

test( "in a row higher than it: its field goes down to its line", async ( ) => {
	const bottoms = await tp.page.evaluate( ( ) => {
		const edit = document.querySelector( "#textedit-tall > #edit" ).getBoundingClientRect( );
		const input = document.querySelector( "#textedit-tall input" ).getBoundingClientRect( );
		return { edit: edit.bottom, input: input.bottom };
	} );

	// the line is the border of 1px of its zone
	assert.equal( bottoms.edit - bottoms.input, 1 );
} );
