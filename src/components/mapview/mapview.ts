/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file mapview.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvent, ComponentEvents, ComponentProps } from '../../core/component';
import { SvgBuilder, SvgComponent } from '../../core/core_svg';
import { clamp, UnsafeHtml, unsafeHtml } from '../../core/core_tools';

import { VBox } from '../boxes/boxes';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';
import { SimpleText } from '../label/label';

import './mapview.module.scss';

export interface LatLng {
	lat: number;			// in degrees, north positive
	lng: number;			// in degrees, east positive
}

export interface MapMarker extends LatLng {
	title?: string;			// its tooltip (shown as html: escape a text from a user)
	icon?: string;			// a pin by default
	data?: any;				// free, not read by the map
}

/**
 * A zone on the map: its color is the one of the palette of Chart (--chart-color-1..8), in turn,
 * or its own.
 */
interface MapShapeBase {
	title?: string;			// its tooltip (shown as html: escape a text from a user)
	color?: string;			// a css color, instead of the one of the palette
	width?: number;			// its line, in pixels: 4 for a line, 2 for the border of a polygon or a circle by default
	data?: any;				// free, not read by the map
}

export interface MapPolygon extends MapShapeBase {
	type: "polygon";
	points: LatLng[];		// closed: the last one goes back to the first
}

export interface MapCircle extends MapShapeBase {
	type: "circle";
	center: LatLng;
	radius: number;			// in meters
}

export interface MapLine extends MapShapeBase {
	type: "line";
	points: LatLng[];
}

export type MapShape = MapPolygon | MapCircle | MapLine;

export interface EvMapMove extends ComponentEvent {
	readonly center: LatLng;
	readonly zoom: number;
}

export interface EvMapClick extends ComponentEvent {
	readonly latlng: LatLng;
}

export interface EvMarkerClick extends ComponentEvent {
	readonly marker: MapMarker;
}

export interface EvShapeClick extends ComponentEvent {
	readonly shape: MapShape;
}

export interface MapViewEvents extends ComponentEvents {
	move: EvMapMove;
	click: EvMapClick;
	markerClick: EvMarkerClick;
	shapeClick: EvShapeClick;
}

export interface MapViewProps extends Omit<ComponentProps,"content"> {
	center?: LatLng;		// 0,0 by default
	zoom?: number;			// 2 by default; rounded: the tiles exist at whole zooms
	minZoom?: number;		// 1 by default
	maxZoom?: number;		// 19 by default
	/** the url of a tile: {z} {x} {y}; openstreetmap by default */
	tiles?: string;
	/** the credit of the tiles, always shown; the one of openstreetmap by default */
	attribution?: string | UnsafeHtml;
	markers?: MapMarker[];
	/** zones, under the markers */
	shapes?: MapShape[];
	/** the user moved or zoomed the map (not setCenter, setZoom, fitBounds) */
	move?: EventCallback<EvMapMove>;
	/** a click on the map, not on a marker nor a zone: where */
	click?: EventCallback<EvMapClick>;
	/** a click on a marker */
	markerClick?: EventCallback<EvMarkerClick>;
	/** a click on a zone, not under a marker */
	shapeClick?: EventCallback<EvShapeClick>;
}

const TILE = 256;					// pixels: the side of a tile
const NUM_COLORS = 8;				// the colors of the palette of Chart
const EQUATOR = 40075016.686;		// meters: the world at the equator, TILE pixels at the zoom 0
const MAX_LAT = 85.0511287798;		// web mercator: the world is a square
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_CREDIT = unsafeHtml( `© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors` );

const icon_pin = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 16"><path fill="currentColor" opacity=".4" d="M6 15.17L1.6 9.3A5.5 5.5 0 1 1 10.4 9.3Z"/><path fill="currentColor" d="M6 16L1.2 9.6A6 6 0 1 1 10.8 9.6ZM6 14.33L10 9A5 5 0 1 0 2 9ZM3.5 6A2.5 2.5 0 1 1 8.5 6A2.5 2.5 0 1 1 3.5 6ZM4.5 6A1.5 1.5 0 1 0 7.5 6A1.5 1.5 0 1 0 4.5 6Z"/><path fill="#fff" d="M4.5 6A1.5 1.5 0 1 1 7.5 6A1.5 1.5 0 1 1 4.5 6Z"/></svg>`;

