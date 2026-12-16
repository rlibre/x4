/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file colorpicker.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * ColorPicker: a click without a move on the saturation, the hue and the alpha; the arrows and
 * Tab; ctrl+↑ and ctrl+↓ without alpha; the swatch of a color with alpha; the Color given in
 * props stays the caller's.
 * #picker, on the stage: rgba(18,110,158,0.502); the tests that click follow each other on it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { ColorPicker } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		colorPickerTest: {
			picker: ColorPicker;	// #picker, on the stage
			keys: string[];			// the keys pressed on it, "key:defaultPrevented", seen after its handler
		};
	}
}

/**
 * Puts #picker on the stage; its keys seen after its own handler.
 */
async function mountPicker( page: Page ) {
	await page.evaluate( ( ) => {
		const { ColorPicker } = window.x4;
		const keys: string[] = [];

		const picker = new ColorPicker( { id: "picker", color: "rgba(18,110,158,0.502)" } );
		picker.dom.addEventListener( "keydown", ( ev: KeyboardEvent ) => {
			keys.push( ev.key + ":" + ev.defaultPrevented );
		} );

		window.mount( picker );
		window.colorPickerTest = { picker, keys };
	} );
}

const tp = usePage( { setup: mountPicker } );

/**
 * The color of #picker, as rgba( ).
 */
async function pickedColor( ) {
	return tp.page.evaluate( ( ) => window.colorPickerTest.picker.getColor( ).toRgbString( true ) );
}

/**
 * The box of a part of #picker.
 */
async function boxOf( selector: string ) {
	return tp.page.locator( `#picker ${selector}` ).boundingBox( );
}

test( "a click in the middle of the saturation: the color changed, the thumb under the pointer", async ( ) => {
	const start = await pickedColor( );

	const saturation = await boxOf( ".x4saturation" );
	const centerX = saturation.x + saturation.width / 2;
	const centerY = saturation.y + saturation.height / 2;
	await tp.page.mouse.click( centerX, centerY );

	const after = await pickedColor( );
	const thumb = await boxOf( ".x4saturation .thumb" );
	const thumbX = thumb.x + thumb.width / 2 - centerX;
	const thumbY = thumb.y + thumb.height / 2 - centerY;

	// the center of the thumb, under the pointer to 2 pixels
	assert.notEqual( after, start );
	assert.ok( Math.abs( thumbX ) <= 2 && Math.abs( thumbY ) <= 2, `thumb at ${thumbX}, ${thumbY}` );
} );

test( "a click on the hue at 70%: the color changed", async ( ) => {
	const start = await pickedColor( );

	const hue = await boxOf( ".x4hueslider" );
	await tp.page.mouse.click( hue.x + hue.width * 0.7, hue.y + hue.height / 2 );

	assert.notEqual( await pickedColor( ), start );
} );

test( "a click on the alpha at 30%: an alpha about 0.3", async ( ) => {
	const alpha = await boxOf( ".x4alphaslider" );
	await tp.page.mouse.click( alpha.x + alpha.width * 0.3, alpha.y + alpha.height / 2 );

	const picked = await tp.page.evaluate( ( ) => window.colorPickerTest.picker.getColor( ).getAlpha( ) );
	assert.ok( Math.abs( picked - 0.3 ) < 0.02, `alpha ${picked}` );
} );

test( "the arrows: their default prevented; Tab: not, by the picker", async ( ) => {
	await tp.page.locator( "#picker" ).focus( );

	const keys = [ "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Tab" ];
	for( const key of keys ) {
		await tp.page.keyboard.press( key );
	}

	const seen = await tp.page.evaluate( ( ) => window.colorPickerTest.keys );
	assert.deepEqual( seen, [ "ArrowLeft:true", "ArrowRight:true", "ArrowUp:true", "ArrowDown:true", "Tab:false" ] );
} );

test( "ctrl+↑ then ctrl+↓: two changes and the keys prevented with alpha; none, not prevented, without", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { ColorPicker } = window.x4;

		// ctrl+↑ then ctrl+↓ on a picker out of the page: the changes fired, the keys prevented
		const press = ( alpha: boolean ) => {
			const picker = new ColorPicker( { color: "#336699", alpha } );

			let changes = 0;
			picker.on( "change", ( ) => {
				changes++;
			} );

			const prevented: boolean[] = [];
			for( const key of [ "ArrowUp", "ArrowDown" ] ) {
				const ev = new KeyboardEvent( "keydown", { key, ctrlKey: true, bubbles: true, cancelable: true } );
				picker.dom.dispatchEvent( ev );
				prevented.push( ev.defaultPrevented );
			}

			return { changes, prevented, color: picker.getColor( ).toHexString( ) };
		};

		return { opaque: press( false ), withAlpha: press( true ) };
	} );

	assert.deepEqual( results.opaque, { changes: 0, prevented: [ false, false ], color: "#336699" } );
	assert.equal( results.withAlpha.changes, 2 );
	assert.deepEqual( results.withAlpha.prevented, [ true, true ] );
} );

test( "setColor( \"#ff000080\" ): its swatch shows the alpha", async ( ) => {
	const swatch = await tp.page.evaluate( ( ) => {
		const { ColorPicker } = window.x4;
		const picker = new ColorPicker( { color: "#000" } );
		picker.setColor( "#ff000080" );

		const overlay = picker.query( ".swatch > .overlay:not(.checkers)" );
		return ( overlay.dom as HTMLElement ).style.backgroundColor;
	} );

	// the browser writes it back as it reads it
	assert.ok( swatch.startsWith( "rgba(255, 0, 0, 0.5" ), swatch );
} );

test( "a Color given in props stays the caller's: its alpha with alpha false, its value after setColor", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color, ColorPicker } = window.x4;

		// an opaque picker on a color with alpha
		const translucent = new Color( "#33669980" );
		new ColorPicker( { color: translucent, alpha: false } );

		// setColor on a picker built on a Color
		const given = new Color( "#336699" );
		const picker = new ColorPicker( { color: given } );
		picker.setColor( "#ff0000" );

		return {
			translucent: translucent.toHexString( ),
			given: given.toHexString( ),
			shown: picker.getColor( ).toHexString( ),
		};
	} );

	assert.deepEqual( results, { translucent: "#33669980", given: "#336699", shown: "#ff0000" } );
} );
