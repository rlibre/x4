/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file button-autorepeat.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Button autorepeat: how many plain clicks a press gives.
 * #repeat-button, held, clicks 500 ms after the press, then repeats every 100 ms; its clicks are
 * kept, "c" for a plain click, "rN" for the repeat N.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		repeatClicks: string[];		// the clicks of #repeat-button, "c" or "rN"
	}
}

/**
 * Puts #repeat-button on the stage, the timers of the page on the clock of Playwright.
 */
async function mountButton( page: Page ) {
	// the time of a press is what is tested: a clock the test moves, exact whatever the load of
	// the machine, before the button makes its timers
	await page.clock.install( );

	await page.evaluate( ( ) => {
		const { Button } = window.x4;
		const clicks: string[] = [];

		const button = new Button( {
			id: "repeat-button", label: "Hold me", autorepeat: 100,
			click: ( ev ) => {
				const entry = ev.repeat ? "r" + ev.repeat : "c";
				clicks.push( entry );
			},
		} );

		window.mount( button );
		window.repeatClicks = clicks;
	} );
}

const tp = usePage( { setup: mountButton } );

/**
 * Presses the button for some ms: its clicks, those after the release included.
 */
async function press( ms: number ) {
	await tp.page.evaluate( ( ) => {
		window.repeatClicks.length = 0;
	} );

	const box = await tp.page.locator( "#repeat-button" ).boundingBox( );
	await tp.page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );

	// held ms on the clock of the page
	await tp.page.mouse.down( );
	await tp.page.clock.runFor( ms );
	await tp.page.mouse.up( );

	// a click that would come late, after the release
	await tp.page.clock.runFor( 300 );

	return tp.page.evaluate( ( ) => window.repeatClicks );
}

test( "a short press (released before 500 ms): one click", async ( ) => {
	assert.deepEqual( await press( 100 ), [ "c" ] );
} );

test( "held 1 s: one plain click, then the repeats; no click at the release", async ( ) => {
	const clicks = await press( 1000 );

	const plain = clicks.filter( click => click === "c" );
	const repeats = clicks.filter( click => click.startsWith( "r" ) );
	const last = clicks.at( -1 );

	assert.equal( plain.length, 1, clicks.join( " " ) );
	assert.ok( repeats.length >= 3, clicks.join( " " ) );
	assert.ok( last.startsWith( "r" ), clicks.join( " " ) );
} );

test( "held 550 ms (released before the first repeat): one click", async ( ) => {
	assert.deepEqual( await press( 550 ), [ "c" ] );
} );
