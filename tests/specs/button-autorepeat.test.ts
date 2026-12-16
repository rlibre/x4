/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file button-autorepeat.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Button autorepeat: the clicks of a press, of the pointer (its main button) or of Enter and Space,
 * and of a press that ends otherwise (cancelled, the focus lost, the button disabled or removed).
 * #repeat-button, held, clicks 500 ms after the press, then repeats every 100 ms; its clicks are
 * kept, "c" for a plain click, "rN" for the repeat N. The times are on the clock of Playwright.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		repeatClicks: string[];		// the clicks of #repeat-button, "c" or "rN"
	}
}

/**
 * Puts #repeat-button on the stage, the timers of the page on the clock of Playwright.
 */
async function mountButton( page: Page ) {
	// the time of a press is what is tested: a clock the test moves, exact whatever the load of
	// the machine, before the button makes its timers
	await page.clock.install( );

	await page.evaluate( ( ) => {
		const { Button } = window.x4;
		const clicks: string[] = [];

		const button = new Button( {
			id: "repeat-button", label: "Hold me", autorepeat: 100,
			click: ( ev ) => {
				const entry = ev.repeat ? "r" + ev.repeat : "c";
				clicks.push( entry );
			},
		} );

		window.mount( button );
		window.repeatClicks = clicks;
	} );
}

const tp = usePage( { setup: mountButton } );

/**
 * Runs a press: start, held ms on the clock of the page, end, then 300 ms for a click that would
 * come late. The clicks it gave.
 */
async function clicksOf( start: ( ) => Promise<void>, ms: number, end: ( ) => Promise<void> ) {
	await tp.page.evaluate( ( ) => {
		window.repeatClicks.length = 0;
	} );

	await start( );
	await tp.page.clock.runFor( ms );
	await end( );
	await tp.page.clock.runFor( 300 );

	return tp.page.evaluate( ( ) => window.repeatClicks.slice( ) );
}

/**
 * Puts the mouse on the middle of the button.
 */
async function mouseOnButton( ) {
	const box = await tp.page.locator( "#repeat-button" ).boundingBox( );
	await tp.page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
}

/**
 * A press of the main button of the mouse, held ms.
 */
async function press( ms: number ) {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( );
	};

	const up = async ( ) => {
		await tp.page.mouse.up( );
	};

	return clicksOf( down, ms, up );
}

/**
 * A press of a key on the button, which has the focus, held ms.
 */
async function pressKey( key: string, ms: number ) {
	const down = async ( ) => {
		await tp.page.focus( "#repeat-button" );
		await tp.page.keyboard.down( key );
	};

	const up = async ( ) => {
		await tp.page.keyboard.up( key );
	};

	return clicksOf( down, ms, up );
}

test( "a short press (released before 500 ms): one click", async ( ) => {
	assert.deepEqual( await press( 100 ), [ "c" ] );
} );

test( "held 1 s: one plain click, then the repeats; no click at the release", async ( ) => {
	const clicks = await press( 1000 );
	assert.deepEqual( clicks, [ "c", "r1", "r2", "r3", "r4", "r5" ] );
} );

test( "held 550 ms (released before the first repeat): one click", async ( ) => {
	assert.deepEqual( await press( 550 ), [ "c" ] );
} );

test( "released out of the button, which has the pointer captured: one click", async ( ) => {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( );
	};

	const upOutside = async ( ) => {
		await tp.page.mouse.move( 5, 5 );
		await tp.page.mouse.up( );
	};

	assert.deepEqual( await clicksOf( down, 100, upOutside ), [ "c" ] );
} );

test( "a press cancelled by the browser: the clicks stop, none after", async ( ) => {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( );
	};

	// cancelled at 700 ms (as a gesture of the browser would), released 500 ms later
	const cancelThenUp = async ( ) => {
		await tp.page.evaluate( ( ) => {
			const button = document.getElementById( "repeat-button" );
			button.dispatchEvent( new PointerEvent( "pointercancel", { bubbles: true, pointerId: 1 } ) );
		} );

		await tp.page.clock.runFor( 500 );
		await tp.page.mouse.up( );
	};

	assert.deepEqual( await clicksOf( down, 700, cancelThenUp ), [ "c", "r1", "r2" ] );
} );

