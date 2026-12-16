/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gantt.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Gantt: setTasks and the task selected, an end dragged that stops on a step by the day, the
 * line of now that follows the time.
 * The clock of the page is Playwright's, from monday 2026-11-30 08:00: the days of the tasks and
 * those wanted here are counted from that day. #gantt, by the scale "day": a project around
 * that day, three groups (one closed), two milestones, Review in hours (14:00 - 17:00 of the
 * day), the columns of the title, the dates, the duration and the progress; 700px high. Each test that changes its tasks starts from
 * a new #gantt.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Gantt } from "@x4/gantt";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		gantt: Gantt;									// #gantt, on the stage
		ganttChange: { start: string, end: string };	// the dates of its last change, as "day/month h:mm"
		ganttSelections: number;						// its selectionChange since it was mounted
	}
}

// the time of the page when it opens: a monday at 08:00
const START = new Date( 2026, 10, 30, 8, 0 );

/**
 * Puts a new #gantt on the stage, its tasks around the day of the page, and waits for its bars.
 */
async function mountGantt( page: Page ) {
	await page.evaluate( ( ) => {
		const { Gantt } = window.x4gantt;

		// a day from the day of the page, at midnight or at an hour
		const day = ( offset: number, hours = 0 ) => {
			const d = new Date( );
			return new Date( d.getFullYear( ), d.getMonth( ), d.getDate( ) + offset, hours );
		};

		// a date as "day/month h:mm", local
		const text = ( d: Date ) => {
			const minutes = String( d.getMinutes( ) ).padStart( 2, "0" );
			return `${d.getDate( )}/${d.getMonth( ) + 1} ${d.getHours( )}:${minutes}`;
		};

		const tasks = [
			{ id: "spec", title: "Specification", color: "#43a047", children: [
				{ id: "needs", title: "Needs", start: day( -10 ), end: day( -6 ), progress: 100 },
				{ id: "design", title: "Design", start: day( -5 ), end: day( -1 ), progress: 80, deps: [ "needs" ] },
				{ id: "review", title: "Review", start: day( 0, 14 ), end: day( 0, 17 ), deps: [ "design" ], tooltip: "With the client, <b>room B</b>" },
				{ id: "spec-ok", title: "Specification approved", start: day( 1 ), milestone: true, deps: [ "review" ] },
			] },
			{ id: "dev", title: "Development", color: "#fb8c00", children: [
				{ id: "core", title: "Core", start: day( 2 ), end: day( 12 ), progress: 30, deps: [ "spec-ok" ], tooltip: "The engine: <b>2 developers</b>" },
				{ id: "api", title: "Server API", start: day( 4 ), end: day( 9 ), progress: 50, deps: [ "spec-ok" ] },
				{ id: "ui", title: "User interface", start: day( 6 ), end: day( 18 ), progress: 10, deps: [ "api" ], color: "#e53935" },
			] },
			{ id: "tests", title: "Tests", color: "#8e24aa", children: [
				{ id: "unit", title: "Unit tests", start: day( 10 ), end: day( 20 ), deps: [ "core" ] },
				{ id: "beta", title: "Beta", start: day( 21 ), end: day( 30 ), deps: [ "ui", "unit" ] },
			] },
			{ id: "doc", title: "Documentation", open: false, children: [
				{ id: "guide", title: "Guide", start: day( 14 ), end: day( 24 ) },
				{ id: "api-doc", title: "API reference", start: day( 16 ), end: day( 26 ) },
			] },
			{ id: "release", title: "Release", start: day( 31 ), milestone: true, deps: [ "beta" ], color: null },
		];

		const gantt = new Gantt( {
			id: "gantt",
			height: 700,
			tasks,
			columns: [
				{ id: "title", width: 200 },
				{ id: "start", width: 130 },
				{ id: "end", width: 130 },
				{ id: "duration", width: 80, align: "right" },
				{ id: "progress", width: 90, align: "right" },
			],
			change: ev => {
				window.ganttChange = { start: text( ev.start ), end: text( ev.end ) };
			},
			selectionChange: ( ) => {
				window.ganttSelections++;
			},
		} );

		window.gantt = gantt;
		window.ganttChange = null;
		window.ganttSelections = 0;
		window.mount( gantt );
	} );

	await page.waitForSelector( "#gantt .lane .bar" );
}

/**
 * The clock of the page set at START, the page opened again under it, then #gantt.
 */
async function setup( page: Page ) {
	await page.clock.install( { time: START } );
	await page.reload( );
	await page.waitForSelector( "#stage", { state: "attached" } );
	await mountGantt( page );
}

const tp = usePage( { setup, viewport: { width: 1400, height: 800 } } );

/**
 * A day from START, at an hour, as the change gives it: "day/month h:mm".
 */
