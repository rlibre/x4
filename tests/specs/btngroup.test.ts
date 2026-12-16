/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file btngroup.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * BtnGroup: its items in their order, or reversed by the prop reverse.
 * Two groups of the same items "ok", "-" (a flexible space), "cancel": #btngroup-plain, and
 * #btngroup-reverse with reverse: true.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the two groups on the stage.
 */
async function mountGroups( page: Page ) {
	await page.evaluate( ( ) => {
		const { BtnGroup, VBox } = window.x4;

		window.mount( new VBox( { content: [
			new BtnGroup( { id: "btngroup-plain", items: [ "ok", "-", "cancel" ] } ),
			new BtnGroup( { id: "btngroup-reverse", reverse: true, items: [ "ok", "-", "cancel" ] } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountGroups } );

/**
 * The children of a group, in the order of the page: the id of a button, "space" for the rest.
 */
async function orderOf( id: string ): Promise<string[]> {
	return tp.page.evaluate( ( groupId ) => {
		const children = [ ...document.getElementById( groupId ).children ];
		return children.map( el => el.tagName == "BUTTON" ? el.id : "space" );
	}, id );
}

test( "without reverse: the items in their order", async ( ) => {
	const order = await orderOf( "btngroup-plain" );
	assert.deepEqual( order, [ "ok", "space", "cancel" ] );
} );

test( "reverse: the items in the reverse order", async ( ) => {
	const order = await orderOf( "btngroup-reverse" );
	assert.deepEqual( order, [ "cancel", "space", "ok" ] );
} );
