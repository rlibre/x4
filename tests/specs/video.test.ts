/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file video.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Video: its class and its stylesheet, and play( ) that tells whether it started. #video has a
 * source that cannot be played; the button "play" calls its play( ) (a click: the gesture of a
 * user) and keeps what it gave in window.videoPlayed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		videoPlayed: string;		// what play( ) of #video gave, "-" before the button is clicked
	}
}

/**
 * Puts #video and its button "play" on the stage.
 */
async function mountVideo( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, VBox, Video } = window.x4;

		// a source that cannot be played: without any source, play( ) waits for one
		const video = new Video( { id: "video", stream: null, style: { width: "160px", height: "90px" } } );
		video.player.src = "data:video/mp4;base64,AAAA";

		const play = new Button( {
			label: "play",
			click: async ( ) => {
				const started = await video.play( );
				window.videoPlayed = String( started );
			},
		} );

		window.videoPlayed = "-";
		window.mount( new VBox( { content: [ video, play ] } ) );
	} );
}

const tp = usePage( { setup: mountVideo } );

test( "its class is x4video: the stylesheet gives it a black background", async ( ) => {
	const looks = await tp.page.evaluate( ( ) => {
		const video = document.getElementById( "video" );
		return { classes: [ ...video.classList ], background: getComputedStyle( video ).backgroundColor };
	} );

	assert.ok( looks.classes.includes( "x4video" ), looks.classes.join( " " ) );
	assert.equal( looks.background, "rgb(0, 0, 0)" );
} );

test( "play( ) of a source that cannot be played gives false, without an error", async ( ) => {
	await tp.page.getByRole( "button", { name: "play", exact: true } ).click( );
	await tp.page.waitForFunction( ( ) => window.videoPlayed !== "-" );

	const played = await tp.page.evaluate( ( ) => window.videoPlayed );
	assert.equal( played, "false" );
} );
