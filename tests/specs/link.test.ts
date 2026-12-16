/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file link.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Link: its click handler, followed unless it prevents the default; its content; its text.
 * #link-followed: a click handler that does not prevent; #link-blocked: one that calls
 * ev.preventDefault( ); #link-content: made of its content; #link-icon: an icon and a text.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Link } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		links: {
			clicks: { followed: number, blocked: number };	// the calls of the click handlers
			withIcon: Link;									// #link-icon
		};
	}
}

/**
 * Puts the four links on the stage.
 */
async function mountLinks( page: Page ) {
	await page.evaluate( ( ) => {
		const { Link, VBox, unsafe } = window.x4;
		const dot = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>`;
		const clicks = { followed: 0, blocked: 0 };

		const followed = new Link( { id: "link-followed", href: "#followed", text: "followed (click handler)", click: ( ) => {
			clicks.followed++;
		} } );

		const blocked = new Link( { id: "link-blocked", href: "#blocked", text: "not followed (preventDefault)", click: ( ev ) => {
			clicks.blocked++;
			ev.preventDefault( );
		} } );

		const content = new Link( { id: "link-content", href: "#content", content: unsafe`<b>custom</b> content` } );
		const withIcon = new Link( { id: "link-icon", href: "#icon", icon: dot, text: "with an icon" } );

		window.mount( new VBox( { content: [ followed, blocked, content, withIcon ] } ) );
		window.links = { clicks, withIcon };
	} );
}

const tp = usePage( { setup: mountLinks } );

/**
 * The hash of the page: where the last link followed went.
 */
async function hashOfPage( ): Promise<string> {
	return tp.page.evaluate( ( ) => location.hash );
}

/**
 * The calls of the click handlers.
 */
async function clicksOfLinks( ) {
	return tp.page.evaluate( ( ) => window.links.clicks );
}

test( "a handler that calls preventDefault: called, the link not followed", async ( ) => {
	await tp.page.locator( "#link-blocked" ).click( );

	const hash = await hashOfPage( );
	const clicks = await clicksOfLinks( );

	assert.equal( clicks.blocked, 1 );
	assert.equal( hash, "" );
} );

test( "a handler that does not prevent: called, the link followed", async ( ) => {
	await tp.page.locator( "#link-followed" ).click( );

	const hash = await hashOfPage( );
	const clicks = await clicksOfLinks( );

	assert.equal( clicks.followed, 1 );
	assert.equal( hash, "#followed" );
} );

test( "content: the link is its content", async ( ) => {
	const html = await tp.page.evaluate( ( ) => document.getElementById( "link-content" ).innerHTML );
	assert.equal( html, "<b>custom</b> content" );
} );

test( "setText changes its text, its icon stays", async ( ) => {
	const shown = await tp.page.evaluate( ( ) => {
		window.links.withIcon.setText( "text 1" );

		return {
			text: document.querySelector( "#link-icon #text" ).textContent,
			hasIcon: !!document.querySelector( "#link-icon .x4icon:not(.empty) svg" ),
		};
	} );

	assert.deepEqual( shown, { text: "text 1", hasIcon: true } );
} );
