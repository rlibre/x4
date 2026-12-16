/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file pdf.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * X4PDFBuilder: the text and the colour of a page, the size of a JPEG. The documents are built
 * in the page by build( ) (streams not compressed) and read here as latin1 strings.
 * - "(note) été 50 €" in #808080: a text that starts with "(" written as a text, in hex, in
 *   WinAnsiEncoding (é: e9, €: 80); the grey in components from 0 to 1;
 * - a JPEG 800 x 600 with an EXIF thumbnail 160 x 120: the PDF gives its own size.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * The document of a page with "(note) été 50 €" in grey, as a latin1 string.
 */
async function textDocument( ): Promise<string> {
	return tp.page.evaluate( ( ) => {
		const { X4PDFBuilder } = window.x4;
		const pdf = new X4PDFBuilder( );

		pdf.page( ctx => {
			ctx.text( "(note) été 50 €", 72, 700, 12, { color: "#808080" } );
		} );

		return new TextDecoder( "latin1" ).decode( pdf.build( ) );
	} );
}

test( "a grey #808080: 0.502 0.502 0.502 rg", async ( ) => {
	const doc = await textDocument( );
	const color = doc.match( /^.* rg$/m );

	assert.ok( color, "no rg in the document" );
	assert.equal( color[0], "0.502 0.502 0.502 rg" );
} );

test( "a text that starts with \"(\": in hex, one byte by character in WinAnsiEncoding", async ( ) => {
	const doc = await textDocument( );
	const text = doc.match( /^.* Tj$/m );

	// "(note) " in ASCII, then é t é, a space, 50, a space, €
	const ascii = [ ..."(note) " ].map( c => c.charCodeAt( 0 ).toString( 16 ) ).join( "" );
	const hex = ascii + "e9" + "74" + "e9" + "20" + "3530" + "20" + "80";

	assert.ok( text, "no Tj in the document" );
	assert.equal( text[0], `<${hex}> Tj` );
} );

test( "the document ends with %%EOF", async ( ) => {
	const doc = await textDocument( );
	assert.ok( doc.endsWith( "%%EOF\n" ), JSON.stringify( doc.slice( -20 ) ) );
} );

test( "a JPEG with an EXIF thumbnail: the size of the image, not of the thumbnail", async ( ) => {
	const size = await tp.page.evaluate( ( ) => {
		const { X4PDFBuilder } = window.x4;

		// a segment of a JPEG: its marker, its length (2 bytes, itself included), its body
		const segment = ( marker: number, body: number[] ) => {
			const length = body.length + 2;
			return [ 0xFF, marker, length >> 8, length & 255, ...body ];
		};

		// a start of frame: 8 bits, its height and its width, 3 components
		const frame = ( width: number, height: number ) => {
			return segment( 0xC0, [ 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1 ] );
		};

		// an APP1 "Exif" holding a thumbnail of 160 x 120, before the frame of 800 x 600
		const exif = segment( 0xE1, [ 0x45, 0x78, 0x69, 0x66, 0, 0, 0xFF, 0xD8, ...frame( 160, 120 ) ] );
		const bytes = new Uint8Array( [ 0xFF, 0xD8, ...exif, ...frame( 800, 600 ), 0xFF, 0xD9 ] );

		const pdf = new X4PDFBuilder( );
		pdf.page( ctx => {
			ctx.image( bytes, 10, 10, 100, 100 );
		} );

		const doc = new TextDecoder( "latin1" ).decode( pdf.build( ) );
		const width = doc.match( /\/Width (\d+)/ );
		const height = doc.match( /\/Height (\d+)/ );

		return { width: width ? width[1] : null, height: height ? height[1] : null };
	} );

	assert.deepEqual( size, { width: "800", height: "600" } );
} );
