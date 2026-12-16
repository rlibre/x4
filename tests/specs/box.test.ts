/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file box.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Box: disabled, its content inert (no click, no input) and faded once, a Box in it disabled too
 * not faded twice; enabled again, not faded. GridBox: setTemplate lays it out.
 * The box #box-disabled: a TextEdit, a Button, a Checkbox, a Listbox, a Slider and the box
 * #box-inner (a label, a button); #box-clicks tells the last click of a button.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { VBox } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		boxes: {
			outer: VBox;		// #box-disabled
			inner: VBox;		// #box-inner, in #box-disabled
		};
	}
}

/**
 * Puts the boxes and the grid box on the stage.
 */
async function mountBoxes( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, Checkbox, GridBox, Label, Listbox, Slider, TextEdit, VBox } = window.x4;
		const clicks = new Label( { id: "box-clicks", text: "click: -" } );

		const inner = new VBox( { id: "box-inner", style: { border: "1px dashed #888", padding: "4px" }, content: [
			new Label( { text: "a Box in the Box" } ),
			new Button( { label: "Inner button", click: ( ) => clicks.setText( "click on the inner button" ) } ),
		] } );

		const outer = new VBox( { id: "box-disabled", width: 200, content: [
			new TextEdit( { label: "Text", labelWidth: 40 } ),
			new Button( { label: "Button", click: ( ) => clicks.setText( "click on the Button" ) } ),
			new Checkbox( { label: "Check" } ),
			new Listbox( { items: [ { id: 1, text: "one" }, { id: 2, text: "two" } ], style: { height: "60px" } } ),
			new Slider( { min: 0, max: 10, value: 4 } ),
			inner,
		] } );

		const grid = new GridBox( { id: "gridbox", style: { height: "60px", gap: "4px" }, content: [
			new Label( { text: "a", style: { gridArea: "a" } } ),
			new Label( { text: "b", style: { gridArea: "b" } } ),
			new Label( { text: "c", style: { gridArea: "c" } } ),
		] } );
		grid.setTemplate( [ "a a b", "c c b" ] );

		window.mount( new VBox( { content: [ clicks, outer, grid ] } ) );
		window.boxes = { outer, inner };
	} );
}

const tp = usePage( { setup: mountBoxes } );

/**
 * Clicks at the center of the element of selector, as the user does: not on a locator, which
 * would wait for it to be enabled.
 */
async function clickAt( selector: string ) {
	const box = await tp.page.locator( selector ).boundingBox( );
	await tp.page.mouse.click( box.x + box.width / 2, box.y + box.height / 2 );
}

/**
 * The opacity of an element of the page.
 */
async function opacityOf( id: string ) {
	return tp.page.evaluate( ( id ) => getComputedStyle( document.getElementById( id ) ).opacity, id );
}

test( "a Box disabled: a <div>, faded once by --box-disabled-opacity, the Box in it disabled too not twice", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.boxes.outer.enable( false );
		window.boxes.inner.enable( false );
	} );

	const tag = await tp.page.evaluate( ( ) => document.getElementById( "box-disabled" ).tagName );

	assert.equal( tag, "DIV" );
	assert.equal( await opacityOf( "box-disabled" ), "0.5" );
	assert.equal( await opacityOf( "box-inner" ), "1" );
} );

test( "a Box disabled: its content inert, no click, no input", async ( ) => {
	await clickAt( "#box-disabled > .x4button" );
	await clickAt( "#box-inner .x4button" );
	await clickAt( "#box-disabled .x4textedit input" );
	await tp.page.keyboard.type( "abc" );

	const inert = await tp.page.evaluate( ( ) => ( {
		clicks: document.getElementById( "box-clicks" ).textContent.trim( ),
		text: document.querySelector<HTMLInputElement>( "#box-disabled .x4textedit input" ).value,
	} ) );

	assert.deepEqual( inert, { clicks: "click: -", text: "" } );
} );

test( "a Box enabled again: not faded", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.boxes.outer.enable( true );
		window.boxes.inner.enable( true );
	} );

	assert.equal( await opacityOf( "box-disabled" ), "1" );
} );

test( "a GridBox: setTemplate lays it out", async ( ) => {
	const areas = await tp.page.evaluate( ( ) => getComputedStyle( document.getElementById( "gridbox" ) ).gridTemplateAreas );
	assert.equal( areas, "\"a a b\" \"c c b\"" );
} );
