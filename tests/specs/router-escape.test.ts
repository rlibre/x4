/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file router-escape.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * parseRoute: the characters of a fixed segment are themselves, not the syntax of a regex
 * (".", "+", parentheses), also after a parameter.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * Whether the pattern of the route matches each path; the message when the route cannot be
 * made.
 */
async function matchesOf( route: string, paths: string[] ): Promise<boolean[] | string> {
	return tp.page.evaluate( ( [ uri, list ] ) => {
		try {
			const pattern = window.x4.parseRoute( uri ).pattern;
			return list.map( path => pattern.test( path ) );
		}
		catch( e ) {
			return "thrown: " + e.message;
		}
	}, [ route, paths ] as const );
}

test( "a dot: /file.json matches /file.json, not /fileXjson", async ( ) => {
	const matches = await matchesOf( "/file.json", [ "/file.json", "/fileXjson" ] );
	assert.deepEqual( matches, [ true, false ] );
} );

test( "a plus: /a+b matches /a+b, not /aab", async ( ) => {
	const matches = await matchesOf( "/a+b", [ "/a+b", "/aab" ] );
	assert.deepEqual( matches, [ true, false ] );
} );

test( "parentheses: /(x) matches /(x), not /x", async ( ) => {
	const matches = await matchesOf( "/(x)", [ "/(x)", "/x" ] );
	assert.deepEqual( matches, [ true, false ] );
} );

test( "/c++ is a route, that matches /c++", async ( ) => {
	const matches = await matchesOf( "/c++", [ "/c++" ] );
	assert.deepEqual( matches, [ true ] );
} );

test( "after a parameter: /doc/:name.tar.gz gives name a for /doc/a.tar.gz, does not match /doc/a.tarXgz", async ( ) => {
	const found = await tp.page.evaluate( ( ) => {
		const pattern = window.x4.parseRoute( "/doc/:name.tar.gz" ).pattern;
		const parts = pattern.exec( "/doc/a.tar.gz" );

		let name = null;
		if( parts ) {
			name = parts[1];
		}

		return { name, other: pattern.test( "/doc/a.tarXgz" ) };
	} );

	assert.deepEqual( found, { name: "a", other: false } );
} );