/**
 * Web mercator: the pixel of a place in the world at the zoom z (0..TILE * 2^z on each axis);
 * the latitude is kept in ±MAX_LAT.
 */
function project( ll: LatLng, z: number ) {
	const ws = TILE * 2**z;
	const s = Math.sin( clamp( ll.lat, -MAX_LAT, MAX_LAT ) * Math.PI / 180 );

	return {
		x: ( ll.lng + 180 ) / 360 * ws,
		y: ( 0.5 - Math.log( (1+s) / (1-s) ) / ( 4*Math.PI ) ) * ws,
	};
}

/**
 * Web mercator: the place at a pixel of the world at the zoom z; x is not wrapped, the longitude
 * goes beyond ±180 outside the world.
 */
function unproject( x: number, y: number, z: number ): LatLng {
	const ws = TILE * 2**z;
	const n = Math.PI - 2*Math.PI * y / ws;

	return {
		lat: 180 / Math.PI * Math.atan( Math.sinh( n ) ),
		lng: x / ws * 360 - 180,
	};
}

/**
 * Not in `x4js`: import it from `"x4js/mapview"`.
 *
 * a map of tiles (openstreetmap by default): the pointer moves it, the wheel, a double click
 * and the buttons zoom it, markers are put on places.
 *
 * The tiles of openstreetmap are for a light use: an application with many users takes
 * its tiles from a provider (props tiles and attribution).
 *
 * @cssvar
 * ```
 * --mapview-background
 * --mapview-marker
 * --mapview-tile-filter
 * --mapview-credit-background
 * --mapview-shape-opacity
 * --mapview-shape-opacity-hover
 * ```
 */
export class MapView extends Component<MapViewProps,MapViewEvents> {
	static classPrefix = "x4";

	#zoom: number;					// the zoom shown, in minZoom..maxZoom
	#cx: number;					// the center, in pixels of the world at #zoom
	#cy: number;					// idem, vertical
	#markers: MapMarker[];			// the markers shown: the array given, not a copy
	#fit: LatLng[] = null;			// the points of a fitBounds made before the map has a size; null: none

	// two layers of tiles: the front one is drawn; the back one, the tiles of the zoom before,
	// grows or shrinks under it while the new tiles come
	#layers: Component[];			// the two layers of tiles
	#tiles: Component;				// the front layer
	#zones: SvgComponent;			// the svg of the zones, over the tiles
	#pins: Component;				// the icons of the markers, over the zones
	#shapes: MapShape[];			// the zones shown: the array given, not a copy
	#shown = new Map<string, Component>( );		// the tiles of the front layer, by "z/x/y"

	#pointers = new Map<number, { x: number, y: number }>( );		// the pointers down on the map, by id: their place in the window
	#drag: { x: number, y: number, moved: number, pressed: Element } = null;	// one pointer: its last place in the window, the pixels moved (|dx|+|dy|), the element under it when it went down; null: none
	#pinch: { d0: number, m0: { x: number, y: number }, r: number, dx: number, dy: number } = null;	// two fingers: their distance and middle (view) at start, the scale and shift of the layer; null: none
	#wheel = 0;						// the deltaY of the wheel summed until a zoom

