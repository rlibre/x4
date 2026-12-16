/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file slider.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Slider: the place of the thumb when min is not 0, the event change, and in a Form.
 * The form holds #level (min 10, max 20, value 10) and #balance (min -50, max 50, step 0.5,
 * value 0); the values of their events "change" are kept. The tests follow each other on the
 * same sliders.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form, Slider } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		sliderTest: {
			level: Slider;			// 10 to 20
			balance: Slider;		// -50 to 50, step 0.5
			form: Form;				// their form
			changes: number[];		// the values of their events "change", not read yet
		};
	}
}

/**
 * Puts on the stage the form and its two sliders.
 */
async function mountSliders( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, Slider } = window.x4;
		const changes: number[] = [];

		const keepChange = ( ev: { value: unknown } ) => {
			changes.push( ev.value as number );
		};

		const level = new Slider( { id: "level", name: "level", min: 10, max: 20, value: 10, change: keepChange } );
		const balance = new Slider( { id: "balance", name: "balance", min: -50, max: 50, step: 0.5, value: 0, change: keepChange } );
		const form = new Form( { flex: false, content: [ level, balance ] } );

		window.mount( form );
		window.sliderTest = { level, balance, form, changes };
	} );
}

const tp = usePage( { setup: mountSliders } );

/**
 * The values of the sliders, the place of their thumb (in % of the rail), the events "change"
 * since the last read.
 */
async function readSliders( ) {
	return tp.page.evaluate( ( ) => {
		const { level, balance, changes } = window.sliderTest;
		const thumbOf = ( id: string ) => {
			const thumb = document.querySelector<HTMLElement>( `#${id} .thumb` );
			return parseFloat( thumb.style.left );
		};

		return {
			level: level.getValue( ),
			levelThumb: thumbOf( "level" ),
			balance: balance.getValue( ),
			balanceThumb: thumbOf( "balance" ),
			changes: changes.splice( 0 ),
		};
	} );
}

/**
 * Whether two places in % are the same, to 0.01.
 */
function near( actual: number, expected: number ) {
	return Math.abs( actual - expected ) < 0.01;
}

test( "built: level 10 on 10..20 at 0%, balance 0 on -50..50 at 50%, no change", async ( ) => {
	const state = await readSliders( );

	assert.ok( near( state.levelThumb, 0 ), `level at ${state.levelThumb}%` );
	assert.ok( near( state.balanceThumb, 50 ), `balance at ${state.balanceThumb}%` );
	assert.deepEqual( state.changes, [ ] );
} );

test( "setValue( 15 ) by the code: at 50%, no change", async ( ) => {
	await tp.page.evaluate( ( ) => window.sliderTest.level.setValue( 15 ) );

	const state = await readSliders( );
	assert.ok( near( state.levelThumb, 50 ), `level at ${state.levelThumb}%` );
	assert.deepEqual( state.changes, [ ] );
} );

test( "ArrowRight on balance: 0.5, one change, at 50.5%", async ( ) => {
	await tp.page.locator( "#balance" ).focus( );
	await tp.page.keyboard.press( "ArrowRight" );

	const state = await readSliders( );
	assert.equal( state.balance, 0.5 );
	assert.deepEqual( state.changes, [ 0.5 ] );
	assert.ok( near( state.balanceThumb, 50.5 ), `balance at ${state.balanceThumb}%` );
} );

test( "a press at 3/4 of level: the thumb where the value is, the last change on it", async ( ) => {
	// pressed, then moved by one pixel: a drag
	const box = await tp.page.locator( "#level" ).boundingBox( );
	const x = box.x + box.width * 0.75;
	const y = box.y + box.height / 2;

	await tp.page.mouse.move( x, y );
	await tp.page.mouse.down( );
	await tp.page.mouse.move( x + 1, y );
	await tp.page.mouse.up( );

	const state = await readSliders( );
	const expected = ( state.level - 10 ) / ( 20 - 10 ) * 100;
	const last = state.changes.at( -1 );

	assert.ok( state.level > 15, `level ${state.level}` );
	assert.ok( near( state.levelThumb, expected ), `level ${state.level} at ${state.levelThumb}%` );
	assert.equal( last, state.level );
} );

test( "the form reads numbers; setValues( { level: 25 } ) on max 20: 20, at 100%", async ( ) => {
	const values = await tp.page.evaluate( ( ) => window.sliderTest.form.getValues( ) );
	await tp.page.evaluate( ( ) => window.sliderTest.form.setValues( { level: 25 } ) );

	const state = await readSliders( );
	assert.equal( typeof values.level, "number" );
	assert.equal( values.balance, 0.5 );
	assert.equal( state.level, 20 );
	assert.ok( near( state.levelThumb, 100 ), `level at ${state.levelThumb}%` );
} );
