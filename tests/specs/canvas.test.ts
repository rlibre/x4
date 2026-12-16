/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file canvas.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Canvas: its <canvas> in its own box. A Canvas #canvas-demo (240 x 80, a dashed border) under a
 * label, in a Panel (position: relative); its paint_cb draws a frame and a cross.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the Panel, its label and its Canvas on the stage.
 */
async function mountCanvas( page: Page ) {
	await page.evaluate( ( ) => {
		const { Canvas, Label, Panel } = window.x4;

		const canvas = new Canvas( {
			id: "canvas-demo", width: 240, height: 80, clear: true,
			style: { border: "1px dashed #888" },
			paint_cb: ctx => {
				ctx.strokeStyle = "#c0392b";
				ctx.strokeRect( 1, 1, ctx.width - 1, ctx.height - 1 );

				ctx.beginPath( );
				ctx.moveTo( 1, 1 );
				ctx.lineTo( ctx.width, ctx.height );
				ctx.moveTo( ctx.width, 1 );
				ctx.lineTo( 1, ctx.height );
				ctx.stroke( );
			},
		} );

		const label = new Label( { text: "the canvas is under this label" } );
		window.mount( new Panel( { title: "Canvas", width: 280, content: [ label, canvas ] } ) );
	} );

	await page.waitForSelector( "#canvas-demo canvas" );
}

const tp = usePage( { setup: mountCanvas } );

/**
 * Where the <canvas> is in the Canvas and under the label, its size, and the most opaque pixel
 * around its center.
 */
async function readCanvas( ) {
	return tp.page.evaluate( ( ) => {
		const box = document.getElementById( "canvas-demo" );
		const canvas = box.querySelector( "canvas" );
		const label = box.previousElementSibling;

		const boxRect = box.getBoundingClientRect( );
		const canvasRect = canvas.getBoundingClientRect( );
		const labelRect = label.getBoundingClientRect( );

		// the inside of the box: its rect without its border
		const insideLeft = boxRect.left + box.clientLeft;
		const insideTop = boxRect.top + box.clientTop;

		// the most opaque pixel around the center, where the two lines of the cross meet
		const ctx = canvas.getContext( "2d" );
		const center = ctx.getImageData( canvas.width / 2 - 2, canvas.height / 2 - 2, 4, 4 ).data;
		let alpha = 0;
		for( let i = 3; i < center.length; i += 4 ) {
			alpha = Math.max( alpha, center[i] );
		}

		return {
			position: getComputedStyle( box ).position,
			dx: Math.round( canvasRect.left - insideLeft ),
			dy: Math.round( canvasRect.top - insideTop ),
			width: Math.round( canvasRect.width ),
			height: Math.round( canvasRect.height ),
			clientWidth: box.clientWidth,
			clientHeight: box.clientHeight,
			underLabel: canvasRect.top >= labelRect.bottom - 1,
			alpha,
		};
	} );
}

test( ".x4canvas is position: relative", async ( ) => {
	const got = await readCanvas( );
	assert.equal( got.position, "relative" );
} );

test( "its <canvas> is at the top left of the Canvas, under the label, not of the Panel", async ( ) => {
	const got = await readCanvas( );

	assert.deepEqual( { dx: got.dx, dy: got.dy }, { dx: 0, dy: 0 } );
	assert.ok( got.underLabel, "the <canvas> is not under the label" );
} );

test( "its <canvas> has the size of the inside of the Canvas", async ( ) => {
	const got = await readCanvas( );

	assert.equal( got.width, got.clientWidth );
	assert.equal( got.height, got.clientHeight );
} );

test( "paint_cb draws: the center of the cross is painted", async ( ) => {
	const got = await readCanvas( );
	assert.ok( got.alpha > 0, `alpha ${got.alpha}` );
} );
