/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file textarea.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * SimpleTextArea and TextArea: no handle to resize by default, one with `resize`; the height of
 * the handle kept; never under one line nor one character. #comment is a SimpleTextArea of
 * 80px, #resizable a TextArea with resize: true and no height. Each test puts back the sizes
 * it changed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the two text areas on the stage, in a form that takes the height of its content.
 */
async function mountAreas( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, SimpleTextArea, TextArea } = window.x4;

		const comment = new SimpleTextArea( { id: "comment", name: "comment", value: "good", style: { height: "80px" } } );
		const resizable = new TextArea( { id: "resizable", label: "Resizable", name: "remark", resize: true } );

		window.mount( new Form( { flex: false, content: [ comment, resizable ] } ) );
	} );
}

const tp = usePage( { setup: mountAreas } );

test( "no handle by default; resize: true gives one in both directions", async ( ) => {
	const handles = await tp.page.evaluate( ( ) => {
		const comment = document.getElementById( "comment" );
		const area = document.querySelector( "#resizable textarea" );
		return { byDefault: getComputedStyle( comment ).resize, withResize: getComputedStyle( area ).resize };
	} );

	assert.deepEqual( handles, { byDefault: "none", withResize: "both" } );
} );

test( "without a height: 2 lines at least; the height of the handle is kept", async ( ) => {
	const heights = await tp.page.evaluate( ( ) => {
		const area = document.querySelector<HTMLElement>( "#resizable textarea" );
		const line = parseFloat( getComputedStyle( area ).lineHeight );
		const natural = area.getBoundingClientRect( ).height;

		// what the handle does: a height on the textarea
		area.style.height = "120px";
		const dragged = Math.round( area.getBoundingClientRect( ).height );
		area.style.height = "";

		return { line, natural, dragged };
	} );

	assert.ok( heights.natural >= 2 * heights.line, JSON.stringify( heights ) );
	assert.equal( heights.dragged, 120 );
} );

test( "a TextArea given a height: its textarea fills what its label leaves", async ( ) => {
	const sizes = await tp.page.evaluate( ( ) => {
		const box = document.getElementById( "resizable" );
		const area = document.querySelector( "#resizable textarea" );

		box.style.height = "200px";
		const filled = Math.round( area.getBoundingClientRect( ).height );
		const label = Math.round( box.querySelector( ".x4label" ).getBoundingClientRect( ).height );
		box.style.height = "";

		return { filled, label };
	} );

	assert.ok( sizes.filled + sizes.label >= 190, JSON.stringify( sizes ) );
} );

test( "never under one line in height nor one character in width", async ( ) => {
	const sizes = await tp.page.evaluate( ( ) => {
		const area = document.querySelector<HTMLElement>( "#resizable textarea" );
		const comment = document.getElementById( "comment" );
		const line = parseFloat( getComputedStyle( area ).lineHeight );

		// the handle pulled to 2 x 2
		area.style.height = "2px";
		area.style.width = "2px";
		const tiny = area.getBoundingClientRect( );
		area.style.height = "";
		area.style.width = "";

		// alone, with a height too small
		comment.style.height = "3px";
		const alone = comment.getBoundingClientRect( ).height;
		comment.style.height = "80px";

		return { line, tinyWidth: tiny.width, tinyHeight: tiny.height, alone };
	} );

	// one line, 2 x 4px of padding and 2 x 1px of border; lineHeight is rounded (16.1 for 16.09)
	const least = sizes.line + 9.5;

	assert.ok( sizes.tinyHeight >= least, JSON.stringify( sizes ) );
	assert.ok( sizes.alone >= least, JSON.stringify( sizes ) );
	assert.ok( sizes.tinyWidth > 10, JSON.stringify( sizes ) );
} );
