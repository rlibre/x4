/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dockingview.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * DockingView.showPanel: an id that is not a panel changes nothing; hiding a panel and showing it
 * again fire one layoutChange each.
 * The view #dock-bands: a band of tools on the left (tools-left, 180px), one on the right
 * (tools-right, 260px), the contents in the middle (middle). The tests follow each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { DockingView } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		dock: {
			view: DockingView;		// #dock-bands
			changes: number;		// its layoutChange
		};
	}
}

/**
 * Puts the view on the stage, its layoutChange counted.
 */
async function mountDock( page: Page ) {
	await page.evaluate( ( ) => {
		const { DockingView, Label } = window.x4;

		const view = new DockingView( {
			id: "dock-bands",
			style: { height: "200px" },
			layoutChange: ( ) => {
				window.dock.changes++;
			},
			panels: [
				{ id: "tools-left", title: "Left", content: new Label( { text: "180px" } ) },
				{ id: "tools-right", title: "Right", content: new Label( { text: "260px" } ) },
				{ id: "middle", title: "Middle", kind: "content", content: new Label( { text: "the contents" } ) },
			],
			layout: {
				left: { size: 180, root: { type: "stack", size: 0, panels: [ "tools-left" ], active: "tools-left" } },
				right: { size: 260, root: { type: "stack", size: 0, panels: [ "tools-right" ], active: "tools-right" } },
				content: { type: "stack", size: 0, panels: [ "middle" ], active: "middle" },
				floats: [ ],
				hidden: [ ],
			},
		} );

		window.mount( view );
		window.dock = { view, changes: 0 };
	} );
}

const tp = usePage( { setup: mountDock, viewport: { width: 1400, height: 1000 } } );

/**
 * Calls showPanel on the view, tells how many layoutChange it fired.
 */
async function changesOfShowPanel( id: string, show: boolean ) {
	return tp.page.evaluate( ( args ) => {
		const before = window.dock.changes;
		window.dock.view.showPanel( args.id, args.show );
		return window.dock.changes - before;
	}, { id, show } );
}

test( "showPanel( unknown ): no layoutChange", async ( ) => {
	assert.equal( await changesOfShowPanel( "unknown", true ), 0 );
} );

test( "showPanel( tools-left, false ): one layoutChange", async ( ) => {
	assert.equal( await changesOfShowPanel( "tools-left", false ), 1 );
} );

test( "showPanel( tools-left ): one layoutChange", async ( ) => {
	assert.equal( await changesOfShowPanel( "tools-left", true ), 1 );
} );
