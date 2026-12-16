/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file theme.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The theme: the global variables follow the scale --color-primary-a0 (the background) to
 * --color-primary-a100 (the text); the variables of the components point to them. Read in light
 * (the scale of x4), then with the ends of the scale reversed (a0 #1e1e1e, a100 #f0f0f0) as a
 * dark theme does: each grey is the same mix of the two ends, light on dark.
 * Also: the colours of a select and a textarea, Color reading a variable and the colours of the
 * browser, Application.setTheme / getTheme, and the theme "dark" of x4 (VS Code Dark Modern).
 * A colour is written "#rrggbb", with "/alpha" when it is not opaque.
 * The tests that change the scale or the theme put the light theme back at their end.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

// the ends of the scale reversed
const DARK_A0 = "#1e1e1e";
const DARK_A100 = "#f0f0f0";

// the global variables: the part of a100 in their grey, their value with the scale of x4
const BASE_VARS: Record<string, [ number, string ]> = {
	"--background-ternary": [ 0.043, "#f4f4f4" ],
	"--text-secondary": [ 0.40, "#999999" ],
	"--text-ternary": [ 0.60, "#666666" ],
	"--disabled-background": [ 0.20, "#cccccc" ],
	"--disabled-color": [ 0, "#ffffff" ],
	"--disabled-color-dark": [ 0.333, "#aaaaaa" ],
	"--border": [ 0.118, "#e1e1e1" ],
	"--border-light": [ 0.082, "#eaeaea" ],
	"--border-hover": [ 0.239, "#c2c2c2" ],
	"--background-hover": [ 0.067, "#eeeeee" ],
	"--background-active": [ 0.20, "#cccccc" ],
	"--disabled-color-light": [ 0.20, "#cccccc" ],
};

// the texts on red, orange and green: they do not follow the scale
const WHITES = [ "--alert-color", "--warning-color", "--success-color" ];

// the variables of the components that take an end of the scale: [ light, reversed ]
const COMPONENT_COLORS: Record<string, [ string, string ]> = {
	// the globals the components point to
	"--background-input": [ "#ffffff/0.6", DARK_A0 + "/0.6" ],
	"--icon-color": [ "#000000/0.44", DARK_A100 + "/0.44" ],
	"--icon-color-active": [ "#ffffff/0.64", DARK_A0 + "/0.64" ],		// --accent-color: a0

	"--btngroup-background": [ "#ffffff", DARK_A0 ],
	"--chart-background": [ "#ffffff", DARK_A0 ],
	"--listbox-background": [ "#ffffff", DARK_A0 ],
	"--menu-background": [ "#ffffff", DARK_A0 ],
	"--tickline-background": [ "#ffffff", DARK_A0 ],
	"--treeview-background": [ "#ffffff", DARK_A0 ],
	"--propertygrid-background": [ "#ffffff", DARK_A0 ],
	"--propertygrid-gadget-background": [ "#ffffff", DARK_A0 ],
	"--tooltip-caption-color": [ "#ffffff", DARK_A0 ],
	"--tooltip-icon-background": [ "#ffffff", DARK_A0 ],
	"--input-color": [ "#000000", DARK_A100 ],
	"--tag-color": [ "#ffffff", DARK_A0 ],		// --accent-color: a0
	"--propertygrid-gadget-color": [ "#000000", DARK_A100 ],
	"--gauge-needle-back": [ "#000000", DARK_A100 ],
	"--input-background": [ "#ffffff/0.6", DARK_A0 + "/0.6" ],
	"--propertygrid-input-background": [ "#ffffff/0.6", DARK_A0 + "/0.6" ],
	"--label-icon-color": [ "#000000/0.44", DARK_A100 + "/0.44" ],
	"--button-icon-color": [ "#ffffff/0.64", DARK_A0 + "/0.64" ],		// --button-color: --accent-color, a0
	"--checkbox-check-color": [ "#ffffff", DARK_A0 ],
	"--radio-background": [ "#ffffff", DARK_A0 ],
	"--radio-check-color": [ "#ffffff", DARK_A0 ],
	"--color-dialog-background": [ "#ffffff", DARK_A0 ],
	"--listbox-title-background": [ "#ffffff", DARK_A0 ],
	"--listbox-title-color": [ "#000000", DARK_A100 ],
	"--panel-title-background": [ "#ffffff", DARK_A0 ],
	"--select-background": [ "#ffffff", DARK_A0 ],
	"--select-color": [ "#000000", DARK_A100 ],
	"--switch-thumb": [ "#ffffff", DARK_A0 ],
	"--tab-color-hover": [ "#000000", DARK_A100 ],
	"--textarea-background": [ "#ffffff/0.6", DARK_A0 + "/0.6" ],
	"--textarea-color": [ "#000000", DARK_A100 ],
	"--textarea-selection-color": [ "#ffffff", DARK_A0 ],
	"--tooltip-image-background": [ "#ffffff", DARK_A0 ],

	// the look of an inherited text, a transparent background
	"--tab-color": [ "#000000", DARK_A100 ],
	"--tab-color-selected": [ "#000000", DARK_A100 ],
	"--panel-title-color": [ "#000000", DARK_A100 ],
	"--calendar-day-color": [ "#000000", DARK_A100 ],
	"--treeitem-color": [ "#000000", DARK_A100 ],
	"--treeitem-color-hover": [ "#000000", DARK_A100 ],
	"--form-background": [ "#000000/0", "#000000/0" ],
	"--popup-background": [ "#000000/0", "#000000/0" ],
};

// the variables of the components that take a grey: the part of a100 in it
const COMPONENT_GREYS: Record<string, number> = {
	"--msgbox-log-background": 0.043,		// --background-ternary
	"--select-border": 0.118,				// --border
	"--select-arrow-color": 0.60,			// --text-ternary
	"--ol-button-background-active": 0.20,
	"--ol-button-background-hover": 0.067,
	"--ol-button-color-disabled": 0.20,
	"--switch-background": 0.067,
	"--chart-text": 0.60,					// --text-ternary
	"--chart-grid": 0.118,					// --border
	"--chart-axis": 0.239,					// --border-hover
	"--gauge-needle-dot": 0.60,				// --text-ternary
};

// the variables that point to other ones: [ variable, the one it takes, the alpha it adds ]
const POINTING: [ string, string, string ][] = [
	[ "--accent-background-light", "--accent-background", "/0.25" ],
	[ "--settingsview-hover-background", "--color-primary-a20", "" ],
];

// the same, for those of DockingView, defined on .x4dockingview
const DOCK_POINTING: [ string, string, string ][] = [
	[ "--dock-preview-background", "--accent-background", "/0.25" ],
	[ "--dock-title-background-hover", "--accent-background", "/0.25" ],
	[ "--dock-line", "--border", "" ],
	[ "--dock-title-color", "--text-ternary", "" ],
	[ "--dock-float-background", "--background-primary", "" ],
];

// the theme "dark" of x4: the colours of VS Code (Dark Modern)
const VSCODE: Record<string, string> = {
	"--background-primary": "#1f1f1f",
	"--text-primary": "#cccccc",
	"--text-secondary": "#9d9d9d",
	"--accent-background": "#245883",		// a60, the accent of the dark theme
	"--accent-color": "#ffffff",
	"--background-input": "#313131",
	"--border": "#3c3c3c",
	"--listbox-background": "#1f1f1f",
	"--tooltip-caption-color": "#ffffff",	// the title of a tooltip, light on its dark bar
	"--color-dialog-caption": "#181818",
	"--color-dialog-caption-text": "#cccccc",
	"--alert-color": "#ffffff",
};

/**
 * The colour painted for each variable, "#rrggbb" or "#rrggbb/alpha"; read in an element of the
 * class cls when it is given.
 */
async function readColors( names: string[], cls = "" ): Promise<Record<string, string>> {
	return tp.page.evaluate( ( [ list, holderClass ] ) => {
		const hex = ( value: number ) => {
			return Math.round( value ).toString( 16 ).padStart( 2, "0" );
		};

		// "" when opaque, else "/alpha" rounded to 2 decimals
		const alphaOf = ( alpha: string ) => {
			if( alpha === undefined || +alpha === 1 ) {
				return "";
			}

			return "/" + Math.round( +alpha * 100 ) / 100;
		};

		// the computed colour: rgb(r, g, b), rgba(r, g, b, a), or for a color-mix
		// color(srgb r g b / a) with components 0 to 1; written exactly, which the pixel of a
		// canvas (Color) does not keep for a colour that is not opaque
		const written = ( computed: string ) => {
			const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?/.exec( computed );
			if( srgb ) {
				return "#" + hex( +srgb[1] * 255 ) + hex( +srgb[2] * 255 ) + hex( +srgb[3] * 255 ) + alphaOf( srgb[4] );
			}

			const rgb = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec( computed );
			if( rgb ) {
				return "#" + hex( +rgb[1] ) + hex( +rgb[2] ) + hex( +rgb[3] ) + alphaOf( rgb[4] );
			}

			return computed;
		};

		// a probe in its holder, which carries the class
		const holder = document.createElement( "div" );
		holder.className = holderClass;
		document.body.appendChild( holder );

		const probe = document.createElement( "div" );
		holder.appendChild( probe );

		const result: Record<string, string> = {};
		for( const name of list ) {
			probe.style.backgroundColor = `var(${name})`;
			result[name] = written( getComputedStyle( probe ).backgroundColor );
		}

		holder.remove( );
		return result;
	}, [ names, cls ] as const );
}

/**
 * The same as readColors, with the ends of the scale reversed on <html> while it reads.
 */
async function readReversed( names: string[], cls = "" ): Promise<Record<string, string>> {
	await tp.page.evaluate( ( [ a0, a100 ] ) => {
		const style = document.documentElement.style;
		style.setProperty( "--color-primary-a0", a0 );
		style.setProperty( "--color-primary-a100", a100 );
	}, [ DARK_A0, DARK_A100 ] );

	const colors = await readColors( names, cls );

	// the scale of x4 again
	await tp.page.evaluate( ( ) => {
		const style = document.documentElement.style;
		style.removeProperty( "--color-primary-a0" );
		style.removeProperty( "--color-primary-a100" );
	} );

	return colors;
}

/**
 * True when the grey "#rrggbb" is, within 1, the mix of the reversed ends with the part a100Part
 * of a100.
 */
function isReversedMix( color: string, a100Part: number ): boolean {
	const expected = Math.round( 0xf0 * a100Part + 0x1e * ( 1 - a100Part ) );
	const red = parseInt( color.slice( 1, 3 ), 16 );
	return Math.abs( red - expected ) <= 1;
}

/**
 * The grey "#vvvvvv" of the scale of x4 (white to black) with the part a100Part of black.
 */
function lightGrey( a100Part: number ): string {
	const level = hexByte( 255 * ( 1 - a100Part ) );
	return "#" + level + level + level;
}

/**
 * A component 0-255 in two hex digits.
 */
function hexByte( value: number ): string {
	return Math.round( value ).toString( 16 ).padStart( 2, "0" );
}

/**
 * "name: got, expected" for each name whose colour is not the one expected.
 */
function mismatches( got: Record<string, string>, expected: Record<string, string> ): string[] {
	const wrong: string[] = [];

	for( const [ name, value ] of Object.entries( expected ) ) {
		if( got[name] !== value ) {
			wrong.push( `${name}: ${got[name]}, expected ${value}` );
		}
	}

	return wrong;
}

/**
 * The theme of the page: the classes x4theme-* of <html>, and the name getTheme gives.
 */
async function themeOfPage( ) {
	return tp.page.evaluate( ( ) => {
		const classes = [ ...document.documentElement.classList ];
		const themes = classes.filter( name => name.startsWith( "x4theme-" ) );
		return { classes: themes.join( "," ), theme: window.x4.Application.getTheme( ) };
	} );
}

/**
 * Sets the theme of the page.
 */
async function setTheme( name: string ) {
	await tp.page.evaluate( ( theme ) => {
		window.x4.Application.setTheme( theme );
	}, name );
}

test( "light: the global variables have the greys of x4", async ( ) => {
	const light = await readColors( Object.keys( BASE_VARS ) );

	const expected: Record<string, string> = {};
	for( const [ name, [ , value ] ] of Object.entries( BASE_VARS ) ) {
		expected[name] = value;
	}

	assert.deepEqual( mismatches( light, expected ), [] );
} );

test( "the scale reversed: each global variable the same mix of the two ends", async ( ) => {
	const reversed = await readReversed( Object.keys( BASE_VARS ) );

	const wrong: string[] = [];
	for( const [ name, [ part ] ] of Object.entries( BASE_VARS ) ) {
		if( !isReversedMix( reversed[name], part ) ) {
			wrong.push( `${name}: ${reversed[name]}, part ${part} of a100` );
		}
	}

	assert.deepEqual( wrong, [] );
} );

test( "the texts of alert, warning and success stay white, in light and reversed", async ( ) => {
	const light = await readColors( WHITES );
	const reversed = await readReversed( WHITES );

	const expected: Record<string, string> = {};
	for( const name of WHITES ) {
		expected[name] = "#ffffff";
	}

	assert.deepEqual( mismatches( light, expected ), [] );
	assert.deepEqual( mismatches( reversed, expected ), [] );
} );

test( "the variables of the components on an end of the scale: follow it, in light and reversed", async ( ) => {
	const names = Object.keys( COMPONENT_COLORS );
	const light = await readColors( names );
	const reversed = await readReversed( names );

	const expectedLight: Record<string, string> = {};
	const expectedReversed: Record<string, string> = {};
	for( const [ name, [ inLight, inReversed ] ] of Object.entries( COMPONENT_COLORS ) ) {
		expectedLight[name] = inLight;
		expectedReversed[name] = inReversed;
	}

	assert.deepEqual( mismatches( light, expectedLight ), [] );
	assert.deepEqual( mismatches( reversed, expectedReversed ), [] );
} );

test( "the variables of the components on a grey: the grey of x4 in light, the mix reversed", async ( ) => {
	const names = Object.keys( COMPONENT_GREYS );
	const light = await readColors( names );
	const reversed = await readReversed( names );

	const wrong: string[] = [];
	for( const [ name, part ] of Object.entries( COMPONENT_GREYS ) ) {
		const isLightGrey = light[name] === lightGrey( part );
		const isMix = isReversedMix( reversed[name], part );

		if( !isLightGrey || !isMix ) {
			wrong.push( `${name}: ${light[name]} in light, ${reversed[name]} reversed, part ${part} of a100` );
		}
	}

	assert.deepEqual( wrong, [] );
} );

test( "the variables that point to others: their colour, with the alpha they add, in light and reversed", async ( ) => {
	const pointed = [ ...POINTING, ...DOCK_POINTING ].map( ( [ , other ] ) => other );
	const names = [ ...POINTING.map( ( [ name ] ) => name ), ...pointed ];
	const dockNames = DOCK_POINTING.map( ( [ name ] ) => name );

	const light = await readColors( names );
	const reversed = await readReversed( names );
	const dockLight = await readColors( dockNames, "x4dockingview" );
	const dockReversed = await readReversed( dockNames, "x4dockingview" );

	// each variable against the one it points to, read in the same scale
	const wrong: string[] = [];
	const check = ( list: [ string, string, string ][], ownLight: Record<string, string>, ownReversed: Record<string, string> ) => {
		for( const [ name, other, alpha ] of list ) {
			const isLight = ownLight[name] === light[other] + alpha;
			const isReversed = ownReversed[name] === reversed[other] + alpha;

			if( !isLight || !isReversed ) {
				wrong.push( `${name}: ${ownLight[name]}, ${ownReversed[name]}; ${other}${alpha}: ${light[other]}, ${reversed[other]}` );
			}
		}
	};

	check( POINTING, light, reversed );
	check( DOCK_POINTING, dockLight, dockReversed );

	assert.deepEqual( wrong, [] );
} );

test( "a select draws its arrow in --select-arrow-color; a textarea has the colours of an input", async ( ) => {
	const looks = await tp.page.evaluate( ( ) => {
		const select = document.createElement( "select" );
		select.className = "x4select";

		const area = document.createElement( "textarea" );
		area.className = "x4simpletextarea";

		document.body.append( select, area );
		const selectStyle = getComputedStyle( select );
		const areaStyle = getComputedStyle( area );

		const result = {
			arrow: selectStyle.backgroundImage,
			arrowSize: selectStyle.backgroundSize,
			areaBackground: areaStyle.backgroundColor,
			areaColor: areaStyle.color,
		};

		select.remove( );
		area.remove( );
		return result;
	} );

	// the arrow: two gradients in #666, written rgb( ) or color(srgb ...) by the browser
	const gradientCount = looks.arrow.split( "linear-gradient" ).length - 1;
	const isArrowColor = /rgb\(102, 102, 102\)|color\(srgb 0\.4 0\.4 0\.4\)/.test( looks.arrow );
	assert.equal( gradientCount, 2, looks.arrow );
	assert.ok( isArrowColor, looks.arrow );
	assert.equal( looks.arrowSize, "5px 5px, 5px 5px" );

	// the background of an input, a color-mix: written color(srgb r g b / a) by the browser
	assert.match( looks.areaBackground, /^(rgba\(255, 255, 255, 0\.6\)|color\(srgb 1 1 1 \/ 0\.6\))$/ );
	assert.equal( looks.areaColor, "rgb(0, 0, 0)" );
} );

test( "Color reads a variable and the colours the browser knows; a value it does not know is invalid", async ( ) => {
	const colors = await tp.page.evaluate( ( ) => {
		const read = ( value: string ) => {
			const color = new window.x4.Color( value );
			return { hex: color.toHexString( ).toLowerCase( ), invalid: color.isInvalid( ) };
		};

		return {
			border: read( "var(--border)" ),
			hsl: read( "hsl(120, 100%, 25%)" ),
			oklch: read( "var(--color-gray-500)" ),
			unknown: read( "nocolor" ),
		};
	} );

	assert.deepEqual( colors.border, { hex: "#e1e1e1", invalid: false } );
	assert.deepEqual( colors.hsl, { hex: "#008000", invalid: false } );

	// an oklch of colors.scss: read, not the red of an invalid colour
	assert.equal( colors.oklch.invalid, false );
	assert.notEqual( colors.oklch.hex, "#ff0000" );
	assert.equal( colors.unknown.invalid, true );
} );

test( "Application.setTheme: the class x4theme-<name> on <html> in place of the one before, none for \"\"; getTheme its name", async ( ) => {
	await setTheme( "dark" );
	const onDark = await themeOfPage( );

	// a theme of an application, in place of the dark one
	await setTheme( "pink" );
	const onPink = await themeOfPage( );

	await setTheme( "" );
	const onLight = await themeOfPage( );

	assert.deepEqual( onDark, { classes: "x4theme-dark", theme: "dark" } );
	assert.deepEqual( onPink, { classes: "x4theme-pink", theme: "pink" } );
	assert.deepEqual( onLight, { classes: "", theme: "" } );
} );

test( "the theme \"dark\" of x4: the colours of VS Code Dark Modern", async ( ) => {
	await setTheme( "dark" );
	const dark = await readColors( Object.keys( VSCODE ) );
	await setTheme( "" );

	assert.deepEqual( mismatches( dark, VSCODE ), [] );
} );