function day( offset: number, hours = 0, minutes = 0 ) {
	const d = new Date( START.getFullYear( ), START.getMonth( ), START.getDate( ) + offset );
	const mm = String( minutes ).padStart( 2, "0" );
	return `${d.getDate( )}/${d.getMonth( ) + 1} ${hours}:${mm}`;
}

/**
 * The line of a task in the list on the left, by its title.
 */
function line( title: string ) {
	const text = tp.page.locator( ".text", { hasText: new RegExp( `^${title}$` ) } );
	return tp.page.locator( "#gantt .list > .row", { has: text } );
}

/**
 * The bar of a task, by its title.
 */
function bar( title: string ) {
	const label = tp.page.locator( ".label", { hasText: new RegExp( `^${title}$` ) } );
	return tp.page.locator( "#gantt .bar", { has: label } );
}

/**
 * Drags an end of a bar ("start" or "end") by dx px, and gives the dates of the change.
 */
async function drag( title: string, mode: "start" | "end", dx: number ) {
	const handle = bar( title ).locator( `.handle[data-mode="${mode}"]` );

	// the handles are shown over the bar
	await bar( title ).hover( );
	const box = await handle.boundingBox( );
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;

	// by steps: the drag starts after some pixels
	await tp.page.mouse.move( x, y );
	await tp.page.mouse.down( );
	await tp.page.mouse.move( x + dx / 2, y, { steps: 3 } );
	await tp.page.mouse.move( x + dx, y, { steps: 3 } );
	await tp.page.mouse.up( );

	return tp.page.evaluate( ( ) => window.ganttChange );
}

// ### setTasks ###############################################################

test( "setTasks without the task selected: no selection, no selectionChange", async ( ) => {
	await line( "Core" ).click( );

	const got = await tp.page.evaluate( ( ) => {
		const gantt = window.gantt;
		const selected = gantt.getSelection( );
		const clicked = window.ganttSelections;

		const now = new Date( );
		gantt.setTasks( [ { id: "other", title: "Other", start: now, end: now } ] );

		return { selected, after: gantt.getSelection( ), fired: window.ganttSelections - clicked };
	} );

	assert.equal( got.selected, "core" );
	assert.equal( got.after, undefined );
	assert.equal( got.fired, 0 );
} );

test( "setTasks with the task selected: it stays selected, its line marked", async ( ) => {
	await mountGantt( tp.page );
	await line( "Core" ).click( );

	const kept = await tp.page.evaluate( ( ) => {
		const gantt = window.gantt;
		gantt.setTasks( gantt.props.tasks );
		return gantt.getSelection( );
	} );

	const marked = await line( "Core" ).evaluate( el => el.classList.contains( "selected" ) );

	assert.equal( kept, "core" );
	assert.equal( marked, true );
} );

// ### Ends dragged ###########################################################

test( "an end in hours dragged a little: the midnight after its day, its start kept", async ( ) => {
	await mountGantt( tp.page );

	// Review: 14:00 - 17:00 of the day
	const change = await drag( "Review", "end", 5 );

	assert.equal( change.start, day( 0, 14 ) );
	assert.equal( change.end, day( 0 ) );
} );

test( "a start dragged past an end in hours: the midnight before that end, the end kept", async ( ) => {
	// Core ends at 10:20 on day 12
	await tp.page.evaluate( ( ) => {
		const gantt = window.gantt;
		const core = gantt.props.tasks[1].children[0];
		core.end.setHours( 10, 20 );
		gantt.setTasks( gantt.props.tasks );
	} );

	const change = await drag( "Core", "start", 600 );

	assert.equal( change.start, day( 12 ) );
	assert.equal( change.end, day( 12, 10, 20 ) );
} );

test( "an end of whole days dragged before its start: a day long, its start kept", async ( ) => {
	// Server API: days 4 to 9
	const change = await drag( "Server API", "end", -600 );

	assert.equal( change.start, day( 4 ) );
	assert.equal( change.end, day( 4 ) );
} );

// ### Now ####################################################################

// last: it moves the clock of the page 6 hours on
test( "the line of now follows the time: 6 hours later, a quarter of a day to the right", async ( ) => {
	await mountGantt( tp.page );

	// the x of the line of now, in the viewBox of the grid (1px a unit); null: no line
	const nowX = ( ) => {
		return tp.page.evaluate( ( ) => {
			const path = document.querySelector<SVGPathElement>( "#gantt .grid .today" );
			return path ? path.getBBox( ).x : null;
		} );
	};

	const before = await nowX( );
	await tp.page.clock.runFor( 6 * 60 * 60 * 1000 );
	const after = await nowX( );

	// a day is 32px by the scale "day"
	assert.notEqual( before, null, "no line of now" );
	assert.ok( Math.abs( after - before - 8 ) < 0.5, `moved ${after - before}px` );
} );
