/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file image.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Image, the prop lazy: its <img> loaded when it nears the view (loading="lazy").
 * Two images of the same square: #image-lazy (lazy: true), #image-eager (no lazy).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the two images on the stage.
 */
async function mountImages( page: Page ) {
	await page.evaluate( ( ) => {
		const { HBox, Image } = window.x4;
		const square = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="%233488ce"/></svg>`;

		window.mount( new HBox( { content: [
			new Image( { id: "image-lazy", src: square, lazy: true, width: 60, height: 60 } ),
			new Image( { id: "image-eager", src: square, width: 60, height: 60 } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountImages } );

test( "lazy: true gives loading=\"lazy\" to its <img>", async ( ) => {
	const loading = await tp.page.locator( "#image-lazy img" ).getAttribute( "loading" );
	assert.equal( loading, "lazy" );
} );

test( "without lazy: no loading attribute, the browser loads it at once", async ( ) => {
	const loading = await tp.page.locator( "#image-eager img" ).getAttribute( "loading" );
	assert.equal( loading, null );
} );
