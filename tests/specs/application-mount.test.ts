/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file application-mount.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Application mountPoint: where the main view is put. The application of the page has no
 * mountPoint: its main view, the stage, is in the body. The case of a mountPoint needs a page
 * whose application is made with one: not in this page.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "without mountPoint, the main view is in the body", async ( ) => {
	const parent = await tp.page.evaluate( ( ) => {
		const view = window.x4.Application.instance( ).getMainView( );
		return view.dom.parentElement.tagName.toLowerCase( );
	} );

	assert.equal( parent, "body" );
} );
