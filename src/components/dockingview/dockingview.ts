/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dockingview.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { CSizer } from '../sizers/sizer';
import { Icon } from '../icon/icon';
import icons from '../assets/icons';

import { bandOf, dockActivate, dockBand, dockFloat, dockMove, dockRestore, dockShow, dockSides, dropZone, floatOf, isFlat, isShown, keepInside, sharesOf, shownPanel, sideRect, stackOf, stacksOf, visiblePanels } from './docklayout';
import { DockFloat, DockKinds, DockLayout, DockNode, DockRect, DockSide, DockStack } from './docklayout';

import "./dockingview.module.scss";

// the layout is given and read by the host: its types go with the component
export type { DockLayout, DockBand, DockNode, DockSplit, DockStack, DockFloat, DockSide } from './docklayout';

/** under this distance, in pixels, a press on a title is a click, not a drag */
const DRAG_SLOP = 4;

/** depth of the zone along a side of a panel where a drop docks beside it, in pixels */
const SIDE_BAND = 48;

/** smallest size a sizer gives to a docked panel, in pixels (the stylesheet has the same) */
const MIN_SIZE = 48;

/** what a sizer always leaves to the contents, between the two bands (the stylesheet has the same) */
const MIN_AREA = 80;

/** width of a band whose layout gives none; height, for the band of the top or of the bottom */
const BAND_SIZE = 200;
const BAND_HEIGHT = 160;

/** the bands, in the order they are looked at */
const SIDES: DockSide[] = ["left", "right", "top", "bottom"];

/** smallest size of a panel that starts to float, in pixels */
const FLOAT_MIN_W = 160;
const FLOAT_MIN_H = 120;

/** what always stays inside the box of a floating panel, in pixels: its title can be caught */
const FLOAT_KEEP = 40;

/** where a title is held when its panel leaves a dock to float, from its top-left corner */
const FLOAT_GRAB = { x: 30, y: 12 };

export interface DockPanel {
	/** its name in the layout, unique among the panels */
	id: string;

	/** shown in its tab; the id when missing */
	title?: string;

	content: Component;

	/** "tool" when missing */
	kind?: "tool" | "content";

	/** a tool: instead of what the box says. A content can be closed only if it says so. */
	closable?: boolean;

	/** a tool: instead of what the box says. A content never floats. */
	floating?: boolean;

	/** a tool: the bands it may be docked in, instead of what the box says */
	sides?: DockSide[];
}

export interface DockingViewProps extends ComponentProps {
	panels: DockPanel[];

	/** the layout to start with, and to come back to (resetLayout) */
	layout: DockLayout;

	/** tools can float above the rest */
	floating?: boolean;

	/** tools have a button that hides them (see showPanel) */
	closable?: boolean;

	/**
	 * The bands tools may be docked in: "left", "right", "top", "bottom".
	 * The left and the right ones when missing. A tool is never offered a
	 * place in a band it may not be in, neither beside one of its tools nor
	 * as one of their tabs.
	 */
	sides?: DockSide[];

	/**
	 * A name: the layout is then remembered under it, in the storage of
	 * the application, and found again the next time.
	 */
	persist?: string;

	layoutChange?: EventCallback<ComponentEvent>;
}

interface DockingViewEvents extends ComponentEvents {
	/** the user, or the host, changed the layout (see getState) */
	layoutChange: ComponentEvent;
}

/** what happens if the panel that is dragged is dropped now */
interface Drop {
	rect: DockRect;						// where it will be, in the box
	apply: ( ) => DockLayout;			// makes the layout after the drop
}

/** a title that is held, from its press to its release */
interface Drag {
	panel: string;						// the id of the panel whose title is held
	from: { x: number, y: number };		// the pointer when the title was pressed
	grab: { x: number, y: number };		// from the corner of the panel to the pointer, when it floats
	moving: boolean;					// the pointer went far enough: it is not a click anymore
	drop: Drop;							// what a drop now would do, null for nothing
}

