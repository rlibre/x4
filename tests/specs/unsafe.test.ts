/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file unsafe.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The template tag unsafe: the values it writes, as a template does, escaped; null, undefined
 * and "" write nothing; an UnsafeHtml inside is kept. A Label given its result as text.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * What unsafe`<b>${value}</b>` writes, for each value (values passed as JSON).
 */
async function boldOf( values: unknown[] ): Promise<string[]> {
	return tp.page.evaluate( ( list ) => {
		const { unsafe } = window.x4;
		return list.map( value => unsafe`<b>${value}</b>`.toString( ) );
	}, values );
}

test( "0, false and [ 0, 1, 2 ] are written, as in a template", async ( ) => {
	const written = await boldOf( [ 0, false, [ 0, 1, 2 ] ] );
	assert.deepEqual( written, [ "<b>0</b>", "<b>false</b>", "<b>012</b>" ] );
} );

test( "NaN is written", async ( ) => {
	// NaN does not go through JSON: made in the page
	const written = await tp.page.evaluate( ( ) => {
		return window.x4.unsafe`<b>${NaN}</b>`.toString( );
	} );

	assert.equal( written, "<b>NaN</b>" );
} );

test( "null, undefined and \"\" write nothing", async ( ) => {
	// undefined does not go through JSON: made in the page
	const written = await tp.page.evaluate( ( ) => {
		const { unsafe } = window.x4;
		const values = [ null, undefined, "" ];
		return values.map( value => unsafe`<b>${value}</b>`.toString( ) );
	} );

	assert.deepEqual( written, [ "<b></b>", "<b></b>", "<b></b>" ] );
} );

test( "a text is escaped", async ( ) => {
	const written = await boldOf( [ "a<b" ] );
	assert.deepEqual( written, [ "<b>a&lt;b</b>" ] );
} );

test( "an UnsafeHtml inside is kept as it is", async ( ) => {
	const written = await tp.page.evaluate( ( ) => {
		const { unsafe } = window.x4;
		const inner = unsafe`<b>${0}</b>`;
		return unsafe`<i>${inner}</i>`.toString( );
	} );

	assert.equal( written, "<i><b>0</b></i>" );
} );

test( "a Label shows it: 0 and false written", async ( ) => {
	const html = await tp.page.evaluate( ( ) => {
		const { Label, unsafe } = window.x4;
		window.mount( new Label( { id: "unsafe-info", text: unsafe`<b>${0}</b> items, done: <b>${false}</b>` } ) );

		return document.getElementById( "unsafe-info" ).innerHTML;
	} );

	assert.ok( html.includes( "<b>0</b> items, done: <b>false</b>" ), html );
} );
