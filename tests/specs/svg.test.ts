/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file svg.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * core_svg: SvgPath.arc (a whole turn, the arcs drawn counter-clockwise), quadraticCurveTo (the
 * command written, the curve drawn), the classes of an SvgItem and of a Component (the spaces
 * between the names), addStop, strokeCap, getNumAttr, and an SvgIcon whose svg has a width in %.
 * The paths are measured on screen (getTotalLength), in an <svg> of the page made by the setup.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		svgMeasure: SVGSVGElement;		// an <svg> in the page: a path measured on screen goes in it
	}
}

/**
 * Puts in the page the <svg> where the paths are measured.
 */
async function makeMeasure( page: Page ) {
	await page.evaluate( ( ) => {
		const svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );
		document.body.appendChild( svg );
		window.svgMeasure = svg;
	} );
}

const tp = usePage( { setup: makeMeasure } );

// the radius of the arcs measured, and the length of their whole circle
const RADIUS = 40;
const CIRCLE = 2 * Math.PI * RADIUS;

/**
 * True when a length measured by the browser is the one wanted: it follows a curve by small
 * segments, half a pixel is its margin.
 */
function near( value: number, wanted: number ) {
	return Math.abs( value - wanted ) < 0.5;
}

/**
 * The length on screen of arc( 50, 50, RADIUS, start, end, clockwise ).
 */
async function arcLength( start: number, end: number, clockwise: boolean ): Promise<number> {
	return tp.page.evaluate( ( [ from, to, cw, radius ] ) => {
		const { SvgBuilder } = window.x4;
		const path = new SvgBuilder( ).path( ).arc( 50, 50, radius, from, to, cw ).getDom( ) as SVGPathElement;

		window.svgMeasure.appendChild( path );
		return path.getTotalLength( );
	}, [ start, end, clockwise, RADIUS ] as const );
}

/**
 * The length of the quadratic curve from p0 to p2, control point p1: the length of a polyline
 * of 10000 of its points, B(t) = (1-t)² p0 + 2 (1-t) t p1 + t² p2.
 */
function quadLength( p0: { x: number, y: number }, p1: { x: number, y: number }, p2: { x: number, y: number } ) {
	const steps = 10000;
	let length = 0;
	let prev = p0;

	for( let i = 1; i <= steps; i++ ) {
		const t = i / steps;
		const a = ( 1 - t ) * ( 1 - t );
		const b = 2 * ( 1 - t ) * t;
		const c = t * t;
		const point = {
			x: a * p0.x + b * p1.x + c * p2.x,
			y: a * p0.y + b * p1.y + c * p2.y,
		};

		length += Math.hypot( point.x - prev.x, point.y - prev.y );
		prev = point;
	}

	return length;
}

// ### arc ####################################################################

test( "arc( 0, 360 ): the whole circle", async ( ) => {
	const length = await arcLength( 0, 360, true );
	assert.ok( near( length, CIRCLE ), `length ${length}` );
} );

test( "arc( 0, 90 ), clockwise: a quarter", async ( ) => {
	const length = await arcLength( 0, 90, true );
	assert.ok( near( length, CIRCLE / 4 ), `length ${length}` );
} );

test( "arc( 0, 90, false ), counter-clockwise: three quarters", async ( ) => {
	const length = await arcLength( 0, 90, false );
	assert.ok( near( length, CIRCLE * 3 / 4 ), `length ${length}` );
} );

test( "arc( 90, 0 ), clockwise: three quarters", async ( ) => {
	const length = await arcLength( 90, 0, true );
	assert.ok( near( length, CIRCLE * 3 / 4 ), `length ${length}` );
} );

test( "arc( 0, 360, false ): the whole circle", async ( ) => {
	const length = await arcLength( 0, 360, false );
	assert.ok( near( length, CIRCLE ), `length ${length}` );
} );

test( "arc( 50, 50, 10, 0, 90 ): from the top to the right", async ( ) => {
	const d = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		return new SvgBuilder( ).path( ).arc( 50, 50, 10, 0, 90 ).getDom( ).getAttribute( "d" );
	} );

	assert.equal( d, "M50,40A10,10 0 0 1 60,50" );
} );

// ### quadraticCurveTo #######################################################

test( "quadraticCurveTo writes its command, draws the curve, returns the path", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const path = new SvgBuilder( ).path( ).moveTo( 20, 90 );
		const returned = path.quadraticCurveTo( 150, 10, 280, 90 );
		const dom = path.getDom( ) as SVGPathElement;
		window.svgMeasure.appendChild( dom );

		// the curve is symmetric: the point at half its length is the point at t = 0.5
		const length = dom.getTotalLength( );
		const middle = dom.getPointAtLength( length / 2 );

		return {
			d: dom.getAttribute( "d" ),
			length,
			middle: { x: middle.x, y: middle.y },
			returnsPath: returned === path,
		};
	} );

	const wanted = quadLength( { x: 20, y: 90 }, { x: 150, y: 10 }, { x: 280, y: 90 } );

	assert.equal( got.d, "M20,90Q150,10 280,90" );
	assert.ok( near( got.length, wanted ), `length ${got.length}, wanted ${wanted}` );
	// (p0 + 2 p1 + p2) / 4
	assert.ok( near( got.middle.x, 150 ) && near( got.middle.y, 50 ), JSON.stringify( got.middle ) );
	assert.equal( got.returnsPath, true );
} );

