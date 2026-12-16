/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file page.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The test page for the tests of a file: usePage( ) at the top of the file opens it before
 * its first test and closes it after the last one. The page is the build of src/ (npm run build).
 */

import { before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, type Browser, type Page } from "playwright";

// the folder tests/, from lib/
const ROOT = fileURLToPath( new URL( "..", import.meta.url ) );
const PAGE_URL = pathToFileURL( ROOT + "bin/index.html" ).href;
const SHOTS = ROOT + "shots/";

/**
 * The test page given to the tests of a file.
 */
export interface TestPage {
	page: Page;					// the page, opened before the first test of the file
	consoleErrors: string[];	// the console.error of the page not taken yet: a test that expects some takes them (splice)
	shots: string;				// the folder of the screenshots, ignored by git
}

/**
 * What a file of tests may ask of its page.
 */
export interface PageOptions {
	viewport?: { width: number, height: number };	// 1000 x 600 when not given
	hasTouch?: boolean;								// true: a touch screen, for page.touchscreen
	timezoneId?: string;							// the time zone of the page ("Europe/Paris"); the one of the machine when not given
	setup?: ( page: Page ) => Promise<void>;		// called once the page is open, before the first test
}

/**
 * Opens the test page for the tests of this file (one browser, one page), closes it after them.
 * After each test, fails it when the page had an uncaught error or a console.error that the
 * test did not take.
 * A setup of the file goes in options.setup: two `before` of a file do not wait for each other.
 */
export function usePage( options: PageOptions = { } ): TestPage {

	let browser: Browser = null;
	const pageErrors: string[] = [];		// the uncaught errors of the page, since the last test
	const tp: TestPage = { page: null, consoleErrors: [], shots: SHOTS };
	const viewport = options.viewport ?? { width: 1000, height: 600 };

	// one browser and one page for the tests of the file, their errors collected
	before( async ( ) => {
		browser = await chromium.launch( );
		tp.page = await browser.newPage( {
			viewport,
			hasTouch: options.hasTouch,
			timezoneId: options.timezoneId,
		} );

		tp.page.on( "pageerror", e => {
			pageErrors.push( e.message );
		} );

		tp.page.on( "console", m => {
			if( m.type( ) === "error" ) {
				tp.consoleErrors.push( m.text( ) );
			}
		} );

		// the stage is empty until a test mounts something: no height, so it is waited for in
		// the document, not visible
		await tp.page.goto( PAGE_URL );
		await tp.page.waitForSelector( "#stage", { state: "attached" } );

		// then what the file prepares for all its tests
		if( options.setup ) {
			await options.setup( tp.page );
		}
	} );

	// a browser that could not start has nothing to close
	after( async ( ) => {
		if( browser ) {
			await browser.close( );
		}
	} );

	// a test that left an error in the page fails; the next one starts with none
	afterEach( ( ) => {
		const uncaught = pageErrors.splice( 0 );
		const untaken = tp.consoleErrors.splice( 0 );

		assert.deepEqual( uncaught, [], "uncaught errors in the page" );
		assert.deepEqual( untaken, [], "console.error of the page that the test did not take" );
	} );

	return tp;
}
