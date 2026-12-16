/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file state.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * makeState and the methods of an array that move its elements (shift, reverse): after them, a
 * change of an element gives one event, on the path where the element is now; the raw array
 * holds plain objects, not proxies.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "after shift, a change of an element: one event, on the path where it is now", async ( ) => {
	const paths = await tp.page.evaluate( ( ) => {
		const s = window.x4.makeState( { items: [{ n: 1 }, { n: 2 }, { n: 3 }] } );

		// read once: the proxy of {n:2} is made at items[1]
		s.items[1].n;
		s.items.shift( );

		const changed: string[] = [];
		s.on( "change", e => {
			changed.push( e.path );
		} );

		// {n:2} is now at items[0]
		s.items[0].n = 5;
		return changed;
	} );

	assert.deepEqual( paths, ["items[0].n"] );
} );

test( "after reverse, a change of an element: one event, on the path where it is now", async ( ) => {
	const paths = await tp.page.evaluate( ( ) => {
		const s = window.x4.makeState( { items: [{ n: 1 }, { n: 2 }, { n: 3 }] } );

		// read once: the proxy of {n:3} is made at items[2]
		s.items[2].n;
		s.items.reverse( );

		const changed: string[] = [];
		s.on( "change", e => {
			changed.push( e.path );
		} );

		// {n:3} is now at items[0]
		s.items[0].n = 7;
		return changed;
	} );

	assert.deepEqual( paths, ["items[0].n"] );
} );

test( "after shift and reverse, the raw array holds the values written", async ( ) => {
	const json = await tp.page.evaluate( ( ) => {
		const raw = { items: [{ n: 1 }, { n: 2 }, { n: 3 }] };
		const s = window.x4.makeState( raw );

		s.items.shift( );
		s.items[0].n = 5;
		s.items.reverse( );
		s.items[0].n = 7;

		// the array of raw is the one of the state: the root only is copied
		return JSON.stringify( raw.items );
	} );

	assert.equal( json, '[{"n":7},{"n":5}]' );
} );

test( "an object written back where it is: no event", async ( ) => {
	const paths = await tp.page.evaluate( ( ) => {
		const s = window.x4.makeState( { items: [{ n: 1 }, { n: 2 }] } );

		const changed: string[] = [];
		s.on( "change", e => {
			changed.push( e.path );
		} );

		s.items[0] = s.items[0];
		return changed;
	} );

	assert.deepEqual( paths, [] );
} );