test( "two quadratic curves chained: both commands, the sum of their lengths", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const path = new SvgBuilder( ).path( ).moveTo( 320, 50 ).quadraticCurveTo( 370, 0, 420, 50 ).quadraticCurveTo( 470, 100, 520, 50 );
		const dom = path.getDom( ) as SVGPathElement;
		window.svgMeasure.appendChild( dom );

		return { d: dom.getAttribute( "d" ), length: dom.getTotalLength( ) };
	} );

	// an S: two curves
	const first = quadLength( { x: 320, y: 50 }, { x: 370, y: 0 }, { x: 420, y: 50 } );
	const second = quadLength( { x: 420, y: 50 }, { x: 470, y: 100 }, { x: 520, y: 50 } );

	assert.equal( got.d, "M320,50Q370,0 420,50Q470,100 520,50" );
	assert.ok( near( got.length, first + second ), `length ${got.length}, wanted ${first + second}` );
} );

// ### Classes ################################################################

test( "SvgItem: removeClass( \"\" ) and addClass( \"\" ) return the item, for chaining", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const path = new SvgBuilder( ).path( );
		const removed = path.removeClass( "" ) === path;
		const added = path.addClass( "" ).addClass( "x" ) === path;

		return { removed, added, cls: path.getDom( ).getAttribute( "class" ) };
	} );

	assert.deepEqual( got, { removed: true, added: true, cls: "x" } );
} );

test( "SvgItem: addClass( \"a  b\" ) adds a and b, removeClass( \" a\" ) removes a", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const path = new SvgBuilder( ).path( );

		path.addClass( "a  b" );
		const added = path.getDom( ).getAttribute( "class" );

		path.removeClass( " a" );
		const removed = path.getDom( ).getAttribute( "class" );

		return { added, removed };
	} );

	assert.deepEqual( got, { added: "a b", removed: "b" } );
} );

test( "Component: addClass( \"  \" ) adds nothing; \" c  d \" adds c and d; removeClass( \"  c \" ) removes c", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { Component } = window.x4;
		const comp = new Component( { } );
		const before = comp.dom.className;

		comp.addClass( "  " );
		const spacesOnly = comp.dom.className === before;

		comp.addClass( " c  d " );
		const added = comp.hasClass( "c" ) && comp.hasClass( "d" );

		comp.removeClass( "  c " );
		const removed = !comp.hasClass( "c" ) && comp.hasClass( "d" );

		return { spacesOnly, added, removed };
	} );

	assert.deepEqual( got, { spacesOnly: true, added: true, removed: true } );
} );

// ### Attributes and gradients ###############################################

test( "addStop: a number is a percentage (20 → \"20%\"), \"50%\" as it is", async ( ) => {
	const offsets = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const gradient = new SvgBuilder( ).linear_gradient( 0, 0, 100, 0 ).addStop( "50%", "red" ).addStop( 20, "blue" );
		const stops = [ ...gradient.getDom( ).querySelectorAll( "stop" ) ];

		return stops.map( stop => stop.getAttribute( "offset" ) );
	} );

	assert.deepEqual( offsets, [ "50%", "20%" ] );
} );

test( "strokeCap( \"square\" ); getNumAttr: 0 when not set, 1.5 for \"1.5\"", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { SvgBuilder } = window.x4;
		const rect = new SvgBuilder( ).rect( 0, 0, 1, 1 ).strokeCap( "square" );
		rect.setAttr( "stroke-width", "1.5" );

		return {
			cap: rect.getAttr( "stroke-linecap" ),
			missing: rect.getNumAttr( "missing" ),
			width: rect.getNumAttr( "stroke-width" ),
		};
	} );

	assert.deepEqual( got, { cap: "square", missing: 0, width: 1.5 } );
} );

// ### SvgIcon ################################################################

test( "SvgIcon: an svg with a width in % keeps its 4 squares", async ( ) => {
	const squares = await tp.page.evaluate( ( ) => {
		const { Component, SvgIcon } = window.x4;
		const holder = new Component( { id: "svg-icon", style: { width: "60px", height: "60px" } } );
		const icon = new SvgIcon( `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="100%"><rect x="0" y="0" width="9" height="9" fill="#c0392b"/><rect x="11" y="0" width="9" height="9" fill="#27ae60"/><rect x="0" y="11" width="9" height="9" fill="#2980b9"/><rect x="11" y="11" width="9" height="9" fill="#f39c12"/></svg>` );

		holder.dom.appendChild( icon.getDom( ) );
		window.mount( holder );

		return document.querySelectorAll( "#svg-icon rect" ).length;
	} );

	assert.equal( squares, 4 );
} );