/**
 * A view whose panels the user arranges by dragging their title.
 *
 * The host gives the panels and a layout to start with (docklayout.ts):
 *
 * @example
 * new DockingView( {
 *   floating: true,
 *   closable: true,
 *   persist: "myapp.layout",
 *   panels: [
 *     { id: "tools", title: "Tools", content: tools },
 *     { id: "page", kind: "content", content: editor },
 *   ],
 *   layout: {
 *     left: { size: 180, root: { type: "stack", size: 0, panels: ["tools"], active: "tools" } },
 *     right: { size: 0, root: null },
 *     content: { type: "stack", size: 0, panels: ["page"], active: "page" },
 *     floats: [],
 *     hidden: [],
 *   },
 * } );
 *
 * There are two kinds of panels, which never mix.
 *
 * A tool is docked in a band, on the left or on the right. Its title
 * dragged to a side of another tool is put beside it, above or under it;
 * to its middle, it becomes one of its tabs; to the left or to the right
 * of the contents, it joins the band of that side. With `floating`, a tool
 * dropped anywhere else floats above the rest. With `closable`, its title
 * has a button that hides it; showPanel() brings it back.
 *
 * With `sides`, a tool may also be docked above or under the contents, in
 * a band that lies between those of the left and of the right: for what is
 * wide and low (a log, a list of results, a timeline). `sides` says which
 * bands a tool may be in, for all the tools or for one of them.
 *
 * A content is what is worked on (a document, as the editors of an IDE).
 * Contents share the room between the bands: a title dragged to a side of
 * another content is put beside it, to its middle it becomes one of its
 * tabs. A content alone has no title.
 *
 * The view only works on the layout, which does all the reasoning. It makes
 * its boxes again each time the layout changes, around what the panels
 * show, which is never built twice.
 *
 * @cssvar
 * ```
 * --dock-line
 * --dock-accent
 * --dock-title-background
 * --dock-title-background-hover
 * --dock-title-color
 * --dock-title-color-active
 * --dock-preview-background
 * --dock-float-background
 * --dock-float-shadow
 * ```
 */
export class DockingView extends Component<DockingViewProps, DockingViewEvents> {
	static classPrefix = "x4";

	#layout: DockLayout;						// the layout shown; its sizes are written in place
	#saved: { layout: DockLayout } = null;		// the persisted state that keeps it, null without `persist`

	#pages = new Map<string, Component>( );	// by panel id: what it shows, in a box of its own moved from place to place

	// the boxes of the layout as it is shown now
	#nodes = new Map<DockNode, Component>( );	// by node of the layout that is shown
	#bands = new Map<DockSide, Component>( );	// by side, the band that is shown
	#floats = new Map<string, Component>( );	// by panel id, the box of a floating tool that is shown
	#area: Component;							// the room of the contents, between the bands

	#frame: Component;					// holds the boxes of the layout
	#fills: ( ( ) => void )[] = [];		// put the pages in the boxes that were just made
	#park: Component;					// where the pages of the hidden panels wait
	#preview: Component;				// shows where the panel that is dragged will go
	#grip: Component;					// holds the pointer during a drag

	#drag: Drag = null;					// the title held, null when none

