/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file colorinput.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * ColorInput: the text typed, the colors with or without alpha, its picker (where its thumbs
 * are, its swatches, a field without color), and the picker closed by a press outside, in the
 * page and in a popup that closes by itself.
 * The stage, 300px wide: #color-alpha and #color-opaque, both on "#126e9e80", the second one
 * with alpha: false; #color-empty, without color, nullable. Their pickers have the swatches
 * SWATCHES. The tests follow each other on the same fields, in the order of the file.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { ColorInput } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		colorInputs: Record<string, ColorInput>;	// the fields of the stage, by their id
	}
}

// the swatches of the pickers: opaque ones, then the same with alpha (taken opaque by a picker
// without alpha); #126e9e80 is the 6th
const SWATCHES = [
	"#c57c7c", "#126e9e", "#f2c94c", "#27ae60",
	"#c57c7c80", "#126e9e80", "#f2c94c40", "#27ae60c0",
];

// a place of the page out of the fields and of the pickers: a press there leaves a field
const OUTSIDE = { x: 900, y: 100 };

/**
 * Puts the three fields on the stage.
 */
async function mountFields( page: Page ) {
	await page.evaluate( ( swatches ) => {
		const { ColorInput, VBox } = window.x4;

		const alpha = new ColorInput( { id: "color-alpha", color: "#126e9e80", picker: true, swatches } );
		const opaque = new ColorInput( { id: "color-opaque", color: "#126e9e80", picker: true, alpha: false, swatches } );
		const empty = new ColorInput( { id: "color-empty", color: null, picker: true, nullable: true, swatches, placeholder: "no color" } );

		window.mount( new VBox( { width: 300, content: [ alpha, opaque, empty ] } ) );
		window.colorInputs = { "color-alpha": alpha, "color-opaque": opaque, "color-empty": empty };
	}, SWATCHES );
}

const tp = usePage( { setup: mountFields, viewport: { width: 1000, height: 900 } } );

/**
 * The text of a field.
 */
async function textOf( id: string ) {
	return tp.page.locator( `#${id} input` ).inputValue( );
}

/**
 * The value of a field, as getValue gives it.
 */
async function valueOf( id: string ) {
	return tp.page.evaluate( ( id ) => window.colorInputs[id].getValue( ), id );
}

/**
 * Types a text in a field emptied, key by key: what the field shows after each key.
 */
async function typeIn( id: string, text: string ) {
	const input = tp.page.locator( `#${id} input` );
	await input.click( );
	await input.selectText( );
	await tp.page.keyboard.press( "Delete" );

	const seen: string[] = [];
	for( const char of text ) {
		await tp.page.keyboard.type( char );
		seen.push( await input.inputValue( ) );
	}

	return seen;
}

/**
 * A press outside: the field is left, an open picker closes.
 */
async function pressOutside( ) {
	await tp.page.mouse.click( OUTSIDE.x, OUTSIDE.y );

	// the picker closes with an animation
	await tp.page.waitForTimeout( 250 );
}

/**
 * Types a text in a field, then leaves it.
 */
async function enter( id: string, text: string ) {
	await typeIn( id, text );
	await pressOutside( );
}

/**
 * Opens the picker of a field by a click on its swatch, its first element.
 */
async function openPicker( id: string ) {
	await tp.page.locator( `#${id} > *` ).first( ).click( );

	// the picker opens with an animation
	await tp.page.waitForTimeout( 250 );
}

/**
 * Pulls the alpha of the open picker from its right end to its middle.
 */
async function pullAlphaToMiddle( ) {
	const slider = await tp.page.locator( ".x4colorpicker .x4alphaslider" ).boundingBox( );
	const y = slider.y + slider.height / 2;

	await tp.page.mouse.move( slider.x + slider.width - 2, y );
	await tp.page.mouse.down( );
	await tp.page.mouse.move( slider.x + slider.width / 2, y, { steps: 5 } );
	await tp.page.mouse.up( );
}

/**
 * How the swatch of a field is drawn: its color (a variable of the stylesheet), its layers.
 */
async function swatchOf( id: string ) {
	return tp.page.locator( `#${id} > *` ).first( ).evaluate( ( swatch: HTMLElement ) => ( {
		color: swatch.style.getPropertyValue( "--swatch-color" ),
		layers: getComputedStyle( swatch ).backgroundImage,
	} ) );
}

/**
 * Whether background layers hold a color over checkers.
 */
function overCheckers( layers: string ) {
	return layers.includes( "linear-gradient" ) && layers.includes( "repeating-conic-gradient" );
}

/**
 * Whether each text seen is the text typed so far.
 */
function seenAsTyped( seen: string[], text: string ) {
	return seen.every( ( shown, i ) => shown === text.slice( 0, i + 1 ) );
}

