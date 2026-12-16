/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file chart.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Chart: odd axes, and a click on a point of a serie without values. Three charts in a Panel:
 * - #chart-min: yaxis.min 100, above all its values;
 * - #chart-step: bars stacked, xaxis.step 0.3, its second serie without values;
 * - #chart-click: lines stacked with their points, its second serie without values (it counts
 *   0: its points are drawn on those of the first one); its click is kept in window.chartClick.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		chartClick: string;		// the last click on #chart-click: "serie <s>, index <i>, value <v>"
	}
}

/**
 * Puts the three charts on the stage, and waits for them to be drawn.
 */
async function mountCharts( page: Page ) {
	await page.evaluate( ( ) => {
		const { Chart, Panel } = window.x4;
		const height = { height: "120px" };

		const min = new Chart( { id: "chart-min", series: [ { values: [ 10, 20, 30 ] } ], yaxis: { min: 100 }, style: height } );

		const step = new Chart( {
			id: "chart-step", type: "bar", stacked: true, style: height,
			series: [ { values: [ 1, 2, 3, 2 ] }, { values: [ ] } ],
			xaxis: { step: 0.3 },
		} );

		const clickable = new Chart( {
			id: "chart-click", type: "line", stacked: true, style: height,
			series: [ { values: [ 1, 2, 3 ], dots: true }, { values: [ ], dots: true } ],
			click: ev => {
				window.chartClick = `serie ${ev.serie}, index ${ev.index}, value ${ev.value}`;
			},
		} );

		window.chartClick = "";
		window.mount( new Panel( { title: "Chart", width: 340, content: [ min, step, clickable ] } ) );
	} );

	// each chart is drawn once it has a size
	await page.waitForSelector( "#chart-min path", { state: "attached" } );
	await page.waitForSelector( "#chart-step .bar", { state: "attached" } );
	await page.waitForSelector( "#chart-click [data-serie=\"1\"]", { state: "attached" } );
}

const tp = usePage( { setup: mountCharts, viewport: { width: 1400, height: 1000 } } );

/**
 * Clicks a point of #chart-click and gives what its click event said. The event is sent to the
 * point itself: the points of the two series are at the same place.
 */
async function clickPoint( serie: number, index: number ) {
	const point = tp.page.locator( `#chart-click [data-serie="${serie}"][data-index="${index}"]` );
	await point.dispatchEvent( "click" );
	return tp.page.evaluate( ( ) => window.chartClick );
}

test( "yaxis.min above all the values: no NaN in the chart", async ( ) => {
	const html = await tp.page.evaluate( ( ) => document.getElementById( "chart-min" ).innerHTML );
	assert.ok( !html.includes( "NaN" ), "NaN in #chart-min" );
} );

test( "xaxis.step 0.3, stacked with a serie without values: the bars of the first drawn", async ( ) => {
	const bars = await tp.page.evaluate( ( ) => document.querySelectorAll( "#chart-step .bar" ).length );
	assert.equal( bars, 4 );
} );

test( "a click on a point of the serie without values: its click, value undefined", async ( ) => {
	const said = await clickPoint( 1, 1 );
	assert.equal( said, "serie 1, index 1, value undefined" );
} );

test( "a click on a point of the first serie: its click, its value", async ( ) => {
	const said = await clickPoint( 0, 1 );
	assert.equal( said, "serie 0, index 1, value 2" );
} );
