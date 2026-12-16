/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file clipboard.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The clipboard: the image read when it is offered in several formats (Inkscape: a SVG, then a
 * PNG) is the PNG, by getClipboard and by getEventClipboard; else the first image.
 * The read of the clipboard of the system is replaced in the page by one that gives the formats
 * of a test: the system clipboard would ask for a permission.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * The type of the image getClipboard reads when the system offers one item in these formats,
 * in this order; "none" without an image.
 */
async function imageReadFrom( types: string[] ): Promise<string> {
	return tp.page.evaluate( async ( offered ) => {
		// an item of the system: its formats, a blob for each
		const item = {
			types: offered,
			getType: async ( type: string ) => new Blob( [ "x" ], { type } ),
		};

		// a plain object in place of a ClipboardItem: getClipboard reads only these two members
		navigator.clipboard.read = async ( ) => [ item as ClipboardItem ];

		const data = await window.x4.getClipboard( );
		if( !data.image ) {
			return "none";
		}

		return data.image.type;
	}, types );
}

test( "getClipboard: a SVG then a PNG, the PNG", async ( ) => {
	const type = await imageReadFrom( [ "image/svg+xml", "image/png" ] );
	assert.equal( type, "image/png" );
} );

test( "getClipboard: a SVG alone, the SVG", async ( ) => {
	const type = await imageReadFrom( [ "image/svg+xml" ] );
	assert.equal( type, "image/svg+xml" );
} );

test( "getEventClipboard: a paste of a SVG file then a PNG file, the PNG", async ( ) => {
	const type = await tp.page.evaluate( ( ) => {
		const transfer = new DataTransfer( );
		transfer.items.add( new File( [ "<svg/>" ], "image.svg", { type: "image/svg+xml" } ) );
		transfer.items.add( new File( [ "x" ], "image.png", { type: "image/png" } ) );

		const paste = new ClipboardEvent( "paste", { clipboardData: transfer, bubbles: true, cancelable: true } );
		const data = window.x4.getEventClipboard( paste );
		if( !data.image ) {
			return "none";
		}

		return data.image.type;
	} );

	assert.equal( type, "image/png" );
} );
