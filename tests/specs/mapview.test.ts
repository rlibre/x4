/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file mapview.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * MapView: its clicks, the zoom animation ended by an arrow, the last of fitBounds, setCenter
 * and setZoom made before it has a size, a fractional zoom in its props.
 * #map-click, on the stage: Paris, a marker in the middle, a circle "Zone" on its right; its
 * events are kept in window.mapInfo. The tiles are an svg in a data url that names its {z}, {x}
 * and {y}: nothing is asked to the network.
 * The tests on the clicks and the arrows follow each other on #map-click, in this order.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Popup } from "@x4";
import type { MapView } from "@x4/mapview";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		mapInfo: string;		// the last event of #map-click: "markerClick: <title>", "shapeClick: <title>", "click: <lat>"
		mapFits: {				// the maps of the test of fitBounds, in their popups
			center: MapView;	// fitBounds, then setCenter( London, 10 )
			zoom: MapView;		// fitBounds, then setZoom( 12 )
			fit: MapView;		// setCenter( London, 10 ), then fitBounds
		};
		mapZoom: MapView;		// the map of props.zoom 3.6, in its popup
		mapPopups: Popup[];		// the popups shown by a test, closed at its end
	}
}

// a tile: an empty svg whose attribute data-tile says its "{z}/{x}/{y}"
const TILES = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256' data-tile='{z}/{x}/{y}'></svg>";

/**
 * Puts #map-click on the stage, and waits for its marker.
 */
async function mountMap( page: Page ) {
	await page.evaluate( ( tiles ) => {
		const { VBox } = window.x4;
		const { MapView } = window.x4mapview;

		const paris = { lat: 48.8566, lng: 2.3522 };
		const zoneCenter = { lat: 48.8566, lng: 2.3700 };

		const map = new MapView( {
			id: "map-click", height: 240, center: paris, zoom: 13, tiles,
			markers: [ { ...paris, title: "Paris" } ],
			shapes: [ { type: "circle", center: zoneCenter, radius: 400, title: "Zone" } ],
			markerClick: ev => {
				window.mapInfo = `markerClick: ${ev.marker.title}`;
			},
			shapeClick: ev => {
				window.mapInfo = `shapeClick: ${ev.shape.title}`;
			},
			click: ev => {
				window.mapInfo = `click: ${ev.latlng.lat.toFixed( 3 )}`;
			},
		} );

		window.mapInfo = "";
		window.mapPopups = [ ];
		window.mount( new VBox( { width: 340, content: map } ) );
	}, TILES );

	await page.waitForSelector( "#map-click .marker" );
}

const tp = usePage( { setup: mountMap, viewport: { width: 1000, height: 1000 } } );

/**
 * The middle of an element of the page, in px of the page.
 */