/**
 * The number of pickers and of popups (not a menu, not a picker) in the page.
 */
async function openCounts( ) {
	return tp.page.evaluate( ( ) => ( {
		pickers: document.querySelectorAll( ".x4colorpicker" ).length,
		popups: document.querySelectorAll( ".x4popup:not(.x4menu):not(.x4colorpicker)" ).length,
	} ) );
}

test( "#111fff: not rewritten while it is typed, kept when the field is left", async ( ) => {
	const seen = await typeIn( "color-alpha", "#111fff" );
	await pressOutside( );

	assert.ok( seenAsTyped( seen, "#111fff" ), JSON.stringify( seen ) );
	assert.equal( await textOf( "color-alpha" ), "#111fff" );
	assert.equal( await valueOf( "color-alpha" ), "#111fff" );
} );

test( "rgb(1,2,3): not rewritten while it is typed, kept when the field is left", async ( ) => {
	const seen = await typeIn( "color-alpha", "rgb(1,2,3)" );
	await pressOutside( );

	assert.ok( seenAsTyped( seen, "rgb(1,2,3)" ), JSON.stringify( seen ) );
	assert.equal( await textOf( "color-alpha" ), "rgb(1,2,3)" );
} );

test( "#11 left: the text shows the color kept, in hex", async ( ) => {
	await enter( "color-alpha", "#11" );
	assert.equal( await textOf( "color-alpha" ), "#010203" );
} );

test( "after a text #..., the picker writes in hex", async ( ) => {
	// the color of the picker moved by a key
	await openPicker( "color-alpha" );
	await tp.page.locator( ".x4colorpicker" ).focus( );
	await tp.page.keyboard.press( "ArrowUp" );
	await pressOutside( );

	const text = await textOf( "color-alpha" );
	assert.ok( text.startsWith( "#" ), text );
	assert.notEqual( text, "#010203" );
} );

test( "with alpha: the slider shown; pulled, the field and its swatch rgba, over checkers", async ( ) => {
	await enter( "color-alpha", "rgb(18,110,158)" );
	await openPicker( "color-alpha" );

	const sliderShown = await tp.page.locator( ".x4colorpicker .x4alphaslider" ).isVisible( );
	await pullAlphaToMiddle( );
	await pressOutside( );

	const text = await textOf( "color-alpha" );
	const swatch = await swatchOf( "color-alpha" );

	assert.ok( sliderShown, "no alpha slider" );
	assert.ok( text.startsWith( "rgba(" ), text );
	assert.ok( swatch.color.startsWith( "rgba(" ), swatch.color );
	assert.ok( overCheckers( swatch.layers ), swatch.layers );
} );

test( "no alpha: opaque at start, no slider, ctrl+↓ keeps it opaque", async ( ) => {
	const start = await textOf( "color-opaque" );

	await openPicker( "color-opaque" );
	const sliderShown = await tp.page.locator( ".x4colorpicker .x4alphaslider" ).isVisible( );

	await tp.page.locator( ".x4colorpicker" ).focus( );
	for( let i = 0; i < 10; i++ ) {
		await tp.page.keyboard.press( "Control+ArrowDown" );
	}

	await pressOutside( );

	assert.equal( start, "rgb(18,110,158)" );
	assert.equal( sliderShown, false );
	assert.equal( await textOf( "color-opaque" ), "rgb(18,110,158)" );
} );

test( "no alpha: rgba(1,2,3,0.5) typed gives rgb(1,2,3)", async ( ) => {
	await enter( "color-opaque", "rgba(1,2,3,0.5)" );

	assert.equal( await textOf( "color-opaque" ), "rgb(1,2,3)" );
	assert.equal( await valueOf( "color-opaque" ), "#010203" );
} );

/**
 * Types a color in #color-alpha, opens its picker: where its thumbs are (the saturation and the
 * value from 0 to 1, the alpha in %), the color of its swatch, then the text of the field once
 * the picker is closed.
 */
async function openedOn( color: string ) {
	await enter( "color-alpha", color );
	await openPicker( "color-alpha" );

	const at = await tp.page.evaluate( ( ) => {
		const picker = document.querySelector( ".x4colorpicker" );
		const saturation = picker.querySelector( ".x4saturation" ).getBoundingClientRect( );
		const thumb = picker.querySelector<HTMLElement>( ".x4saturation .thumb" ).style;
		const alphaThumb = picker.querySelector<HTMLElement>( ".x4alphaslider .thumb" ).style;
		const swatch = picker.querySelector<HTMLElement>( ".swatch > .overlay:not(.checkers)" ).style;

		return {
			x: parseFloat( thumb.left ) / saturation.width,
			y: parseFloat( thumb.bottom ) / saturation.height,
			alpha: parseFloat( alphaThumb.left ),
			swatch: swatch.backgroundColor,
		};
	} );

	await pressOutside( );
	return { ...at, text: await textOf( "color-alpha" ) };
}

