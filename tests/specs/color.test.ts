/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file color.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Color: the alpha of new Color( r, g, b ), isInvalid, toRgbString with and without the alpha,
 * mix, darken, lighten, luminance and contrast (WCAG), textColor, clone, and var( ) read on the
 * root element. Nothing is mounted.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "new Color( 255, 0, 0 ): opaque, rgb(255,0,0), #ff0000, toRgbString( true ) without alpha", async ( ) => {
	const red = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const color = new Color( 255, 0, 0 );

		return {
			alpha: color.getAlpha( ),
			rgb: color.toRgbString( ),
			hex: color.toHexString( ),
			forced: color.toRgbString( true ),
		};
	} );

	assert.deepEqual( red, { alpha: 1, rgb: "rgb(255,0,0)", hex: "#ff0000", forced: "rgb(255,0,0)" } );
} );

test( "a text that cannot be read is invalid; setRgb or setHsv make it valid", async ( ) => {
	const states = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;

		const byRgb = new Color( "xyz" );
		const invalid = byRgb.isInvalid( );
		byRgb.setRgb( 10, 20, 30, 1 );

		const byHsv = new Color( "xyz" );
		byHsv.setHsv( 0.5, 0.5, 0.5 );

		return { invalid, afterRgb: byRgb.isInvalid( ), afterHsv: byHsv.isInvalid( ) };
	} );

	assert.deepEqual( states, { invalid: true, afterRgb: false, afterHsv: false } );
} );

test( "alpha 0.5: toRgbString( ) without it, toRgbString( true ) with it", async ( ) => {
	const texts = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const half = new Color( 255, 0, 0, 0.5 );
		return [ half.toRgbString( ), half.toRgbString( true ) ];
	} );

	assert.deepEqual( texts, [ "rgb(255,0,0)", "rgba(255,0,0,0.500)" ] );
} );

test( "mix, the alpha too; darken and lighten", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const transparentRed = new Color( 255, 0, 0, 0 );
		const blue = new Color( 0, 0, 255, 1 );

		return {
			mixed: new Color( "#000000" ).mix( new Color( "#ffffff" ), 0.5 ).toHexString( ),
			mixAlpha: transparentRed.mix( blue, 0.25 ).toRgbString( true ),
			darken: new Color( "#80c0ff" ).darken( 50 ).toHexString( ),
			lighten: new Color( "#004080" ).lighten( 50 ).toHexString( ),
		};
	} );

	assert.deepEqual( results, {
		mixed: "#808080",
		mixAlpha: "rgba(191,0,64,0.250)",
		darken: "#406080",
		lighten: "#80a0c0",
	} );
} );

test( "luminance and contrast: the values of WCAG", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;

		// the contrast of two colours, to 2 decimals
		const ratio = ( a: string, b: string ) => {
			const contrast = new Color( a ).contrast( new Color( b ) );
			return Math.round( contrast * 100 ) / 100;
		};

		return {
			luminances: [ new Color( "#ffffff" ).luminance( ), new Color( "#000000" ).luminance( ) ],
			ratios: [ ratio( "#ffffff", "#000000" ), ratio( "#767676", "#ffffff" ), ratio( "#ffffff", "#777777" ) ],
		};
	} );

	assert.deepEqual( results, { luminances: [ 1, 0 ], ratios: [ 21, 4.54, 4.48 ] } );
} );

test( "textColor: the most contrasted of white and black, or of the two given, as a copy", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const light = new Color( "#f0f0f0" );
		const dark = new Color( "#202020" );

		// the colour returned, changed: the next call still gives black
		new Color( "yellow" ).textColor( ).lighten( 50 );

		return {
			onYellow: new Color( "yellow" ).textColor( ).toHexString( ),
			onNavy: new Color( "navy" ).textColor( ).toHexString( ),
			given: new Color( "#ffff00" ).textColor( light, dark ).toHexString( ),
		};
	} );

	assert.deepEqual( results, { onYellow: "#000000", onNavy: "#ffffff", given: "#202020" } );
} );

test( "clone: the same values, the alpha exact, a new object, invalid when the original is", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const original = new Color( 18, 110, 158, 0.502 );

		// the copy changed: the original keeps its alpha
		const copy = original.clone( );
		copy.setAlpha( 1 );

		return {
			cloned: original.clone( ).toRgbString( true ),
			originalAlpha: original.getAlpha( ),
			invalid: new Color( "xyz" ).clone( ).isInvalid( ),
		};
	} );

	assert.deepEqual( results, { cloned: "rgba(18,110,158,0.502)", originalAlpha: 0.502, invalid: true } );
} );

test( "var( ): a name in camelCase, a fallback, a fallback with parentheses, an absent variable", async ( ) => {
	const results = await tp.page.evaluate( ( ) => {
		const { Color } = window.x4;
		const root = document.documentElement.style;

		root.setProperty( "--myColor", "#336699" );
		root.setProperty( "--x", "#00ff00" );

		// the color read, as hex, or "invalid"
		const read = ( text: string ) => {
			const color = new Color( text );
			if( color.isInvalid( ) ) {
				return "invalid";
			}
			return color.toHexString( );
		};

		const results = {
			camel: read( "var(--myColor)" ),
			exists: read( "var(--x, #ffffff)" ),
			fallback: read( "var(--absent, #ff00ff)" ),
			nested: read( "var(--absent, rgb( 1, 2, 3 ))" ),
			absent: read( "var(--absent)" ),
		};

		// the root as it was, for the tests after
		root.removeProperty( "--myColor" );
		root.removeProperty( "--x" );

		return results;
	} );

	assert.deepEqual( results, {
		camel: "#336699",
		exists: "#00ff00",
		fallback: "#ff00ff",
		nested: "#010203",
		absent: "invalid",
	} );
} );
