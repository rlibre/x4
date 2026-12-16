/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file timeline.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Timeline: its marks, its lines, its times, its click. The same four events in #timeline-v
 * (vertical by default) and in #timeline-h (vertical: false), each in a Panel: two done (2 hours
 * and 52 minutes ago), two to come; the last one has no icon and no date. The clicks on
 * #timeline-v are counted in window.timelineClick.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		timelineClick: string;		// the last click on #timeline-v: "click <count>: <title>"
	}
}

/**
 * Puts the two timelines on the stage.
 */
async function mountTimelines( page: Page ) {
	await page.evaluate( ( ) => {
		const { HBox, Panel, Timeline } = window.x4;

		// a date some minutes ago
		const ago = ( minutes: number ) => {
			return new Date( Date.now( ) - minutes * 60000 );
		};

		const plus = `<svg viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`;
		const check = `<svg viewBox="0 0 16 16"><path d="M2 8.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
		const star = `<svg viewBox="0 0 16 16"><path d="M8 1l2.1 4.6 5 .5-3.8 3.4 1.1 4.9L8 11.9l-4.4 2.5 1.1-4.9L.9 6.1l5-.5z" fill="currentColor"/></svg>`;
		const events = [
			{ icon: plus, title: "New branch", text: "You've created new branch fix-notifications from master", date: ago( 120 ), done: true },
			{ icon: check, title: "Commits", text: "You've pushed 23 commits to fix-notifications branch", date: ago( 52 ), done: true },
			{ icon: star, title: "Pull request", text: "You've submitted a pull request (#187)", date: ago( 34 ) },
			{ title: "Code review", text: "No icon, no date: no time shown" },
		];

		let clicks = 0;
		const vertical = new Timeline( {
			id: "timeline-v",
			items: events,
			click: ev => {
				clicks++;
				window.timelineClick = `click ${clicks}: ${ev.context.title}`;
			},
		} );

		const horizontal = new Timeline( { id: "timeline-h", vertical: false, items: events } );

		window.timelineClick = "";
		window.mount( new HBox( { style: { alignItems: "flex-start", gap: "8px" }, content: [
			new Panel( { title: "Timeline", width: 300, content: vertical } ),
			new Panel( { title: "Timeline vertical: false", width: 560, content: horizontal } ),
		] } ) );
	} );
}

const tp = usePage( { setup: mountTimelines, viewport: { width: 1400, height: 900 } } );

/**
 * What an item of a timeline shows: the middle of its mark, its title, the colour of its mark,
 * its icon, its line to the next one, its time.
 */
interface ItemLook {
	markX: number;				// the middle of the mark, in px of the page
	markY: number;				// the middle of the mark, in px of the page
	markBottom: number;			// the bottom of the mark
	titleY: number;				// the middle of the title
	titleTop: number;			// the top of the title
	markBackground: string;		// the colour of the mark, computed
	iconShown: boolean;			// false: the icon of the mark is hidden
	lineShown: boolean;			// false: no line to the next event
	lineStyle: string;			// of the side of the line that has a width: solid, dashed
	lineColor: string;			// of the side of the line that has a width
	time: string;				// the relative time written; null: none
}

/**
 * The items of a timeline, whether it is vertical, and the accent as the browser computes it.
 */
async function readTimeline( id: string ): Promise<{ accent: string, vertical: boolean, items: ItemLook[] }> {
	return tp.page.evaluate( ( timelineId ) => {
		// the accent, as the browser computes it
		const probe = document.createElement( "div" );
		probe.style.backgroundColor = "var(--accent-background)";
		document.body.appendChild( probe );
		const accent = getComputedStyle( probe ).backgroundColor;
		probe.remove( );

		const timeline = document.getElementById( timelineId );
		const items = [ ...timeline.querySelectorAll( ":scope > .item" ) ];

		const looks = items.map( item => {
			const mark = item.querySelector( ".mark" ).getBoundingClientRect( );
			const title = item.querySelector( ".title" ).getBoundingClientRect( );
			const lineStyle = getComputedStyle( item.querySelector( ".line" ) );
			const icon = item.querySelector( ".mark .x4icon" );
			const time = item.querySelector( ".time" );

			// the line is a border: the left one when vertical, the top one else
			const onLeft = lineStyle.borderLeftWidth !== "0px";

			return {
				markX: Math.round( mark.left + mark.width / 2 ),
				markY: Math.round( mark.top + mark.height / 2 ),
				markBottom: Math.round( mark.bottom ),
				titleY: Math.round( title.top + title.height / 2 ),
				titleTop: Math.round( title.top ),
				markBackground: getComputedStyle( item.querySelector( ".mark" ) ).backgroundColor,
				iconShown: getComputedStyle( icon ).display !== "none",
				lineShown: lineStyle.display !== "none",
				lineStyle: onLeft ? lineStyle.borderLeftStyle : lineStyle.borderTopStyle,
				lineColor: onLeft ? lineStyle.borderLeftColor : lineStyle.borderTopColor,
				time: time ? time.textContent : null,
			};
		} );

		return { accent, vertical: timeline.classList.contains( "vertical" ), items: looks };
	}, id );
}

/**
 * True when two positions are the same, within 2px.
 */
function near( a: number, b: number ) {
	return Math.abs( a - b ) <= 2;
}

/**
 * True when each value is greater than the one before it.
 */
function increasing( values: number[] ) {
	return values.every( ( value, i ) => i == 0 || value > values[i - 1] );
}

test( "vertical by default; vertical: false is not", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const h = await readTimeline( "timeline-h" );

	assert.equal( v.vertical, true );
	assert.equal( h.vertical, false );
} );

test( "vertical: the marks one under the other, each title on the middle of its mark", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const first = v.items[0];

	for( const item of v.items ) {
		assert.ok( near( item.markX, first.markX ), `mark at x ${item.markX}, the first at ${first.markX}` );
		assert.ok( near( item.titleY, item.markY ), `title at y ${item.titleY}, its mark at ${item.markY}` );
	}

	assert.ok( increasing( v.items.map( item => item.markY ) ), "the marks are not one under the other" );
} );

test( "side by side: the marks on one line, the content under them", async ( ) => {
	const h = await readTimeline( "timeline-h" );
	const first = h.items[0];

	for( const item of h.items ) {
		assert.ok( near( item.markY, first.markY ), `mark at y ${item.markY}, the first at ${first.markY}` );
		assert.ok( item.titleTop >= item.markBottom, `title at ${item.titleTop}, its mark ends at ${item.markBottom}` );
	}

	assert.ok( increasing( h.items.map( item => item.markX ) ), "the marks are not side by side" );
} );

test( "a mark done is in the accent, one to come is not", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const backgrounds = v.items.map( item => item.markBackground === v.accent );

	assert.deepEqual( backgrounds.slice( 0, 3 ), [ true, true, false ] );
} );

test( "the lines: done to done solid in the accent, done to coming solid in grey, coming to coming dashed", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const h = await readTimeline( "timeline-h" );
	const [ v0, v1, v2 ] = v.items;
	const [ h0, h1, h2 ] = h.items;

	assert.deepEqual( [ v0.lineStyle, v0.lineColor ], [ "solid", v.accent ] );
	assert.deepEqual( [ h0.lineStyle, h0.lineColor ], [ "solid", v.accent ] );

	assert.equal( v1.lineStyle, "solid" );
	assert.notEqual( v1.lineColor, v.accent );
	assert.equal( h1.lineStyle, "solid" );

	assert.equal( v2.lineStyle, "dashed" );
	assert.notEqual( v2.lineColor, v.accent );
	assert.equal( h2.lineStyle, "dashed" );
} );

test( "no line after the last event", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const h = await readTimeline( "timeline-h" );
	const shown = v.items.map( item => item.lineShown );

	assert.deepEqual( shown, [ true, true, true, false ] );
	assert.equal( h.items[3].lineShown, false );
} );

test( "no icon: the mark without its icon", async ( ) => {
	const v = await readTimeline( "timeline-v" );

	assert.equal( v.items[0].iconShown, true );
	assert.equal( v.items[3].iconShown, false );
} );

test( "a date is written relative to now, in the locale; no date, no time", async ( ) => {
	const v = await readTimeline( "timeline-v" );
	const h = await readTimeline( "timeline-h" );

	assert.equal( v.items[0].time, "il y a 2 heures" );
	assert.equal( v.items[1].time, "il y a 52 minutes" );
	assert.equal( v.items[3].time, null );
	assert.equal( h.items[3].time, null );
} );

test( "a click on the title of an event, then on a mark: click once each time, with its item", async ( ) => {
	await tp.page.click( "#timeline-v > .item:nth-child(2) .title" );
	const onTitle = await tp.page.evaluate( ( ) => window.timelineClick );

	await tp.page.click( "#timeline-v > .item:nth-child(3) .mark" );
	const onMark = await tp.page.evaluate( ( ) => window.timelineClick );

	assert.equal( onTitle, "click 1: Commits" );
	assert.equal( onMark, "click 2: Pull request" );
} );