	/**
	 * Builds the view and shows its layout: the one saved under `persist`,
	 * completed by the one of the props.
	 */
	constructor( props: DockingViewProps ) {
		super( props );

		// the callback of the props listens to layoutChange
		this.mapPropEvents( props, "layoutChange" );

		// what each panel shows is built once, here
		for( const panel of props.panels ) {
			this.#pages.set( panel.id, new Component( { cls: "dock-page", content: panel.content } ) );
		}

		// the frame of the boxes, the park where all the pages start, the preview of a drop
		this.#frame = new Component( { cls: "dock-frame" } );
		this.#park = new Component( { cls: "dock-park", hidden: true, content: [...this.#pages.values( )] } );
		this.#preview = new Component( { cls: "dock-preview", hidden: true } );

		// The pointer of a drag is not captured by the box itself: a handler
		// here would be called for every pointer event of what the panels show.
		this.#grip = new Component( {
			cls: "dock-grip",
			dom_events: {
				pointermove: ev => this.#onDragMove( ev ),
				pointerup: ev => this.#onDragEnd( ev, true ),
				pointercancel: ev => this.#onDragEnd( ev, false ),
			},
		} );

		// the state kept under that name, when there is one
		if( props.persist ) {
			this.#saved = this.loadPState( props.persist, { layout: null } );
		}

		// the saved layout, completed by the one of the props; that one alone when nothing can be used
		this.#layout = dockRestore( this.#saved?.layout ?? null, this.#kinds( ), props.layout );

		// the box got its size, or another one: the floating panels must stay in it
		this.addDOMEvent( "resized", ( ) => this.#placeFloats( ) );

		// then the boxes of the layout are made
		this.setContent( [this.#frame, this.#preview, this.#grip, this.#park] );
		this.#rebuild( );
	}

	// ### LAYOUT #############################################################

	/**
	 * The layout as it is now, with the sizes on screen: a copy, plain data,
	 * to be saved and given back to setState.
	 */
	getState( ): DockLayout {
		this.#measure( );
		return structuredClone( this.#layout );
	}

	/**
	 * Shows a layout that was saved. What it does not say (a panel added
	 * since) comes from the layout of the props, and so does everything when
	 * it cannot be used.
	 */
	setState( layout: unknown ): void {
		this.#apply( dockRestore( layout, this.#kinds( ), this.props.layout ) );
	}

	/**
	 * Goes back to the layout of the props.
	 */
	resetLayout( ): void {
		this.setState( null );
	}

	/**
	 * Hides a panel (show false), or shows it again where it was; nothing
	 * when it already is, or when id is not a panel.
	 */
	showPanel( id: string, show = true ): void {
		// not a panel: nothing to show or hide
		if( !this.#pages.has( id ) ) {
			return;
		}

		if( show !== this.isPanelVisible( id ) ) {
			this.#apply( dockShow( this.#layout, id, show ) );
		}
	}

	/**
	 * true when the panel is not hidden; false for an id that is not a panel
	 */
	isPanelVisible( id: string ): boolean {
		return this.#pages.has( id ) && !this.#layout.hidden.includes( id );
	}

	/**
	 * The panel of that id, from the props; undefined when there is none.
	 */
	#panel( id: string ): DockPanel {
		return this.props.panels.find( panel => panel.id === id );
	}

	/**
	 * true for a tool, false for a content
	 */
	#isTool( id: string ): boolean {
		return this.#panel( id ).kind !== "content";
	}

	/**
	 * The panels by kind, and the bands each tool may be docked in.
	 */
	#kinds( ): DockKinds {
		// the panels of the props, and the tools among them
		const ids = this.props.panels.map( panel => panel.id );
		const tools = ids.filter( id => this.#isTool( id ) );

		// what a tool says for itself, otherwise what the box says for all
		const sides: Record<string, DockSide[]> = {};

		for( const id of tools ) {
			sides[id] = this.#panel( id ).sides ?? this.props.sides;
		}

		// the contents are the other panels
		return { tools, contents: ids.filter( id => !this.#isTool( id ) ), sides };
	}

	/**
	 * true when a tool may be docked in a band
	 */
	#mayDock( id: string, side: DockSide ): boolean {
		return dockSides( this.#kinds( ), id ).includes( side );
	}

	/**
	 * true when a panel may float: a tool, when it or the box says so
	 */
	#mayFloat( id: string ): boolean {
		return this.#isTool( id ) && ( this.#panel( id ).floating ?? this.props.floating ?? false );
	}

	/**
	 * true when the title of a panel has a button that hides it
	 */
	#mayClose( id: string ): boolean {
		return this.#panel( id ).closable ?? ( this.#isTool( id ) && !!this.props.closable );
	}

	/**
	 * Shows another layout and fires `layoutChange`.
	 */
	#apply( layout: DockLayout ): void {
		// a function of the layout that changes nothing may give the same object back
		if( layout === this.#layout ) {
			return;
		}

		// the boxes are made again, then the change is told
		this.#layout = layout;
		this.#rebuild( );
		this.#changed( );
	}

	/**
	 * After a change of the layout, by its shape or by a size: takes the
	 * sizes on screen, keeps a copy in the persisted state, fires `layoutChange`.
	 */
	#changed( ): void {
		// the sizes as they are on screen
		this.#measure( );

		// a copy: the state must not see what is done to the layout later
		if( this.#saved ) {
			this.#saved.layout = structuredClone( this.#layout );
		}

		this.fire( "layoutChange", {} );
	}

	// ### BUILDING ###########################################################

	/**
	 * Make the boxes of the layout again: the band of the left, then,
	 * one above the other, the band of the top, the room of the contents
	 * and the band of the bottom, then the band of the right; and the
	 * floating tools.
	 *
	 * What the panels show is not built again: their pages are moved. They
	 * go straight from a place in the document to another one, the park
	 * first, then the new boxes once these are in the document: x4 then
	 * sees a move, not something that leaves (it would clean it up) nor
	 * something new. Those of the hidden panels stay in the park.
	 */
	#rebuild( ): void {
		const { content, floats, hidden } = this.#layout;

		// a move takes the keyboard from what has it: given back below
		const focused = document.activeElement;

		// all the pages to the park; the boxes of the old layout are forgotten
		this.#park.appendContent( [...this.#pages.values( )] );
		this.#nodes.clear( );
		this.#bands.clear( );
		this.#floats.clear( );
		this.#fills = [];

		// a content alone has no title: there is nowhere to drag it to
		const titled = this.#kinds( ).contents.filter( id => !hidden.includes( id ) ).length > 1;

		// the room of the contents, empty when they are all hidden
		this.#area = new Component( {
			cls: "dock-area",
			content: content && isShown( content, hidden ) ? this.#makeNode( content, titled ) : null,
		} );

		// between the bands of the sides, which take the whole height
		const middle = new Component( {
			cls: "dock-middle",
			content: [
				...this.#makeBand( "top" ),
				this.#area,
				...this.#makeBand( "bottom" ),
			],
		} );

		// the bands of the sides around it; the floating tools that are not hidden, above
		this.#frame.setContent( [
			...this.#makeBand( "left" ),
			middle,
			...this.#makeBand( "right" ),
			...floats.filter( float => !hidden.includes( float.panel ) ).map( float => this.#makeFloat( float ) ),
		] );

		// the boxes are made: the pages go in, the floating tools to their place
		this.#fills.forEach( fill => fill( ) );
		this.#placeFloats( );

		// the keyboard back to what had it, when it is still in the view
		if( focused instanceof HTMLElement && this.contains( focused ) ) {
			focused.focus( );
		}
	}

	/**
	 * A band and the sizer that changes its width (its height, for the
	 * band of the top or of the bottom), in the order they are shown;
	 * nothing when none of its tools is shown.
	 */
	#makeBand( side: DockSide ): Component[] {
		// a band without a tool shown has no box
		const band = this.#layout[side];

		if( !band?.root || !isShown( band.root, this.#layout.hidden ) ) {
			return [];
		}

		// the box of the band, around its tree
		const flat = isFlat( side );

		const box = new Component( {
			cls: `dock-band ${side}`,
			content: this.#makeNode( band.root, true ),
		} );

		// its height when it lies flat, its width otherwise; a default when the layout says 0
		if( flat ) {
			box.setHeight( band.size || BAND_HEIGHT );
		}
		else {
			box.setWidth( band.size || BAND_SIZE );
		}

		// known by its side, its size read back from the screen
		this.#bands.set( side, box );

		// what the band gets is taken from the contents: the sizer is on
		// the side of the band that faces them
		const first = side === "left" || side === "top";
		const sign = first ? 1 : -1;
		let size = 0;
		let max = 0;

		// at the press: its size, and the most it gets while MIN_AREA is left to
		// the contents; at each move: the new size, MIN_SIZE at least
		const sizer = this.#makeSizer( !flat, ( ) => {
			const room = this.#area.getBoundingRect( );

			size = band.size;
			max = size + Math.max( 0, ( flat ? room.height : room.width ) - MIN_AREA );
		}, delta => {
			band.size = Math.round( Math.max( MIN_SIZE, Math.min( size + delta * sign, max ) ) );

			if( flat ) {
				box.setHeight( band.size );
			}
			else {
				box.setWidth( band.size );
			}
		} );

		return first ? [box, sizer] : [sizer, box];
	}

	/**
	 * The box of a node of the layout, a stack or a split with its children,
	 * known by its node. `titled` false: its stacks have no bar of titles.
	 */
	#makeNode( node: DockNode, titled: boolean ): Component {
		const box = node.type === "stack"
			? this.#makeStack( node, titled )
			: new Component( { cls: `dock-split ${node.dir}`, content: this.#makeShares( node.children, node.dir === "row", titled ) } );

		this.#nodes.set( node, box );
		return box;
	}

	/**
	 * The children of a split: those that are shown, each with its share
	 * of the room, and a sizer between two of them.
	 */
	#makeShares( nodes: DockNode[], horizontal: boolean, titled: boolean ): Component[] {
		// only the children shown share the room
		const shown = nodes.filter( node => isShown( node, this.#layout.hidden ) );
		const shares = sharesOf( shown );
		const content: Component[] = [];

		// a sizer before each one but the first
		shown.forEach( ( node, i ) => {
			if( i > 0 ) {
				content.push( this.#makeShareSizer( shown[i - 1], node, horizontal ) );
			}

			const box = this.#makeNode( node, titled );
			this.#setShare( box, shares[i] );
			content.push( box );
		} );

		return content;
	}

	/**
	 * the share of a box among its neighbours: the room is divided in proportion
	 */
	#setShare( box: Component, share: number ): void {
		box.setStyleValue( "flex", `${share} 1 0px` );
	}

	/**
	 * The box of a stack: the bar of its titles (when `titled`), then its body.
	 */
	#makeStack( stack: DockStack, titled: boolean ): Component {
		const hidden = this.#layout.hidden;
		const panels = visiblePanels( stack, hidden );
		const shown = shownPanel( stack, hidden );

		return new Component( {
			cls: "dock-stack",
			content: [
				titled ? this.#makeTitles( panels, shown ) : null,
				this.#makeBody( panels, shown ),
			],
		} );
	}

	/**
	 * the box where a stack or a floating panel shows its pages; only `shown` is visible
	 */
	#makeBody( panels: string[], shown: string ): Component {
		const body = new Component( { cls: "dock-body" } );

		// the pages come later, once all the boxes are made
		this.#fills.push( ( ) => body.setContent( panels.map( id => this.#pages.get( id ).show( id === shown ) ) ) );
		return body;
	}

	/**
	 * The titles of a stack, one tab per panel. The bar itself, beside the
	 * tabs, is a handle too: it takes the panel that is shown.
	 */
	#makeTitles( panels: string[], shown: string ): Component {
		return new Component( {
			cls: "dock-titles",
			content: panels.map( id => this.#makeTitle( id, id === shown ) ),
			dom_events: {
				pointerdown: ev => this.#onTitleDown( ev, shown ),
			},
		} );
	}

	/**
	 * The tab of a panel: its title, and a button that hides it when the
	 * panel may be closed. `active`: the panel its stack shows.
	 */
	#makeTitle( id: string, active: boolean ): Component {
		// the button. Its own press must not reach the title, which would start a drag.
		// Preventing the default is what stops x4 from calling the handlers above.
		const close = !this.#mayClose( id ) ? null : new Component( {
			cls: "dock-close",
			content: new Icon( { iconId: icons.close_box } ),
			dom_events: {
				pointerdown: ev => {
					ev.stopPropagation( );
					ev.preventDefault( );
				},
				click: ( ) => this.showPanel( id, false ),
			},
		} );

		// the tab: a press on it starts a drag, or a click
		return new Component( {
			cls: active ? "dock-title active" : "dock-title",
			content: [
				new Component( { tag: "span", content: this.#panel( id ).title ?? id } ),
				close,
			],
			dom_events: {
				pointerdown: ev => this.#onTitleDown( ev, id ),
			},
		} );
	}

	/**
	 * A floating tool: a title, what it shows, and a corner to resize it.
	 */
	#makeFloat( float: DockFloat ): Component {
		const id = float.panel;
		const box = new Component( { cls: "dock-float" } );

		// the corner resizes the box; the size goes to the layout when it is released
		const corner = new CSizer( "bottom-right", box );
		corner.on( "stop", ( ) => this.#onFloatSized( id ) );

		box.setContent( [
			this.#makeTitles( [id], id ),
			this.#makeBody( [id], id ),
			corner,
		] );

		// placed once all the boxes are made
		this.#floats.set( id, box );
		return box;
	}

	/**
	 * Put the floating tools where the layout says, brought back inside
	 * the box when it became too small for them. The layout keeps what the
	 * user chose: they go back there when the box grows again.
	 */
	#placeFloats( ): void {
		// a box not shown yet has no width: the floating tools go where the layout says
		const within = this.#rectOf( this );

		for( const float of this.#layout.floats ) {
			const at = within.w > 0 ? keepInside( float, within, FLOAT_KEEP ) : float;
			this.#floats.get( float.panel )?.setStyle( { left: at.x, top: at.y, width: float.w, height: float.h } );
		}
	}

	/**
	 * A floating tool was resized by its corner: its new size goes to the
	 * layout, in whole pixels.
	 */
	#onFloatSized( id: string ): void {
		const float = floatOf( this.#layout, id );
		const rect = this.#rectOf( this.#floats.get( id ) );

		float.w = Math.round( rect.w );
		float.h = Math.round( rect.h );

		this.#changed( );
	}

	// ### SIZES ##############################################################

	/**
	 * The rectangle of a component on screen, from the top-left corner of
	 * the box, in pixels.
	 */
	#rectOf( component: Component ): DockRect {
		const origin = this.getBoundingRect( );
		const rc = component.getBoundingRect( );

		return { x: rc.left - origin.left, y: rc.top - origin.top, w: rc.width, h: rc.height };
	}

	/**
	 * Write in the layout the sizes that are on screen, in pixels: the
	 * shares then say what is seen, whatever the size the window had when
	 * they were given. A size of 0 (a box not shown) is not written.
	 */
	#measure( ): void {
		// a node gets its width in a row, its height in a column; a root (null) has no share
		const visit = ( node: DockNode, horizontal: boolean ) => {
			const box = this.#nodes.get( node );

			if( box && horizontal !== null ) {
				const rc = box.getBoundingRect( );
				const size = Math.round( horizontal ? rc.width : rc.height );

				if( size > 0 ) {
					node.size = size;
				}
			}

			if( node.type === "split" ) {
				node.children.forEach( child => visit( child, node.dir === "row" ) );
			}
		};

		// the contents, then each band and its tree
		if( this.#layout.content ) {
			visit( this.#layout.content, null );
		}

		for( const side of SIDES ) {
			const band = this.#layout[side];
			if( !band ) {
				continue;
			}

			// A band that is not shown has no box: its size stays what it
			// was. Otherwise its width, or its height when it lies flat.
			const box = this.#bands.get( side );

			if( box ) {
				const rc = box.getBoundingRect( );
				const size = Math.round( isFlat( side ) ? rc.height : rc.width );

				if( size > 0 ) {
					band.size = size;
				}
			}

			if( band.root ) {
				visit( band.root, null );
			}
		}
	}

	/**
	 * A line between two boxes, that is dragged. `take` is called when it
	 * is pressed, once the layout holds the sizes that are on screen;
	 * `move` gets how far the pointer went since, in pixels.
	 */
	#makeSizer( horizontal: boolean, take: ( ) => void, move: ( delta: number ) => void ): Component {
		// the coordinate of the pointer the sizer follows: x for a horizontal one
		const along = ( ev: PointerEvent ) => horizontal ? ev.clientX : ev.clientY;
		const sizer = new Component( { cls: horizontal ? "dock-sizer row" : "dock-sizer column" } );

		// where the pointer was pressed, null when the sizer is not held
		let from: number = null;

		// at the release, or a cancel, the change is told
		const end = ( ev: PointerEvent ) => {
			if( from !== null ) {
				from = null;
				sizer.releaseCapture( ev.pointerId );
				this.#changed( );
			}
		};

		sizer.setDOMEvents( {
			pointerdown: ev => {
				// the press is the sizer's alone; only the main button drags it
				ev.stopPropagation( );
				ev.preventDefault( );

				if( ev.button !== 0 ) {
					return;
				}

				// the sizes on screen first, then what the sizer takes from them
				this.#measure( );
				take( );

				// the pointer is held until it is released
				from = along( ev );
				sizer.setCapture( ev.pointerId );
			},

			pointermove: ev => {
				if( from !== null ) {
					move( along( ev ) - from );
				}
			},

			pointerup: end,
			pointercancel: end,
		} );

		return sizer;
	}

	/**
	 * the sizer between two neighbours: what one gets is taken from the other
	 */
	#makeShareSizer( first: DockNode, second: DockNode, horizontal: boolean ): Component {
		let size = 0;
		let total = 0;

		// at the press: the size of the first and the room of the two; at each
		// move: the first gets MIN_SIZE at least and leaves as much, the second the rest
		return this.#makeSizer( horizontal, ( ) => {
			size = first.size;
			total = first.size + second.size;
		}, delta => {
			first.size = Math.round( Math.max( MIN_SIZE, Math.min( size + delta, total - MIN_SIZE ) ) );
			second.size = total - first.size;

			this.#setShare( this.#nodes.get( first ), first.size );
			this.#setShare( this.#nodes.get( second ), second.size );
		} );
	}

	// ### DRAGGING ###########################################################

	/**
	 * A press on the title of a panel: a drag, or a click, starts.
	 */
	#onTitleDown( ev: PointerEvent, id: string ): void {
		// the bar of the titles is above a title: it must not take the press for itself
		ev.stopPropagation( );
		ev.preventDefault( );

		// only the main button
		if( ev.button !== 0 ) {
			return;
		}

		// a floating panel is held where it was caught
		const float = floatOf( this.#layout, id );
		const origin = this.getBoundingRect( );
		const grab = float ? { x: ev.clientX - origin.left - float.x, y: ev.clientY - origin.top - float.y } : FLOAT_GRAB;

		// the grip holds the pointer until it is released
		this.#drag = { panel: id, from: { x: ev.clientX, y: ev.clientY }, grab, moving: false, drop: null };
		this.#grip.setCapture( ev.pointerId );
	}

	/**
	 * While a title is held: past DRAG_SLOP it is a drag, and the preview
	 * shows where the panel would go if it were dropped now.
	 */
	#onDragMove( ev: PointerEvent ): void {
		// no title held: nothing to do
		const drag = this.#drag;
		if( !drag ) {
			return;
		}

		// a small move is still a click; at the first real one, the layout
		// takes the sizes on screen, which the drops are computed from
		if( !drag.moving ) {
			if( Math.hypot( ev.clientX - drag.from.x, ev.clientY - drag.from.y ) < DRAG_SLOP ) {
				return;
			}

			drag.moving = true;
			this.#measure( );
		}

		// the pointer in the box
		const origin = this.getBoundingRect( );
		const x = ev.clientX - origin.left;
		const y = ev.clientY - origin.top;

		// what a drop there would do: a tool and a content go to different places
		drag.drop = this.#isTool( drag.panel ) ? this.#dropTool( x, y ) : this.#dropContent( x, y );

		// the preview shows it, and hides when a drop would do nothing
		if( drag.drop ) {
			const { x: left, y: top, w: width, h: height } = drag.drop.rect;
			this.#preview.setStyle( { left, top, width, height } );
		}

		this.#preview.show( !!drag.drop );
	}

	/**
	 * The title is released (`done`), or the pointer cancelled (no change):
	 * a drag drops the panel where the preview showed, a click brings it in front.
	 */
	#onDragEnd( ev: PointerEvent, done: boolean ): void {
		// no title held: nothing to do
		const drag = this.#drag;
		if( !drag ) {
			return;
		}

		// the drag ends, whatever comes next
		this.#drag = null;
		this.#grip.releaseCapture( ev.pointerId );
		this.#preview.hide( );

		if( !done ) {
			return;
		}

		// a drag: the panel goes where the preview showed, if anywhere
		if( drag.moving ) {
			if( drag.drop ) {
				this.#apply( drag.drop.apply( ) );
			}

			return;
		}

		// a click: the tab comes in front of its stack, a floating panel above the others
		const float = floatOf( this.#layout, drag.panel );

		if( float ) {
			if( this.#layout.floats.indexOf( float ) < this.#layout.floats.length - 1 ) {
				this.#apply( dockFloat( this.#layout, drag.panel, float ) );
			}
		}
		else if( stackOf( this.#layout, drag.panel ).active !== drag.panel ) {
			this.#apply( dockActivate( this.#layout, drag.panel ) );
		}
	}

	/**
	 * What dropping the tool that is dragged at this point of the box
	 * would do, null for nothing.
	 *
	 *   a side of a tool                        beside it, above or under it
	 *   the middle of another tool              one of its tabs
	 *   a side of the contents                  the band of that side, after its tools
	 *   anywhere else                           it floats, if it may
	 *
	 * The first three only for a band the tool may be docked in (`sides`):
	 * the left and the right ones, unless the host says otherwise.
	 */
	#dropTool( x: number, y: number ): Drop {
		const { panel, grab } = this.#drag;
		const layout = this.#layout;
		const hidden = layout.hidden;

		// the box, and where the tool is now: its stack, or its place when it floats; its page on screen
		const within = this.#rectOf( this );
		const own = stackOf( layout, panel );
		const float = floatOf( layout, panel );
		const page = this.#rectOf( this.#pages.get( panel ) );

		// true when the point is in a rectangle
		const inside = ( rect: DockRect ) => dropZone( rect, x, y, 1 ) !== null;

		// the width the tool brings to a band: the one it has now, a third of the box at most;
		// and its height, for a band that lies flat
		const width = Math.round( Math.max( MIN_SIZE, Math.min( ( float?.w ?? page.w ) || BAND_SIZE, within.w / 3 ) ) );
		const height = Math.round( Math.max( MIN_SIZE, Math.min( ( float?.h ?? page.h ) || BAND_HEIGHT, within.h / 3 ) ) );

		// the drop that makes it float, held where it was caught; null when it may not float
		const floating = ( ): Drop => {
			if( !this.#mayFloat( panel ) ) {
				return null;
			}

			// the size it already floats with, or the one it has in its band
			const w = float?.w ?? Math.max( FLOAT_MIN_W, Math.min( page.w, within.w / 2 ) );
			const h = float?.h ?? Math.max( FLOAT_MIN_H, Math.min( page.h, within.h / 2 ) );
			const rect = keepInside( { x: x - grab.x, y: y - grab.y, w, h }, within, FLOAT_KEEP );

			return { rect, apply: ( ) => dockFloat( layout, panel, rect ) };
		};

		// outside the box, or above another floating tool, which takes no tab
		const above = layout.floats.some( other => other.panel !== panel && !hidden.includes( other.panel ) && inside( this.#rectOf( this.#floats.get( other.panel ) ) ) );

		if( above || !inside( within ) ) {
			return floating( );
		}

		// a tool of a band, when the one that is dragged may be in that band
		for( const side of SIDES ) {
			if( !this.#mayDock( panel, side ) ) {
				continue;
			}

			for( const stack of stacksOf( layout[side]?.root ) ) {
				// the zone of the stack the point is in; a hidden stack has no box
				const box = this.#nodes.get( stack );
				const rect = box ? this.#rectOf( box ) : null;
				const zone = rect ? dropZone( rect, x, y, SIDE_BAND ) : null;

				if( !zone ) {
					continue;
				}

				const panels = visiblePanels( stack, hidden );

				if( zone === "center" ) {
					// the middle of its own stack: it leaves it
					return stack === own ? floating( ) : { rect, apply: ( ) => dockMove( layout, panel, panels[0], "tab" ) };
				}

				// beside the stack it is alone in: it is already there
				if( stack === own && panels.length === 1 ) {
					return null;
				}

				// Half of the stack is shown. On the left or on the right, the
				// band gets wider instead: the two tools keep their width. In
				// a band that lies flat, it is above and under, and its height.
				const half = ( zone === "left" || zone === "right" ? rect.w : rect.h ) / 2;
				return { rect: sideRect( rect, zone, half ), apply: ( ) => dockMove( layout, panel, panels[0], zone, isFlat( side ) ? height : width ) };
			}
		}

		// a side of the contents: the band of that side
		const area = this.#rectOf( this.#area );
		const side = this.#edgeOf( panel, area, x, y );

		if( !side ) {
			return floating( );
		}

		// the box of that band when it is shown, its tree, and its stacks shown
		const flat = isFlat( side );
		const band = this.#bands.get( side );
		const root = layout[side]?.root;
		const shown = stacksOf( root ).filter( stack => isShown( stack, hidden ) );

		// the only tool of that band: it is already there
		if( bandOf( layout, panel ) === side && shown.length === 1 && visiblePanels( own, hidden ).length === 1 ) {
			return null;
		}

		// A band that shows nothing is made beside the contents, as big as
		// the tool is now. Otherwise the tool goes after what the band
		// holds: one more row of it, or its lower half; one more column, or
		// its right half, for a band that lies flat.
		const size = flat ? height : width;
		const count = root?.type === "split" && root.dir === ( flat ? "row" : "column" ) ? root.children.filter( child => isShown( child, hidden ) ).length : 1;
		const bandRect = band ? this.#rectOf( band ) : null;

		let rect: DockRect;

		if( !bandRect ) {
			rect = sideRect( area, side, size );
		}
		else if( flat ) {
			rect = sideRect( bandRect, "right", bandRect.w / ( count + 1 ) );
		}
		else {
			rect = sideRect( bandRect, "bottom", bandRect.h / ( count + 1 ) );
		}

		// a band that is shown keeps its size
		return { rect, apply: ( ) => dockBand( layout, panel, side, band ? 0 : size ) };
	}

	/**
	 * The side of the contents a point is near, among those the band of
	 * which a tool may be docked in; the nearest one, null for none.
	 *
	 * A point beyond the side counts too: it is between the contents and
	 * the band. But it has to be along the side: over a band of another
	 * side, it is not near this one.
	 */
	#edgeOf( panel: string, area: DockRect, x: number, y: number ): DockSide {
		// true when the point is along a side: within its length, beyond it or not
		const along = ( side: DockSide ) => isFlat( side ) ? x >= area.x && x < area.x + area.w : y >= area.y && y < area.y + area.h;

		// how deep the point is from each side: 0 on it, 1 where its zone ends
		const depth = ( side: DockSide ): number => {
			switch( side ) {
				case "left": {
					return ( x - area.x ) / SIDE_BAND;
				}
				case "right": {
					return ( area.x + area.w - x ) / SIDE_BAND;
				}
				case "top": {
					return ( y - area.y ) / SIDE_BAND;
				}
				case "bottom": {
					return ( area.y + area.h - y ) / SIDE_BAND;
				}
			}
		};

		// the nearest side whose band the tool may be docked in
		let nearest: DockSide = null;

		for( const side of SIDES ) {
			if( this.#mayDock( panel, side ) && along( side ) && depth( side ) < 1 && ( nearest === null || depth( side ) < depth( nearest ) ) ) {
				nearest = side;
			}
		}

		return nearest;
	}

	/**
	 * What dropping the content that is dragged at this point of the box
	 * would do, null for nothing. It only goes with the other contents.
	 *
	 *   a side of another content       beside it
	 *   the middle of another content   one of its tabs
	 */
	#dropContent( x: number, y: number ): Drop {
		const panel = this.#drag.panel;
		const layout = this.#layout;
		const own = stackOf( layout, panel );

		// the stacks of contents that are shown
		for( const [node, box] of this.#nodes ) {
			if( node.type !== "stack" || this.#isTool( node.panels[0] ) ) {
				continue;
			}

			// the zone of the stack the point is in, if any
			const rect = this.#rectOf( box );
			const zone = dropZone( rect, x, y, SIDE_BAND );
			if( !zone ) {
				continue;
			}

			const panels = visiblePanels( node, layout.hidden );

			// its middle: one of its tabs, unless it is its own stack
			if( zone === "center" ) {
				return node === own ? null : { rect, apply: ( ) => dockMove( layout, panel, panels[0], "tab" ) };
			}

			// beside the stack it is alone in: it is already there
			if( node === own && panels.length === 1 ) {
				return null;
			}

			// half of the stack
			const half = ( zone === "left" || zone === "right" ? rect.w : rect.h ) / 2;
			return { rect: sideRect( rect, zone, half ), apply: ( ) => dockMove( layout, panel, panels[0], zone ) };
		}

		return null;
	}
}
