/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file input-wheel.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The wheel on an Input of type number that has the focus: min, max, step, an empty field.
 * #wheel: min 0, max 5, step 0.5, empty; #price: step 0.01, value 10. The tests follow each
 * other on the same fields.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the two fields on the stage, in a form.
 */
async function mountFields( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, Input } = window.x4;

		window.mount( new Form( { flex: false, content: [
			new Input( { type: "number", id: "wheel", name: "wheel", min: 0, max: 5, step: 0.5, placeholder: "wheel: 0 to 5" } ),
			new Input( { type: "number", id: "price", name: "price", step: 0.01, value: 10 } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountFields } );

/**
 * Turns the wheel by some notches over the middle of a field, up or down: the text of the
 * field after them.
 */
async function turnWheel( selector: string, notches: number, up: boolean ) {
	const field = tp.page.locator( selector );
	const box = await field.boundingBox( );
	const deltaY = up ? -100 : 100;

	await tp.page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
	for( let i = 0; i < notches; i++ ) {
		await tp.page.mouse.wheel( 0, deltaY );
	}

	// the wheel events of the mouse are dispatched after it returns
	await tp.page.waitForTimeout( 100 );
	return field.inputValue( );
}

test( "empty, one notch up: a value of the step, 0.5", async ( ) => {
	await tp.page.locator( "#wheel" ).focus( );
	assert.equal( await turnWheel( "#wheel", 1, true ), "0.5" );
} );

test( "20 notches up: 5.0, the max, with the decimal of the step", async ( ) => {
	assert.equal( await turnWheel( "#wheel", 20, true ), "5.0" );
} );

test( "30 notches down: 0.0, the min", async ( ) => {
	assert.equal( await turnWheel( "#wheel", 30, false ), "0.0" );
} );

test( "step 0.01, one notch up: 10.01, its decimals kept", async ( ) => {
	await tp.page.locator( "#price" ).focus( );
	assert.equal( await turnWheel( "#price", 1, true ), "10.01" );
} );