test( "the secondary button of the mouse: no click", async ( ) => {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( { button: "right" } );
	};

	const up = async ( ) => {
		await tp.page.mouse.up( { button: "right" } );
	};

	assert.deepEqual( await clicksOf( down, 100, up ), [ ] );

	// the menu of the browser, if any
	await tp.page.keyboard.press( "Escape" );
} );

test( "disabled while held: the clicks stop", async ( ) => {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( );
	};

	// disabled at 700 ms, released 500 ms later
	const disableThenUp = async ( ) => {
		await tp.page.evaluate( ( ) => {
			const button = window.x4.componentFromDOM( document.getElementById( "repeat-button" ) );
			button.disable( );
		} );

		await tp.page.clock.runFor( 500 );
		await tp.page.mouse.up( );
	};

	const clicks = await clicksOf( down, 700, disableThenUp );

	await tp.page.evaluate( ( ) => {
		const button = window.x4.componentFromDOM( document.getElementById( "repeat-button" ) );
		button.enable( );
	} );

	assert.deepEqual( clicks, [ "c", "r1", "r2" ] );
} );

test( "click( ): one click", async ( ) => {
	const call = async ( ) => {
		await tp.page.evaluate( ( ) => {
			const button = window.x4.componentFromDOM( document.getElementById( "repeat-button" ) );
			button.click( );
		} );
	};

	const nothing = async ( ) => { };

	assert.deepEqual( await clicksOf( call, 0, nothing ), [ "c" ] );
} );

test( "Enter or Space, a short press: one click", async ( ) => {
	assert.deepEqual( await pressKey( "Enter", 100 ), [ "c" ] );
	assert.deepEqual( await pressKey( " ", 100 ), [ "c" ] );
} );

test( "Enter or Space held 1 s: the clicks of the pointer; the repeats of the key are not presses", async ( ) => {
	const down = async ( key: string ) => {
		await tp.page.focus( "#repeat-button" );
		await tp.page.keyboard.down( key );
		await tp.page.clock.runFor( 250 );

		// the key held: the system repeats its keydown
		await tp.page.keyboard.down( key );
	};

	const pointer = await press( 1000 );
	const enter = await clicksOf( ( ) => down( "Enter" ), 750, ( ) => tp.page.keyboard.up( "Enter" ) );
	const space = await clicksOf( ( ) => down( " " ), 750, ( ) => tp.page.keyboard.up( " " ) );

	assert.deepEqual( enter, pointer );
	assert.deepEqual( space, pointer );
} );

test( "the focus lost during a press of a key: no click", async ( ) => {
	const down = async ( ) => {
		await tp.page.focus( "#repeat-button" );
		await tp.page.keyboard.down( "Enter" );
	};

	const blurThenUp = async ( ) => {
		await tp.page.evaluate( ( ) => {
			document.getElementById( "repeat-button" ).blur( );
		} );

		await tp.page.keyboard.up( "Enter" );
	};

	assert.deepEqual( await clicksOf( down, 100, blurThenUp ), [ ] );
} );

// last: the button leaves the page
test( "removed from the page while held: the clicks stop", async ( ) => {
	const down = async ( ) => {
		await mouseOnButton( );
		await tp.page.mouse.down( );
	};

	// removed at 700 ms, released 500 ms later
	const removeThenUp = async ( ) => {
		await tp.page.evaluate( ( ) => {
			window.mount( [ ] );
		} );

		await tp.page.clock.runFor( 500 );
		await tp.page.mouse.up( );
	};

	assert.deepEqual( await clicksOf( down, 700, removeThenUp ), [ "c", "r1", "r2" ] );
} );