async function middleOf( selector: string ) {
	const box = await tp.page.locator( selector ).boundingBox( );
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Clicks a point of the page and gives the last event of #map-click. The map captures the
 * pointer when it goes down: its pointerup is the map's.
 */
async function clickAt( point: { x: number, y: number } ) {
	await tp.page.mouse.click( point.x, point.y );
	return tp.page.evaluate( ( ) => window.mapInfo );
}

/**
 * Closes the popups shown by a test.
 */
async function closePopups( ) {
	await tp.page.evaluate( ( ) => {
		for( const popup of window.mapPopups ) {
			popup.close( );
		}

		window.mapPopups = [ ];
	} );
}

// ### Clicks #################################################################

test( "a click on the marker: markerClick, with its marker", async ( ) => {
	const pin = await middleOf( "#map-click .marker" );
	const said = await clickAt( pin );
	assert.equal( said, "markerClick: Paris" );
} );

test( "a click in the middle of the zone: shapeClick, with its zone", async ( ) => {
	const zone = await middleOf( "#map-click [data-shape]" );
	const said = await clickAt( zone );
	assert.equal( said, "shapeClick: Zone" );
} );

test( "a click on the map, away from the marker and the zone: click, with where", async ( ) => {
	// low on its left: away from the marker, the zone, the zoom buttons (top left) and the
	// credit (bottom right)
	const map = await tp.page.locator( "#map-click" ).boundingBox( );
	const empty = { x: map.x + map.width / 4, y: map.y + map.height * 3 / 4 };

	const said = await clickAt( empty );
	assert.ok( said.startsWith( "click: " ), said );
} );

test( "a drag that starts on the marker: the map moves, no click at all", async ( ) => {
	const pin = await middleOf( "#map-click .marker" );
	const before = await tp.page.evaluate( ( ) => window.mapInfo );

	await tp.page.mouse.move( pin.x, pin.y );
	await tp.page.mouse.down( );
	await tp.page.mouse.move( pin.x + 40, pin.y + 10, { steps: 5 } );
	await tp.page.mouse.up( );

	const after = await tp.page.evaluate( ( ) => window.mapInfo );
	assert.equal( after, before );
} );

// ### Keys ###################################################################

test( "an arrow during the zoom animation ends it, as a drag does: no layer left behind", async ( ) => {
	const layers = await tp.page.evaluate( ( ) => {
		const map = document.getElementById( "map-click" );
		map.focus( );

		// a key on the map, as the keyboard sends it
		const press = ( key: string ) => {
			const event = new KeyboardEvent( "keydown", { key, bubbles: true, cancelable: true } );
			map.dispatchEvent( event );
		};

		// "+" then an arrow at once, within the 300 ms of the animation: the tiles of the zoom
		// before are on the "back" layer, which would not follow the move
		press( "+" );
		const during = map.querySelectorAll( ".back" ).length;
		press( "ArrowLeft" );
		const after = map.querySelectorAll( ".back" ).length;

		return { during, after };
	} );

	assert.deepEqual( layers, { during: 1, after: 0 } );
} );

// ### Before a size ##########################################################

test( "before the map has a size, the last of fitBounds, setCenter and setZoom wins", async ( ) => {
	await tp.page.evaluate( ( tiles ) => {
		const { Popup } = window.x4;
		const { MapView } = window.x4mapview;

		const paris = { lat: 48.857, lng: 2.352 };
		const lyon = { lat: 45.764, lng: 4.836 };
		const london = { lat: 51.507, lng: -0.128 };

		// a map made out of the document, set up, then shown in a popup
		const make = ( id: string, setup: ( map: MapView ) => void, y: number ) => {
			const map = new MapView( { id, width: 400, height: 300, tiles } );
			setup( map );

			const popup = new Popup( { content: map } );
			popup.displayAt( 10, y );
			window.mapPopups.push( popup );
			return map;
		};

		const center = make( "map-fit-center", map => {
			map.fitBounds( [ paris, lyon ] );
			map.setCenter( london, 10 );
		}, 10 );

		const zoom = make( "map-fit-zoom", map => {
			map.fitBounds( [ paris, lyon ] );
			map.setZoom( 12 );
		}, 320 );

		const fit = make( "map-fit-fit", map => {
			map.setCenter( london, 10 );
			map.fitBounds( [ paris, lyon ] );
		}, 630 );

		window.mapFits = { center, zoom, fit };
	}, TILES );

	// each map is drawn once it has its size: its tiles
	for( const id of [ "map-fit-center", "map-fit-zoom", "map-fit-fit" ] ) {
		await tp.page.waitForSelector( `#${id} img.tile`, { state: "attached" } );
	}

	const got = await tp.page.evaluate( ( ) => {
		// the center to a tenth of a degree, and the zoom
		const read = ( map: MapView ) => {
			const c = map.getCenter( );
			return { lat: Math.round( c.lat * 10 ) / 10, lng: Math.round( c.lng * 10 ) / 10, zoom: map.getZoom( ) };
		};

		const maps = window.mapFits;
		return { center: read( maps.center ), zoom: read( maps.zoom ), fit: read( maps.fit ) };
	} );

	await closePopups( );

	// fitBounds then setCenter( London, 10 ): London at the zoom 10
	assert.deepEqual( got.center, { lat: 51.5, lng: -0.1, zoom: 10 } );
	// fitBounds then setZoom( 12 ): the zoom 12
	assert.equal( got.zoom.zoom, 12 );
	// setCenter then fitBounds: the fit, between Paris and Lyon, under the zoom 10
	assert.ok( got.fit.lat > 45.7 && got.fit.lat < 48.9, `lat ${got.fit.lat}` );
	assert.ok( got.fit.zoom < 10, `zoom ${got.fit.zoom}` );
} );

test( "a fractional zoom in the props is rounded, as setZoom and setCenter do: 3.6 is 4", async ( ) => {
	await tp.page.evaluate( ( tiles ) => {
		const { Popup } = window.x4;
		const { MapView } = window.x4mapview;

		const map = new MapView( { id: "map-zoom", width: 400, height: 300, zoom: 3.6, center: { lat: 45, lng: 5 }, tiles } );
		const popup = new Popup( { content: map } );
		popup.displayAt( 10, 10 );

		window.mapPopups.push( popup );
		window.mapZoom = map;
	}, TILES );

	await tp.page.waitForSelector( "#map-zoom img.tile", { state: "attached" } );

	const got = await tp.page.evaluate( ( ) => {
		const tiles = [ ...document.querySelectorAll( "#map-zoom img.tile" ) ];
		const sources = tiles.map( tile => tile.getAttribute( "src" ) );

		// the {z} of each tile, from its data-tile
		const levels = sources.map( src => src.match( /data-tile='(\d+)\// )[1] );

		return { zoom: window.mapZoom.getZoom( ), tiles: tiles.length, levels: [ ...new Set( levels ) ] };
	} );

	await closePopups( );

	assert.equal( got.zoom, 4 );
	assert.ok( got.tiles > 0, "no tile" );
	assert.deepEqual( got.levels, [ "4" ] );
} );