test( "the picker opened on #c57c7c: the thumb on its saturation and value, the alpha at 100%", async ( ) => {
	const rose = await openedOn( "#c57c7c" );

	// saturation (197 - 124) / 197, value 197 / 255; 0.01: 2 pixels on 240
	assert.ok( Math.abs( rose.x - 73 / 197 ) < 0.01, `saturation ${rose.x}` );
	assert.ok( Math.abs( rose.y - 197 / 255 ) < 0.01, `value ${rose.y}` );
	assert.equal( rose.alpha, 100 );
	assert.equal( rose.swatch, "rgb(197, 124, 124)" );
	assert.equal( rose.text, "#c57c7c" );
} );

test( "the picker opened on #126e9e80: the alpha at 50%", async ( ) => {
	const half = await openedOn( "#126e9e80" );
	assert.ok( Math.abs( half.alpha - 50 ) < 1, `alpha ${half.alpha}` );
} );

/**
 * Opens the picker of a field, reads how its swatch #126e9e80 is drawn, clicks it: its color,
 * its layers, then the text of the field.
 */
async function takeSwatch( id: string ) {
	await openPicker( id );

	const item = tp.page.locator( ".x4colorpicker .swatches .item" ).nth( 5 );
	const drawn = await item.evaluate( ( el: HTMLElement ) => el.style.getPropertyValue( "--swatch-color" ) );
	const layers = await item.evaluate( el => getComputedStyle( el ).backgroundImage );

	await item.click( );
	await pressOutside( );

	return { drawn, layers, text: await textOf( id ) };
}

test( "the swatch #126e9e80 with alpha: drawn with its alpha over checkers, taken with it", async ( ) => {
	await enter( "color-alpha", "rgb(0,0,0)" );
	const swatch = await takeSwatch( "color-alpha" );

	assert.ok( swatch.drawn.startsWith( "rgba(18,110,158,0.5" ), swatch.drawn );
	assert.ok( overCheckers( swatch.layers ), swatch.layers );
	assert.ok( swatch.text.startsWith( "rgba(18,110,158,0.5" ), swatch.text );
} );

test( "the swatch #126e9e80 without alpha: drawn and taken opaque", async ( ) => {
	const swatch = await takeSwatch( "color-opaque" );

	assert.equal( swatch.drawn, "rgb(18,110,158)" );
	assert.equal( swatch.text, "rgb(18,110,158)" );
} );

test( "no color: the picker opens, the placeholder shown, crossed out in the field and in the swatch \"none\"", async ( ) => {
	await openPicker( "color-empty" );

	const counts = await openCounts( );
	const placeholder = await tp.page.locator( "#color-empty input" ).getAttribute( "placeholder" );
	const crossed = await tp.page.evaluate( ( ) => [
		getComputedStyle( document.querySelector( "#color-empty > .swatch" ) ).backgroundImage,
		getComputedStyle( document.querySelector( ".x4colorpicker .swatches .item.none" ) ).backgroundImage,
	] );

	await tp.page.keyboard.press( "Escape" );
	await pressOutside( );

	// crossed out: a diagonal line, not the checkers of an alpha
	assert.equal( counts.pickers, 1 );
	assert.equal( placeholder, "no color" );
	for( const layers of crossed ) {
		assert.ok( layers.startsWith( "linear-gradient(to right bottom" ) && !layers.includes( "conic" ), layers );
	}
} );

test( "in the page: the picker opens, and closes on a press outside", async ( ) => {
	await openPicker( "color-alpha" );
	const opened = await openCounts( );

	await pressOutside( );
	const closed = await openCounts( );

	assert.equal( opened.pickers, 1 );
	assert.equal( closed.pickers, 0 );
} );

test( "in a popup that closes by itself: the picker opens; two presses outside close it and the popup", async ( ) => {
	// a popup autoClose with a field of its own, at the right of the fields
	await tp.page.evaluate( ( ) => {
		const { ColorInput, Popup } = window.x4;
		const popup = new Popup( {
			id: "color-popup",
			autoClose: true,
			style: { padding: "12px", width: "240px" },
			content: new ColorInput( { color: "#8ad0f5", picker: true } ),
		} );

		popup.displayAt( 400, 50 );
	} );

	await tp.page.locator( "#color-popup .x4colorinput > *" ).first( ).click( );

	// the picker opens with an animation
	await tp.page.waitForTimeout( 250 );
	const opened = await openCounts( );

	await pressOutside( );
	await pressOutside( );
	const closed = await openCounts( );

	assert.equal( opened.pickers, 1 );
	assert.deepEqual( closed, { pickers: 0, popups: 0 } );
} );
