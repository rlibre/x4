/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file pointercancel.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * A drag cancelled by the browser (pointercancel, then the capture taken off, as when a touch
 * becomes a gesture) ends the drag: the moves after it, button up, change nothing. The pointer
 * is released away from the element (no pointerup on it), then moved back over it.
 * The cases: the ColorPicker of the ColorInput #color-alpha (its square, its hue, its alpha), the
 * Slider #level, a Popup moved by its caption (#test-mover).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Popup, Slider } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		level: Slider;		// the slider #level
		mover: Popup;		// the popup moved by its caption, while its test runs
	}
}

/**
 * Puts the ColorInput and the Slider on the stage.
 */
async function mountInputs( page: Page ) {
	await page.evaluate( ( ) => {
		const { ColorInput, Slider, VBox } = window.x4;
		const swatches = [ "#c57c7c", "#126e9e", "#f2c94c", "#27ae60", "#c57c7c80", "#126e9e80", "#f2c94c40", "#27ae60c0" ];

		const level = new Slider( { id: "level", name: "level", min: 10, max: 20, value: 10 } );

		window.mount( new VBox( { width: 300, content: [
			new ColorInput( { id: "color-alpha", color: "#126e9e80", picker: true, swatches } ),
			level,
		] } ) );

		window.level = level;
	} );
}

const tp = usePage( { setup: mountInputs, viewport: { width: 1000, height: 900 } } );

/**
 * Presses at 20% of the element of selector, cancels the pointer as the browser does, releases
 * the button away, then moves over 80% of it, button up. read( ) is taken before and after the
 * last move.
 */
async function cancelled<T>( selector: string, read: ( ) => Promise<T> ) {
	const element = tp.page.locator( selector ).first( );
	await element.scrollIntoViewIfNeeded( );

	const box = await element.boundingBox( );
	const y = box.y + box.height / 2;

	await tp.page.mouse.move( box.x + box.width * 0.2, y );
	await tp.page.mouse.down( );

	// the browser: pointercancel, then the capture taken off
	await element.evaluate( el => {
		el.dispatchEvent( new PointerEvent( "pointercancel", { pointerId: 1, bubbles: true } ) );
		if( el.hasPointerCapture( 1 ) ) {
			el.releasePointerCapture( 1 );
		}
	} );

	// the button released away from it
	await tp.page.mouse.move( 5, 895 );
	await tp.page.mouse.up( );

	// then moved over it, button up
	const before = await read( );
	await tp.page.mouse.move( box.x + box.width * 0.8, y, { steps: 4 } );
	const after = await read( );

	return { before, after };
}

/**
 * The text of the ColorInput: the color the picker gives it.
 */
async function pickerText( ) {
	return tp.page.locator( "#color-alpha input" ).inputValue( );
}

/**
 * Opens the picker of the ColorInput, unless it is open.
 */
async function openPicker( ) {
	const isOpen = await tp.page.locator( ".x4colorpicker" ).count( ) > 0;
	if( !isOpen ) {
		await tp.page.locator( "#color-alpha > *" ).first( ).click( );
		await tp.page.waitForSelector( ".x4colorpicker .x4saturation" );
	}
}

test( "ColorPicker, the square: no change after the cancel", async ( ) => {
	await openPicker( );
	const square = await cancelled( ".x4colorpicker .x4saturation", pickerText );
	assert.equal( square.after, square.before );
} );

test( "ColorPicker, the hue: no change after the cancel", async ( ) => {
	await openPicker( );
	const hue = await cancelled( ".x4colorpicker .x4hueslider", pickerText );
	assert.equal( hue.after, hue.before );
} );

test( "ColorPicker, the alpha: no change after the cancel", async ( ) => {
	await openPicker( );
	const alpha = await cancelled( ".x4colorpicker .x4alphaslider", pickerText );
	assert.equal( alpha.after, alpha.before );
} );

test( "a Popup moved by its caption: it stays after the cancel", async ( ) => {
	// the whole popup is its caption
	await tp.page.evaluate( ( ) => {
		const { Label, Popup } = window.x4;
		const popup = new Popup( { id: "test-mover", movable: true, cls: "popup-caption", content: new Label( { text: "move me" } ),
			style: { width: "200px", height: "80px", background: "#ddd" } } );
		popup.displayAt( 300, 300 );
		window.mover = popup;
	} );

	// the movers are made once the popup has its content
	await tp.page.waitForTimeout( 100 );

	const popupLeft = ( ) => tp.page.locator( "#test-mover" ).evaluate( el => el.getBoundingClientRect( ).left );
	const mover = await cancelled( "#test-mover", popupLeft );

	await tp.page.evaluate( ( ) => {
		window.mover.close( );
	} );

	assert.equal( mover.after, mover.before );
} );

test( "a Slider: no change after the cancel", async ( ) => {
	// the picker closed by a press outside: it would be over the slider
	await tp.page.mouse.click( 950, 850 );
	await tp.page.waitForSelector( ".x4colorpicker", { state: "detached" } );

	const sliderValue = ( ) => tp.page.evaluate( ( ) => window.level.getValue( ) );
	const slider = await cancelled( "#level", sliderValue );
	assert.equal( slider.after, slider.before );
} );
