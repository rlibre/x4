/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file svgloader.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * svgLoader: a file not found, a file found, each loaded once.
 * The two svg are answered by Playwright (page.route) at http://x4test.local/, after 50 ms:
 * "missing.svg" a 404, "found.svg" an svg; the route counts what the page asks. The page is a
 * file: the answers allow its origin (CORS).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page, Route } from "playwright";
import { usePage } from "../lib/page.ts";

const BASE = "http://x4test.local/";
const MISSING = BASE + "missing.svg";
const FOUND = BASE + "found.svg";
const FOUND_SVG = "<svg data-name=\"found.svg\"></svg>";

// the svg asked to the network, by their name, counted by the route
const asked: string[] = [];

/**
 * Answers the two svg of the test, after 50 ms, so that the loads asked meanwhile wait for it.
 */
async function answerSvg( route: Route ) {
	const name = new URL( route.request( ).url( ) ).pathname.slice( 1 );
	const corsHeaders = { "access-control-allow-origin": "*" };
	asked.push( name );

	await new Promise( resolve => setTimeout( resolve, 50 ) );

	if( name === "found.svg" ) {
		await route.fulfill( { status: 200, contentType: "image/svg+xml", headers: corsHeaders, body: FOUND_SVG } );
		return;
	}

	await route.fulfill( { status: 404, headers: corsHeaders, body: "" } );
}

/**
 * Sends the requests of x4test.local to answerSvg.
 */
async function routeSvg( page: Page ) {
	await page.route( BASE + "**", answerSvg );
}

const tp = usePage( { setup: routeSvg } );

/**
 * How three loads of a file end: two asked at once, then one asked after them; "resolved <svg>",
 * "rejected", or "pending" after 500 ms.
 */
async function loadThrice( url: string ): Promise<string[]> {
	return tp.page.evaluate( async ( file ) => {
		const { svgLoader } = window.x4;

		// how a load ends, or "pending" when it does not
		const ending = ( load: Promise<string> ) => {
			const timeout = new Promise<string>( resolve => setTimeout( ( ) => resolve( "pending" ), 500 ) );
			const settled = load.then( svg => "resolved " + svg, ( ) => "rejected" );
			return Promise.race( [ settled, timeout ] );
		};

		const first = svgLoader.load( file );
		const second = svgLoader.load( file );
		const during = [ await ending( first ), await ending( second ) ];
		const after = await ending( svgLoader.load( file ) );

		return [ ...during, after ];
	}, url );
}

/**
 * The times a file was asked to the network.
 */
function askedCount( name: string ) {
	return asked.filter( file => file === name ).length;
}

/**
 * Takes the console errors of the page: the 404 of missing.svg, which the browser writes there.
 */
function take404( ) {
	const errors = tp.consoleErrors.splice( 0 );
	const others = errors.filter( text => !text.includes( "404" ) );
	assert.deepEqual( others, [ ] );
}

test( "a file not found: the two loads asked meanwhile and the one asked after are rejected; asked once", async ( ) => {
	const endings = await loadThrice( MISSING );
	take404( );

	assert.deepEqual( endings, [ "rejected", "rejected", "rejected" ] );
	assert.equal( askedCount( "missing.svg" ), 1 );
} );

test( "an Icon on a file not found stays empty: no \"null\" in it", async ( ) => {
	const got = await tp.page.evaluate( async ( file ) => {
		const { Icon } = window.x4;
		const icon = new Icon( { iconId: file } );

		// the load rejected at once: missing.svg is known as not found
		await new Promise( resolve => setTimeout( resolve, 100 ) );
		return { html: icon.dom.innerHTML, children: icon.dom.childNodes.length };
	}, MISSING );

	assert.equal( got.children, 0 );
	assert.ok( !got.html.includes( "null" ), got.html );
} );

test( "a file found: the two loads get it, the one asked after from the cache", async ( ) => {
	const endings = await loadThrice( FOUND );
	const svg = "resolved " + FOUND_SVG;

	assert.deepEqual( endings, [ svg, svg, svg ] );
	assert.equal( askedCount( "found.svg" ), 1 );
} );
