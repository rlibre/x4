/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file router.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The Router: navigate( ) and the back button of the browser (popstate) call the same handler,
 * with the same path, the parameters decoded. Two routes: "/detail/:id", then "/*" for the rest.
 * One router for the file: each router listens to popstate as long as the page lives.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Router } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		routes: {
			router: Router;		// the router of this file
			calls: string[];	// one line per handler called: its route, its parameter, its path
		};
	}
}

/**
 * Makes the router of the file and its two routes.
 */
async function makeRoutes( page: Page ) {
	await page.evaluate( ( ) => {
		const router = new window.x4.Router( );
		const calls: string[] = [];

		router.get( "/detail/:id", ( params, path ) => {
			calls.push( "detail " + params.id + " " + path );
		} );

		router.get( "/*", ( params, path ) => {
			calls.push( "any " + params.wild + " " + path );
		} );

		window.routes = { router, calls };
	} );
}

const tp = usePage( { setup: makeRoutes } );

/**
 * Goes to uri by navigate( ): the handlers it called.
 */
async function callsOfNavigate( uri: string ): Promise<string[]> {
	return tp.page.evaluate( ( target ) => {
		window.routes.router.navigate( target );
		return window.routes.calls.splice( 0 );
	}, uri );
}

/**
 * Goes to uri, then to another route, then back to uri by the back button of the browser: the
 * handlers called by the back.
 */
async function callsOfBack( uri: string ): Promise<string[]> {
	await tp.page.evaluate( ( target ) => {
		window.routes.router.navigate( target );
		window.routes.router.navigate( "/other" );
		window.routes.calls.length = 0;
	}, uri );

	// popstate comes after the back: wait for its handler
	await tp.page.goBack( );
	await tp.page.waitForFunction( ( ) => window.routes.calls.length > 0 );

	return tp.page.evaluate( ( ) => window.routes.calls.splice( 0 ) );
}

test( "navigate calls the first route that matches, once", async ( ) => {
	const calls = await callsOfNavigate( "/detail/5" );
	assert.deepEqual( calls, ["detail 5 /detail/5"] );
} );

test( "back calls the same handler, with the same path", async ( ) => {
	const byNavigate = await callsOfNavigate( "/detail/5" );
	const byBack = await callsOfBack( "/detail/5" );
	assert.deepEqual( byBack, byNavigate );
} );

test( "a parameter is decoded, the same by navigate and by back", async ( ) => {
	const byNavigate = await callsOfNavigate( "/detail/café" );
	const byBack = await callsOfBack( "/detail/café" );

	assert.equal( byNavigate.length, 1 );
	assert.ok( byNavigate[0].startsWith( "detail café " ), byNavigate[0] );
	assert.deepEqual( byBack, byNavigate );
} );

test( "/* gets what the routes before it do not", async ( ) => {
	const calls = await callsOfNavigate( "/unknown/x" );
	assert.deepEqual( calls, ["any unknown/x /unknown/x"] );
} );
