/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file icon.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Icon: an icon in a CSS variable set on <html> by the code, named with or without its "--";
 * the PDF reads the same names.
 * --tests-dot (a circle) on <html>; #icon-dashes is "var:--tests-dot", #icon-name "var:tests-dot".
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Sets the variable of the icon on <html>, puts the two icons on the stage.
 */
async function mountIcons( page: Page ) {
	await page.evaluate( ( ) => {
		const { HBox, Icon } = window.x4;

		// the variable of the page, only read by this file
		document.documentElement.style.setProperty( "--tests-dot", `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#27ae60"/></svg>` );

		window.mount( new HBox( { content: [
			new Icon( { id: "icon-dashes", iconId: "var:--tests-dot" } ),
			new Icon( { id: "icon-name", iconId: "var:tests-dot" } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountIcons } );

/**
 * True when the icon of this id shows the circle of the variable.
 */
async function showsCircle( id: string ): Promise<boolean> {
	return tp.page.evaluate( ( iconId ) => {
		return !!document.querySelector( `#${iconId} svg circle` );
	}, id );
}

/**
 * The size in bytes of a PDF of one page that draws the icon iconId; null: an empty page.
 */
async function pdfSizeWith( iconId: string ): Promise<number> {
	return tp.page.evaluate( ( name ) => {
		const pdf = new window.x4.X4PDFBuilder( );

		pdf.page( ctx => {
			if( name ) {
				ctx.icon( name, 72, 700, 20, 20 );
			}
		} );

		return pdf.build( ).length;
	}, iconId );
}

test( "var:--name: the icon of the variable", async ( ) => {
	const shown = await showsCircle( "icon-dashes" );
	assert.ok( shown, "no circle in #icon-dashes" );
} );

test( "var:name, without its dashes: the same icon", async ( ) => {
	const shown = await showsCircle( "icon-name" );
	assert.ok( shown, "no circle in #icon-name" );
} );

test( "in a PDF: var:--name and var:name drawn, the same", async ( ) => {
	const empty = await pdfSizeWith( null );
	const withDashes = await pdfSizeWith( "var:--tests-dot" );
	const withName = await pdfSizeWith( "var:tests-dot" );

	// the circle adds its path to the page
	assert.ok( withDashes > empty, `var:--tests-dot: ${withDashes} bytes, ${empty} without it` );
	assert.equal( withName, withDashes );
} );
