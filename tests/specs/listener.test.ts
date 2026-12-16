/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file listener.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * EventSource.fire and a listener that throws: fire returns, the error goes to console.error,
 * the next listeners are called; the one that fires never gets the error.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "a listener alone that throws: fire returns, the error goes to console.error", async ( ) => {
	const fireReturned = await tp.page.evaluate( ( ) => {
		const source = new window.x4.EventSource( );
		source.addListener( "alone", ( ) => {
			throw new Error( "listener alone" );
		} );

		// an error of the listener that reached here would end the evaluate
		source.fire( "alone", { } );
		return true;
	} );

	const logged = tp.consoleErrors.splice( 0 );

	assert.ok( fireReturned );
	assert.ok( logged.some( text => text.includes( "listener alone" ) ), logged.join( "\n" ) );
} );

test( "two listeners, the first one throws: fire returns, the second one is called", async ( ) => {
	const secondCalled = await tp.page.evaluate( ( ) => {
		const source = new window.x4.EventSource( );
		let called = false;

		source.addListener( "two", ( ) => {
			throw new Error( "first of two" );
		} );

		source.addListener( "two", ( ) => {
			called = true;
		} );

		source.fire( "two", { } );
		return called;
	} );

	const logged = tp.consoleErrors.splice( 0 );

	assert.ok( secondCalled );
	assert.ok( logged.some( text => text.includes( "first of two" ) ), logged.join( "\n" ) );
} );
