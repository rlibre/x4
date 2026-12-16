/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file panel.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Panel: a <div>, its title (a <legend>) above its frame; setTitle changes its title, its icon
 * stays.
 * The panel #panel: "A panel", an icon, a label for content.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Panel } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		panel: Panel;		// the panel #panel
	}
}

/**
 * Puts the panel on the stage.
 */
async function mountPanel( page: Page ) {
	await page.evaluate( ( ) => {
		const { Label, Panel } = window.x4;
		const dot = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>`;

		const panel = new Panel( { id: "panel", title: "A panel", icon: dot, content: new Label( { text: "its content" } ) } );
		window.mount( panel );
		window.panel = panel;
	} );
}

const tp = usePage( { setup: mountPanel } );

test( "a panel is a <div>, its title above its frame", async ( ) => {
	const look = await tp.page.evaluate( ( ) => {
		const panel = document.getElementById( "panel" );
		const title = panel.querySelector( "legend" );
		return {
			tag: panel.tagName,
			titleAbove: title.getBoundingClientRect( ).top < panel.getBoundingClientRect( ).top,
		};
	} );

	assert.deepEqual( look, { tag: "DIV", titleAbove: true } );
} );

test( "setTitle changes its title, its icon stays", async ( ) => {
	const title = await tp.page.evaluate( ( ) => {
		window.panel.setTitle( "title 1" );

		const legend = document.querySelector( "#panel legend" );
		return { text: legend.textContent.trim( ), icon: !!legend.querySelector( "svg" ) };
	} );

	assert.deepEqual( title, { text: "title 1", icon: true } );
} );
