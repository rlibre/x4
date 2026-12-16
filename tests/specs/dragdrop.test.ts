/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dragdrop.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * dragManager: when a drop target is told. Events of drag sent to the target #drop-zone, from the
 * first drag of the page: enter at once, before the first drag; leave about 300 ms after the
 * dragleave (dragleave and dragover come in turn over the children of a target); then its timer
 * is stopped. The zone shows the commands it got, a run of "drag" shown once.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		drops: {
			started: number[];			// the intervals of 300 ms started (the checks of the target)
			stopped: number[];			// the intervals stopped
			leftAt: number;				// performance.now( ) of the dragleave
			restore( ): void;			// puts back setInterval and clearInterval of the browser
		};
	}
}

/**
 * Puts the zone on the stage, a drop target that writes the commands it gets; watches the
 * intervals the page starts and stops, on the browser, not in dragManager.
 */
async function mountZone( page: Page ) {
	await page.evaluate( ( ) => {
		const { Label, dragManager } = window.x4;
		const zone = new Label( { id: "drop-zone", text: "drop here", style: { border: "1px dashed #999", padding: "12px" } } );
		const commands: string[] = [];

		dragManager.registerDropTarget( zone, ( command ) => {
			const last = commands[commands.length - 1];
			const isRepeat = command === "drag" && last === "drag";
			if( !isRepeat ) {
				commands.push( command );
			}

			zone.setText( "drop here: " + commands.join( " → " ) );
		} );

		window.mount( zone );

		// the intervals of 300 ms started, and those stopped
		const browserSetInterval = window.setInterval;
		const browserClearInterval = window.clearInterval;

		const watchedSetInterval = ( handler: TimerHandler, ms?: number, ...args: any[] ) => {
			const id = browserSetInterval( handler, ms, ...args );
			if( ms === 300 ) {
				window.drops.started.push( id );
			}

			return id;
		};

		const watchedClearInterval = ( id: number ) => {
			window.drops.stopped.push( id );
			browserClearInterval( id );
		};

		const restore = ( ) => {
			window.setInterval = browserSetInterval;
			window.clearInterval = browserClearInterval;
		};

		// their types differ from those of the window by the overloads of Node, which the page
		// does not have
		window.setInterval = watchedSetInterval as typeof window.setInterval;
		window.clearInterval = watchedClearInterval as typeof window.clearInterval;

		window.drops = { started: [ ], stopped: [ ], leftAt: 0, restore };
	} );
}

const tp = usePage( { setup: mountZone } );

/**
 * Sends a drag event to the zone, as the browser does.
 */
async function fireDrag( type: string ) {
	await tp.page.evaluate( ( type ) => {
		const zone = document.getElementById( "drop-zone" );
		zone.dispatchEvent( new DragEvent( type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer( ) } ) );
	}, type );
}

/**
 * The text of the zone: the commands it got.
 */
async function zoneText( ) {
	return tp.page.locator( "#drop-zone" ).textContent( );
}

test( "the first drag: enter at once, before drag", async ( ) => {
	await fireDrag( "dragenter" );
	await fireDrag( "dragover" );

	assert.equal( await zoneText( ), "drop here: enter → drag" );
} );

test( "leave after the dragleave, within 300 ms and a tick", async ( ) => {
	// still over the zone a little
	await tp.page.waitForTimeout( 100 );

	await tp.page.evaluate( ( ) => {
		window.drops.leftAt = performance.now( );
	} );
	await fireDrag( "dragleave" );

	await tp.page.waitForFunction( ( ) => document.getElementById( "drop-zone" ).textContent.endsWith( "leave" ), null, { timeout: 1000 } );
	const leaveAfter = await tp.page.evaluate( ( ) => Math.round( performance.now( ) - window.drops.leftAt ) );

	assert.equal( await zoneText( ), "drop here: enter → drag → leave" );
	assert.ok( leaveAfter <= 400, `leave after ${leaveAfter} ms` );
} );

// last: it puts back the timers of the browser
test( "then the interval is stopped, the zone told nothing more", async ( ) => {
	const told = await zoneText( );

	// a second after leave
	await tp.page.waitForTimeout( 1000 );

	const intervals = await tp.page.evaluate( ( ) => {
		const { started, stopped } = window.drops;
		const running = started.filter( id => !stopped.includes( id ) ).length;

		window.drops.restore( );
		return { started: started.length, running };
	} );

	assert.ok( intervals.started > 0, "no interval of 300 ms started" );
	assert.equal( intervals.running, 0 );
	assert.equal( await zoneText( ), told );
} );
