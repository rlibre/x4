/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file stylesheet.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Stylesheet: one sheet for the page, shared by every instance, the rules kept by their name.
 * Two rules set by two Stylesheet, .ss-color and .ss-bold, on the label #stylesheet-info. The
 * tests follow each other on the same sheet: t-one and t-two are set, replaced, then a
 * definition that is not valid is given.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Stylesheet } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		sheets: {
			a: Stylesheet;		// sets t-one, t-two
			b: Stylesheet;		// sets t-one again
		};
	}
}

// the two rules set before the tests, in this order
const PAGE_RULES = [ ".ss-color { color: rgb(192, 57, 43); }", ".ss-bold { font-weight: bold; }" ];

/**
 * Sets the two rules of the label from two Stylesheet, puts the label on the stage, and makes
 * the two Stylesheet of the tests.
 */
async function mountLabel( page: Page ) {
	await page.evaluate( ( ) => {
		const { Label, Stylesheet } = window.x4;

		new Stylesheet( ).setRule( "tests-color", ".ss-color { color: #c0392b; }" );
		new Stylesheet( ).setRule( "tests-bold", ".ss-bold { font-weight: bold; }" );

		window.mount( new Label( { id: "stylesheet-info", cls: "ss-color ss-bold", text: "styled by Stylesheet" } ) );
		window.sheets = { a: new Stylesheet( ), b: new Stylesheet( ) };
	} );
}

const tp = usePage( { setup: mountLabel } );

/**
 * The css texts of the rules of the sheet of the page, in their order.
 */
async function rulesOfPage( ): Promise<string[]> {
	return tp.page.evaluate( ( ) => {
		const rules = [ ...window.sheets.a._sheet.cssRules ];
		return rules.map( rule => rule.cssText );
	} );
}

test( "one <style id=\"x4-dynamic-css\"> for the page, shared by two Stylesheet", async ( ) => {
	const found = await tp.page.evaluate( ( ) => {
		const styles = document.querySelectorAll<HTMLStyleElement>( "#x4-dynamic-css" );
		const { a, b } = window.sheets;

		return {
			count: styles.length,
			sameForBoth: a._sheet === b._sheet,
			isTheStyle: a._sheet === styles[0].sheet,
		};
	} );

	assert.deepEqual( found, { count: 1, sameForBoth: true, isTheStyle: true } );
} );

test( "the label has the color of one rule and the bold of the other", async ( ) => {
	const look = await tp.page.evaluate( ( ) => {
		const style = getComputedStyle( document.getElementById( "stylesheet-info" ) );
		return { color: style.color, weight: style.fontWeight };
	} );

	assert.deepEqual( look, { color: "rgb(192, 57, 43)", weight: "700" } );
} );

test( "a rule set again from another instance: replaced in its place", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { a, b } = window.sheets;
		a.setRule( "t-one", ".t-one { color: red; }" );
		a.setRule( "t-two", ".t-two { color: blue; }" );
		b.setRule( "t-one", ".t-one { color: green; }" );
	} );

	const rules = await rulesOfPage( );
	assert.deepEqual( rules, [ ...PAGE_RULES, ".t-one { color: green; }", ".t-two { color: blue; }" ] );
} );

test( "a definition that is not valid: its error, the rules kept; set again after it: replaced, the others kept", async ( ) => {
	const before = await rulesOfPage( );

	const thrown = await tp.page.evaluate( ( ) => {
		try {
			window.sheets.a.setRule( "t-one", ".t-one { color: red; }}}" );
			return null;
		}
		catch( e ) {
			return e.name;
		}
	} );

	const afterBad = await rulesOfPage( );

	await tp.page.evaluate( ( ) => window.sheets.a.setRule( "t-one", ".t-one { color: navy; }" ) );
	const afterFix = await rulesOfPage( );

	assert.equal( thrown, "SyntaxError" );
	assert.deepEqual( afterBad, before );
	assert.deepEqual( afterFix, [ ...PAGE_RULES, ".t-one { color: navy; }", ".t-two { color: blue; }" ] );
} );
