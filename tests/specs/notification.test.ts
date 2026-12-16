/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file notification.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Notification: the id and the class given; with loading, its icon turns; a long text and a long
 * address go on several lines, in its frame, its close button too.
 * Three notifications shown together: #notif-done (class notif-test, closable), #notif-loading,
 * #notif-long (closable).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Notification } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		notifs: Notification[];		// the three notifications shown
	}
}

/**
 * Shows the three notifications.
 */
async function showNotifications( page: Page ) {
	await page.evaluate( ( ) => {
		const { Notification } = window.x4;
		const text = "The report of the third quarter was saved in the folder of the accounts, with its appendices and the tables of the sales by region. "
			+ "https://example.com/reports/2026/third-quarter/accounts/appendices/sales-by-region.pdf";

		const done = new Notification( { id: "notif-done", cls: "notif-test", title: "Saved", text: "report.pdf was saved.", closable: true } );
		const loading = new Notification( { id: "notif-loading", title: "Saving", text: "report.pdf...", loading: true } );
		const long = new Notification( { id: "notif-long", title: "Saved", text, closable: true } );

		done.display( 5 );
		loading.display( 5 );
		long.display( 10 );

		window.notifs = [ done, loading, long ];
	} );

	await page.waitForSelector( "#notif-long" );
}

const tp = usePage( { setup: showNotifications } );

test( "a Notification: its id and its class given", async ( ) => {
	const classes = await tp.page.evaluate( ( ) => {
		const done = document.getElementById( "notif-done" );
		return {
			given: done.classList.contains( "notif-test" ),
			own: done.classList.contains( "x4notification" ),
		};
	} );

	assert.deepEqual( classes, { given: true, own: true } );
} );

test( "a Notification loading: its icon turns", async ( ) => {
	const animation = await tp.page.evaluate( ( ) => {
		const icon = document.querySelector( "#notif-loading .x4icon" );
		return getComputedStyle( icon ).animationName;
	} );

	assert.equal( animation, "rotating" );
} );

test( "a Notification with a long text: the text and the close button in its frame", async ( ) => {
	const inside = await tp.page.evaluate( ( ) => {
		const frame = document.getElementById( "notif-long" ).getBoundingClientRect( );
		const close = document.querySelector( "#notif-long .x4button" ).getBoundingClientRect( );
		const text = document.querySelector( "#notif-long .text" );

		const result = {
			closeInside: close.right <= frame.right,
			textInside: text.scrollWidth <= text.clientWidth,
		};

		// the last test: the notifications closed
		for( const notif of window.notifs ) {
			notif.close( );
		}

		return result;
	} );

	assert.deepEqual( inside, { closeInside: true, textInside: true } );
} );
