/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file label.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Label, aligned on the right by its class: al-right and right put their content on their right;
 * al-right puts its icon after its text.
 * Two labels with an icon, each wider than its content: #label-al-right and #label-right.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the two labels on the stage, stretched by their box.
 */
async function mountLabels( page: Page ) {
	await page.evaluate( ( ) => {
		const { Label, VBox } = window.x4;
		const dot = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>`;

		window.mount( new VBox( { content: [
			new Label( { id: "label-al-right", cls: "al-right", icon: dot, text: "al-right", style: { border: "1px dashed #888" } } ),
			new Label( { id: "label-right", cls: "right", icon: dot, text: "right", style: { border: "1px dashed #888" } } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountLabels } );

/**
 * How a label lays out its content: its justify-content, the space left on the right of its
 * content (px), and whether its icon is after its text.
 */
async function layoutOf( id: string ) {
	return tp.page.evaluate( ( labelId ) => {
		const label = document.getElementById( labelId );
		const box = label.getBoundingClientRect( );
		const text = label.querySelector( "#text" ).getBoundingClientRect( );
		const icon = label.querySelector( "#icon" ).getBoundingClientRect( );

		const contentLeft = Math.min( text.left, icon.left );
		const contentRight = Math.max( text.right, icon.right );
		const leftSpace = Math.round( contentLeft - box.left );
		const rightSpace = Math.round( box.right - contentRight );

		return {
			justify: getComputedStyle( label ).justifyContent,
			leftSpace,
			rightSpace,
			iconAfter: icon.left >= text.right - 1,
		};
	}, id );
}

test( "al-right: its content on its right, its icon after its text", async ( ) => {
	const layout = await layoutOf( "label-al-right" );

	// wider than its content: the space is on its left; up to 2px on the right, the border of
	// the label and the rounding of the boxes
	assert.ok( layout.leftSpace > 100, `space on the left: ${layout.leftSpace}` );
	assert.equal( layout.justify, "end" );
	assert.ok( layout.rightSpace <= 2, `space on the right: ${layout.rightSpace}` );
	assert.ok( layout.iconAfter, "its icon is before its text" );
} );

test( "right: its content on its right", async ( ) => {
	const layout = await layoutOf( "label-right" );

	// the space on its left, up to 2px on the right, as al-right
	assert.ok( layout.leftSpace > 100, `space on the left: ${layout.leftSpace}` );
	assert.equal( layout.justify, "end" );
	assert.ok( layout.rightSpace <= 2, `space on the right: ${layout.rightSpace}` );
} );