	/**
	 * Builds the layers, the zoom buttons and the credit, at the center and the zoom of props;
	 * drawn once it has a size.
	 */
	constructor( props: MapViewProps ) {
		super( props );

		this.mapPropEvents( props, "move", "click", "markerClick", "shapeClick" );

		// the zoom rounded (the tiles exist at whole zooms) and in its bounds, as setCenter and
		// setZoom do; the center in pixels of the world at that zoom
		this.#zoom = clamp( Math.round( props.zoom ?? 2 ), this.#minZoom( ), this.#maxZoom( ) );
		const c = project( props.center ?? { lat: 0, lng: 0 }, this.#zoom );
		this.#cx = c.x;
		this.#cy = c.y;
		this.#markers = props.markers ?? [];
		this.#shapes = props.shapes ?? [];

		// the two layers of tiles, the zones, the markers, then the buttons and the credit over them
		this.setContent( [
			this.#tiles = new Component( { cls: "tiles front" } ),
			new Component( { cls: "tiles" } ),
			this.#zones = new SvgComponent( { cls: "shapes" } ),
			this.#pins = new Component( { cls: "markers" } ),
			new VBox( { cls: "zoom", content: [
				new Button( { label: "+", tabindex: false, click: ( ) => this.#zoomBy( 1 ) } ),
				new Button( { label: "−", tabindex: false, click: ( ) => this.#zoomBy( -1 ) } ),
			] } ),
			new SimpleText( { cls: "credit", text: props.attribution ?? OSM_CREDIT } ),
		] );

		this.#layers = this.queryAll( ".tiles" );

		// focusable, for the keys
		this.setAttribute( "tabindex", 0 );
		this.#buildMarkers( );

		// drawn when it has a size: at its creation, then at each resize
		this.setDOMEvents( {
			created: ( ) => this.#render( ),
			resized: ( ) => this.#render( ),
			pointerdown: ( ev ) => this.#on_pointerdown( ev ),
			pointermove: ( ev ) => this.#on_pointermove( ev ),
			pointerup: ( ev ) => this.#on_pointerup( ev ),
			pointercancel: ( ev ) => this.#on_pointerup( ev ),
			wheel: ( ev ) => this.#on_wheel( ev ),
			dblclick: ( ev ) => this.#on_dblclick( ev ),
			keydown: ( ev ) => this.#on_key( ev ),
		} );
	}

	/**
	 * The lowest zoom allowed: props minZoom, 1 by default.
	 */
	#minZoom( ) {
		return this.props.minZoom ?? 1;
	}

	/**
	 * The highest zoom allowed: props maxZoom, 19 by default.
	 */
	#maxZoom( ) {
		return this.props.maxZoom ?? 19;
	}

	// ### drawing #################################################################

	/**
	 * Draws the view at the center and the zoom: the tiles that come in are loaded, the ones that
	 * leave are removed, the zones and the markers placed. Nothing while the map has no size.
	 */
	#render( ) {
		// no size: nothing to draw
		const rc = this.getBoundingRect( );
		if( !rc.width || !rc.height ) {
			return;
		}

		// a fitBounds made before the map had a size: done now, it draws
		if( this.#fit ) {
			const points = this.#fit;
			this.#fit = null;
			this.fitBounds( points );
			return;
		}

		const z = this.#zoom;
		const n = 2**z;
		const ws = TILE * n;

		// east and west, the world goes round; north and south, it stops
		this.#cx = ( ( this.#cx % ws ) + ws ) % ws;
		this.#cy = clamp( this.#cy, 0, ws );

		// the top left corner of the view, in pixels of the world
		const left = this.#cx - rc.width/2;
		const top = this.#cy - rc.height/2;

		const keep = new Set<string>( );
		const url = this.props.tiles ?? OSM_TILES;

		// the tiles under the view: the ones shown are moved, the others loaded; nothing above
		// the north nor under the south
		for( let ty=Math.floor( top/TILE ); ty<=Math.floor( (top+rc.height)/TILE ); ty++ ) {
			if( ty<0 || ty>=n ) {
				continue;
			}

			for( let tx=Math.floor( left/TILE ); tx<=Math.floor( (left+rc.width)/TILE ); tx++ ) {
				// tx out of the world: the same tile again, at its place
				const key = `${z}/${tx}/${ty}`;
				keep.add( key );

				// a new tile is shown once loaded (css .loaded)
				let tile = this.#shown.get( key );
				if( !tile ) {
					const wx = ( ( tx % n ) + n ) % n;
					tile = new Component( { tag: "img", cls: "tile", attrs: {
						src: url.replace( "{z}", z+"" ).replace( "{x}", wx+"" ).replace( "{y}", ty+"" ),
						alt: "",
						draggable: "false",
					} } );

					tile.addDOMEvent( "load", ( ) => tile.addClass( "loaded" ) );
					this.#tiles.appendContent( tile );
					this.#shown.set( key, tile );
				}

				tile.setStyle( { left: Math.round( tx*TILE - left ), top: Math.round( ty*TILE - top ) } );
			}
		}

		// the tiles not seen anymore (an other zoom too)
		for( const [key,tile] of this.#shown ) {
			if( !keep.has( key ) ) {
				this.#tiles.removeChild( tile );
				this.#shown.delete( key );
			}
		}

		// the zones, then the markers over them
		this.#drawShapes( left, top, ws );

		// the markers: the copy of the world nearest to the center
		for( const pin of this.#pins.enumChildComponents( false ) ) {
			const m = pin.getInternalData<MapMarker>( "marker" );
			const p = project( m, z );
			const x = p.x + Math.round( ( this.#cx - p.x ) / ws ) * ws;

			pin.setStyle( { left: Math.round( x - left ), top: Math.round( p.y - top ) } );
		}
	}

	/**
	 * Draws all the zones again, in pixels of the view. left, top: the corner of the view, ws: the
	 * size of the world, both in pixels of the world at the zoom.
	 */
	#drawShapes( left: number, top: number, ws: number ) {
		const z = this.#zoom;
		const bld = new SvgBuilder( );

		// the copy of the world nearest to the center, from the first point
		const view = ( first: LatLng ) => {
			const p = project( first, z );
			const dx = Math.round( ( this.#cx - p.x ) / ws ) * ws - left;
			return ( ll: LatLng ) => {
				const q = project( ll, z );
				return { x: q.x + dx, y: q.y - top };
			};
		};

		// each zone: a circle, or a path through its points (none: not drawn)
		this.#shapes.forEach( ( shape, i ) => {
			let item: ReturnType<SvgBuilder["circle"]> | ReturnType<SvgBuilder["path"]>;

			if( shape.type=="circle" ) {
				const c = view( shape.center )( shape.center );
				// the meters of a pixel there
				const mpp = EQUATOR * Math.cos( shape.center.lat * Math.PI / 180 ) / ( TILE * 2**z );
				item = bld.circle( c.x, c.y, shape.radius / mpp );
			}
			else {
				if( !shape.points?.length ) {
					return;
				}

				const at = view( shape.points[0] );
				const pth = bld.path( );
				shape.points.forEach( ( ll, k ) => {
					const p = at( ll );
					if( k==0 ) {
						pth.moveTo( p.x, p.y );
					}
					else {
						pth.lineTo( p.x, p.y );
					}
				} );

				if( shape.type=="polygon" ) {
					pth.closePath( );
				}

				item = pth;
			}

			// its color in the palette, in turn, or its own; its index tells a click which zone it is on
			item.addClass( `shape ${shape.type} c${ i % NUM_COLORS + 1 }` )
				.setAttr( "data-shape", i+"" );

			if( shape.color ) {
				item.getDom( ).style.setProperty( "--shape-c", shape.color );
			}

			// a style: the css of .shape wins over an attribute
			if( shape.width!==undefined ) {
				item.setStyle( "strokeWidth", shape.width );
			}

			if( shape.title ) {
				item.setAttr( "tooltip", shape.title );
			}
		} );

		// the svg replaced at once
		this.#zones.setSvg( bld );
	}

	/**
	 * Makes an icon for each marker, the marker kept in it; #render places them.
	 */
	#buildMarkers( ) {
		this.#pins.setContent( this.#markers.map( m => {
			const pin = new Icon( { cls: "marker", iconId: m.icon ?? icon_pin, tooltip: m.title } );
			pin.setInternalData( "marker", m );
			return pin;
		} ) );
	}

	// ### user #####################################################################

	/**
	 * Fires move with the center and the zoom.
	 */
	#fireMove( ) {
		this.fire( "move", { center: this.getCenter( ), zoom: this.#zoom } );
	}

	/**
	 * Goes to the zoom z (kept in minZoom..maxZoom), animated; no event.
	 * mx, my: the point that stays in place, in the view; its center by default.
	 * pinch: the gesture that ends (the front layer has its transform), the zoom may stay the same.
	 * Returns false when the zoom does not change (and no pinch ends).
	 */
	#zoomAt( z: number, mx?: number, my?: number, pinch?: { dx: number, dy: number } ) {
		z = clamp( z, this.#minZoom( ), this.#maxZoom( ) );
		if( z==this.#zoom && !pinch ) {
			return false;
		}

		const rc = this.getBoundingRect( );
		mx ??= rc.width/2;
		my ??= rc.height/2;

		// the scale from the zoom before to the new one
		const f = 2**( z - this.#zoom );

		// the tiles before go to the back, and grow (or shrink) to their place at the new zoom
		const back = this.#swapLayers( );
		if( pinch ) {
			back.setStyle( { transform: `translate(${pinch.dx}px,${pinch.dy}px) scale(${f})` } );
		}
		else {
			back.setStyle( { transformOrigin: `${mx}px ${my}px`, transform: `scale(${f})` } );
		}

		// the back layer is emptied after its transition (0.25s in the css)
		this.setTimeout( "zoomanim", 300, ( ) => this.#endZoomAnim( ) );

		// the fixed point, in pixels of the world, scaled: the new center keeps it under mx, my
		const px = this.#cx - rc.width/2 + mx;
		const py = this.#cy - rc.height/2 + my;

		this.#cx = px*f - mx + rc.width/2;
		this.#cy = py*f - my + rc.height/2;
		this.#zoom = z;

		// the new tiles over the old ones
		this.#render( );
		return true;
	}

	/**
	 * The front layer goes to the back (its tiles, its transform), the back one is emptied for the
	 * front. Returns the back layer.
	 */
	#swapLayers( ) {
		// a zoom still animated ends: the back layer is emptied
		this.#endZoomAnim( );

		const back = this.#tiles;
		const front = this.#layers.find( l => l!==back );

		back.removeClass( "front" );
		back.addClass( "back" );
		front.addClass( "front" );

		// the tiles of the new front are loaded by the next #render
		this.#tiles = front;
		this.#shown = new Map( );
		return back;
	}

	/**
	 * Ends the zoom animation: the back layer is emptied, its transform removed.
	 */
	#endZoomAnim( ) {
		this.clearTimeout( "zoomanim" );

		for( const layer of this.#layers ) {
			if( layer!==this.#tiles ) {
				layer.clearContent( );
				layer.removeClass( "back" );
				layer.setStyle( { transform: "", transformOrigin: "" } );
			}
		}
	}

	/**
	 * Zooms by dz around the center of the view; fires move when the zoom changed.
	 */
	#zoomBy( dz: number ) {
		if( this.#zoomAt( this.#zoom + dz ) ) {
			this.#fireMove( );
		}
	}

	/**
	 * false when the event is on the zoom buttons or on the credit: they are not the map.
	 */
	#onMap( ev: Event ) {
		return !Component.closest( ev.target as Element, ".zoom, .credit" );
	}

	/**
	 * A pointer down on the map: one starts a drag, a second one a pinch. The left button only.
	 */
	#on_pointerdown( ev: PointerEvent ) {
		if( ev.button!=0 || !this.#onMap( ev ) ) {
			return;
		}

		// the map takes the keys, and the pointer until it is released
		ev.preventDefault( );
		this.focus( );
		this.setCapture( ev.pointerId );

		this.#pointers.set( ev.pointerId, { x: ev.clientX, y: ev.clientY } );

		// one pointer drags (a zoom still animated ends); a second one starts a pinch
		if( this.#pointers.size==1 ) {
			this.#endZoomAnim( );
			this.#drag = { x: ev.clientX, y: ev.clientY, moved: 0, pressed: ev.target as Element };
			this.addClass( "dragging" );
		}
		else if( this.#pointers.size==2 ) {
			this.#startPinch( );
		}
	}

	/**
	 * Moves the map under a dragging pointer, or the front layer under a pinch.
	 */
	#on_pointermove( ev: PointerEvent ) {
		// only the pointers that went down on the map
		if( !this.#pointers.has( ev.pointerId ) ) {
			return;
		}

		this.#pointers.set( ev.pointerId, { x: ev.clientX, y: ev.clientY } );

		if( this.#pinch ) {
			this.#movePinch( );
			return;
		}

		if( !this.#drag ) {
			return;
		}

		// the map follows the pointer; the pixels moved tell a drag from a click
		const dx = ev.clientX - this.#drag.x;
		const dy = ev.clientY - this.#drag.y;

		this.#drag.x = ev.clientX;
		this.#drag.y = ev.clientY;
		this.#drag.moved += Math.abs( dx ) + Math.abs( dy );

		this.#cx -= dx;
		this.#cy -= dy;
		this.#render( );
	}

	/**
	 * A pointer released (or cancelled): ends a pinch or a drag. A drag fires move; a pointer
	 * released that did not move (under 4 pixels) is a click, on a marker, a zone or the map.
	 */
	#on_pointerup( ev: PointerEvent ) {
		if( !this.#pointers.delete( ev.pointerId ) ) {
			return;
		}

		this.releaseCapture( ev.pointerId );

		// a pinch ends when a finger leaves
		if( this.#pinch ) {
			// the finger left on the screen does not move the map
			if( this.#pointers.size<2 ) {
				this.#endPinch( );
			}

			return;
		}

		if( !this.#drag ) {
			return;
		}

		// the drag ends; when it moved the map, it is told
		const moved = this.#drag.moved;
		const pressed = this.#drag.pressed;
		this.#drag = null;
		this.removeClass( "dragging" );

		if( moved>=4 ) {
			this.#fireMove( );
			return;
		}

		// a cancelled pointer is not a click
		if( ev.type!="pointerup" ) {
			return;
		}

		// a click: a marker is over a zone, a zone over the map; the pointer is captured, so the
		// pointerup is the map's: the element clicked is the one pressed
		const pin = Component.closest( pressed, ".marker" );
		const zone = pressed.closest( "[data-shape]" );

		if( pin ) {
			this.fire( "markerClick", { marker: pin.getInternalData<MapMarker>( "marker" ) } );
		}
		else if( zone ) {
			this.fire( "shapeClick", { shape: this.#shapes[ parseInt( zone.getAttribute( "data-shape" ) ) ] } );
		}
		else {
			const rc = this.getBoundingRect( );
			this.fire( "click", { latlng: this.#latlngAt( ev.clientX-rc.left, ev.clientY-rc.top ) } );
		}
	}

	// :: pinch: two fingers; the front layer follows them, the zoom is set when they leave

	/**
	 * The two first pointers: their distance (in pixels, 1 at least) and their middle, in pixels
	 * of the view.
	 */
	#twoPointers( ) {
		const rc = this.getBoundingRect( );
		const [a,b] = [ ...this.#pointers.values( ) ];

		return {
			d: Math.hypot( b.x-a.x, b.y-a.y ) || 1,
			m: { x: (a.x+b.x)/2 - rc.left, y: (a.y+b.y)/2 - rc.top },
		};
	}

	/**
	 * Starts a pinch with the two pointers down: a drag or a zoom animation ends.
	 */
	#startPinch( ) {
		const { d, m } = this.#twoPointers( );

		// the drag ends; the markers and the zones are hidden while pinching (css)
		this.#drag = null;
		this.#endZoomAnim( );
		this.removeClass( "dragging" );
		this.addClass( "pinching" );

		// the front layer scales around the middle of the fingers at start
		this.#pinch = { d0: d, m0: m, r: 1, dx: 0, dy: 0 };
		this.#tiles.setStyle( { transformOrigin: `${m.x}px ${m.y}px` } );
	}

	/**
	 * The front layer follows the fingers: scaled by their distance, moved with their middle. The
	 * zoom changes when the pinch ends.
	 */
	#movePinch( ) {
		const { d, m } = this.#twoPointers( );
		const p = this.#pinch;

		// not beyond the zooms the map has
		p.r = clamp( d / p.d0, 2**( this.#minZoom( ) - this.#zoom ), 2**( this.#maxZoom( ) - this.#zoom ) );
		p.dx = m.x - p.m0.x;
		p.dy = m.y - p.m0.y;

		this.#tiles.setStyle( { transform: `translate(${p.dx}px,${p.dy}px) scale(${p.r})` } );
	}

	/**
	 * Ends a pinch at the nearest zoom: the layer goes from the scale of the fingers to the one of
	 * that zoom; fires move.
	 */
	#endPinch( ) {
		const p = this.#pinch;
		this.#pinch = null;
		this.removeClass( "pinching" );

		// the shift of the fingers moves the center, then the zoom is made around their middle
		this.#cx -= p.dx;
		this.#cy -= p.dy;
		this.#zoomAt( this.#zoom + Math.round( Math.log2( p.r ) ), p.m0.x+p.dx, p.m0.y+p.dy, p );
		this.#fireMove( );
	}

	/**
	 * Zooms by one at the pointer, in or out with the direction of the wheel; fires move.
	 */
	#on_wheel( ev: WheelEvent ) {
		if( !this.#onMap( ev ) ) {
			return;
		}

		// the page does not scroll
		ev.preventDefault( );

		// a mouse gives 100 a notch, a touchpad less but often: a zoom each 100
		this.#wheel += ev.deltaY;
		if( Math.abs( this.#wheel )<100 ) {
			return;
		}

		// up zooms in
		const rc = this.getBoundingRect( );
		const dz = this.#wheel<0 ? 1 : -1;
		this.#wheel = 0;

		if( this.#zoomAt( this.#zoom+dz, ev.clientX-rc.left, ev.clientY-rc.top ) ) {
			this.#fireMove( );
		}
	}

	/**
	 * Zooms in by one at the pointer; fires move.
	 */
	#on_dblclick( ev: MouseEvent ) {
		if( !this.#onMap( ev ) ) {
			return;
		}

		const rc = this.getBoundingRect( );
		if( this.#zoomAt( this.#zoom+1, ev.clientX-rc.left, ev.clientY-rc.top ) ) {
			this.#fireMove( );
		}
	}

	/**
	 * The arrows move the map by 64 pixels, + and - zoom by one; fires move.
	 */
	#on_key( ev: KeyboardEvent ) {
		const STEP = 64;

		// the arrows move the center; + and - zoom, and tell it; other keys are not the map's
		switch( ev.key ) {
			case "ArrowLeft": {
				this.#cx -= STEP;
				break;
			}
			case "ArrowRight": {
				this.#cx += STEP;
				break;
			}
			case "ArrowUp": {
				this.#cy -= STEP;
				break;
			}
			case "ArrowDown": {
				this.#cy += STEP;
				break;
			}
			case "+": {
				this.#zoomBy( 1 );
				ev.preventDefault( );
				return;
			}
			case "-": {
				this.#zoomBy( -1 );
				ev.preventDefault( );
				return;
			}
			default: {
				return;
			}
		}

		// a move, as a drag: a zoom still animated ends (its tiles would not follow), then drawn
		// and told
		ev.preventDefault( );
		this.#endZoomAnim( );
		this.#render( );
		this.#fireMove( );
	}

	/**
	 * The place at a point of the view (pixels from its top left corner); lng in -180..180.
	 */
	#latlngAt( mx: number, my: number ) {
		const rc = this.getBoundingRect( );
		const ll = unproject( this.#cx - rc.width/2 + mx, this.#cy - rc.height/2 + my, this.#zoom );

		// the copies of the world: back to -180..180
		ll.lng = ( ( ll.lng + 540 ) % 360 ) - 180;
		return ll;
	}

	// ### api ######################################################################

	/**
	 * The place at the center of the view; lng in -180..180.
	 */
	getCenter( ): LatLng {
		const ll = unproject( this.#cx, this.#cy, this.#zoom );
		ll.lng = ( ( ll.lng + 540 ) % 360 ) - 180;
		return ll;
	}

	/**
	 * Centers the map on a place, at the zoom when given (rounded, kept in minZoom..maxZoom); no
	 * animation, no event. Replaces a fitBounds made before the map has a size.
	 */
	setCenter( center: LatLng, zoom?: number ) {
		// a fitBounds waiting for the size is replaced by this place
		this.#fit = null;

		if( zoom!==undefined ) {
			this.#zoom = clamp( Math.round( zoom ), this.#minZoom( ), this.#maxZoom( ) );
		}

		this.#endZoomAnim( );

		const p = project( center, this.#zoom );
		this.#cx = p.x;
		this.#cy = p.y;
		this.#render( );
	}

	/**
	 * The zoom shown.
	 */
	getZoom( ) {
		return this.#zoom;
	}

	/**
	 * Goes to the zoom (rounded, kept in minZoom..maxZoom) around the center of the view,
	 * animated; no event. Replaces a fitBounds made before the map has a size.
	 */
	setZoom( zoom: number ) {
		// a fitBounds waiting for the size is replaced by this zoom
		this.#fit = null;

		this.#zoomAt( Math.round( zoom ) );
	}

	/**
	 * Goes to the highest zoom where all the points are seen, margin pixels inside each side, and
	 * centers them; no animation, no event. Before the map has a size, done when it gets one.
	 */
	fitBounds( points: LatLng[], margin = 32 ) {
		if( !points?.length ) {
			return;
		}

		// no size yet: kept for the first #render with a size
		const rc = this.getBoundingRect( );
		if( !rc.width || !rc.height ) {
			this.#fit = points;
			return;
		}

		// from the highest zoom down, the first where they fit; the lowest when none
		let z = this.#maxZoom( );

		for( ; z>this.#minZoom( ); z-- ) {
			const pts = points.map( p => project( p, z ) );
			const w = Math.max( ...pts.map( p => p.x ) ) - Math.min( ...pts.map( p => p.x ) );
			const h = Math.max( ...pts.map( p => p.y ) ) - Math.min( ...pts.map( p => p.y ) );

			if( w<=rc.width-margin*2 && h<=rc.height-margin*2 ) {
				break;
			}
		}

		// at that zoom, the center of the box of the points
		this.#endZoomAnim( );

		const pts = points.map( p => project( p, z ) );
		this.#zoom = z;
		this.#cx = ( Math.max( ...pts.map( p => p.x ) ) + Math.min( ...pts.map( p => p.x ) ) ) / 2;
		this.#cy = ( Math.max( ...pts.map( p => p.y ) ) + Math.min( ...pts.map( p => p.y ) ) ) / 2;
		this.#render( );
	}

	/**
	 * Replaces the markers: the array is kept, not copied; null: none.
	 */
	setMarkers( markers: MapMarker[] ) {
		this.#markers = markers ?? [];
		this.#buildMarkers( );
		this.#render( );
	}

	/**
	 * Adds a marker to the ones shown, in a new array.
	 */
	addMarker( marker: MapMarker ) {
		this.setMarkers( [ ...this.#markers, marker ] );
	}

	/**
	 * Removes a marker: the object given to the map, not an equal one.
	 */
	removeMarker( marker: MapMarker ) {
		this.setMarkers( this.#markers.filter( m => m!==marker ) );
	}

	/**
	 * The markers shown: the array of the map, not a copy.
	 */
	getMarkers( ) {
		return this.#markers;
	}

	/**
	 * Replaces the zones: the array is kept, not copied; null: none.
	 */
	setShapes( shapes: MapShape[] ) {
		this.#shapes = shapes ?? [];
		this.#render( );
	}

	/**
	 * Adds a zone over the ones shown, in a new array.
	 */
	addShape( shape: MapShape ) {
		this.setShapes( [ ...this.#shapes, shape ] );
	}

	/**
	 * Removes a zone: the object given to the map, not an equal one.
	 */
	removeShape( shape: MapShape ) {
		this.setShapes( this.#shapes.filter( s => s!==shape ) );
	}

	/**
	 * The zones shown: the array of the map, not a copy.
	 */
	getShapes( ) {
		return this.#shapes;
	}
}
