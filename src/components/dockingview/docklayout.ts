/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file docklayout.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * How the panels of a DockingView are laid out: docked, floating or hidden.
 *
 * There are two kinds of panels, which never mix:
 *
 *   tools      docked in a band along a side of the contents: one above
 *              the other, side by side, or as tabs of the same stack;
 *              they can also float. Which bands a tool may be in is said
 *              by the view (DockKinds.sides): the left and the right
 *              ones, unless it says otherwise.
 *   contents   what is worked on (a document, as the editors of an IDE).
 *              They share the room between the bands: side by side, one
 *              above the other, or as tabs of the same stack.
 *
 * A layout is plain data, so that it can be saved as it is:
 *
 *   left, right   the bands of the sides: a width, and a tree of tools.
 *                 They take the whole height.
 *   top, bottom   the bands above and under the contents, between those of
 *                 the sides: a height, and a tree of tools.
 *   content       the tree of the contents.
 *
 *                 In a tree, a split puts its children side by side (row)
 *                 or one above the other (column); a stack holds panels,
 *                 one tab each.
 *
 *   floats        the tools that float above the rest, with their rectangle.
 *   hidden        the panels that are closed. They keep their place, and
 *                 come back there when shown again.
 *
 * Panels are known by their id only: what they show is the business of the
 * view (dockingview.ts), which also says what may go where. No exported
 * function changes the layout it is given: those that change a layout
 * return a changed copy.
 *
 * (this file imports nothing, and knows nothing of the DOM)
 */

/** a side of a rectangle; also the name of the band docked along it */
export type DockSide = "left" | "right" | "top" | "bottom";

/** where a panel goes, relative to another one: beside it, or with it as a tab */
export type DockWhere = DockSide | "tab";

/**
 * A node of a tree that cuts its room between its children.
 *
 * `size`, here and in DockStack, is the share a child has of its split: the
 * room is divided in proportion. The sizes on screen, in pixels, are written
 * there (see the view); 0 is a share that is not known yet.
 */
export interface DockSplit {
	type: "split";
	dir: "row" | "column";		// row: the children side by side; column: one above the other
	size: number;				// its share of the split that holds it
	children: DockNode[];
}

/**
 * A node of a tree that holds panels, one tab each.
 */
export interface DockStack {
	type: "stack";
	size: number;				// its share of the split that holds it
	panels: string[];			// the ids of its panels, in the order of their tabs
	active: string;				// the id of the panel whose tab is in front
}

/** a node of a tree of panels */
export type DockNode = DockSplit | DockStack;

/**
 * The tools docked on one side: `size` is its width in pixels (its height,
 * for the band of the top or of the bottom), 0 when not known yet; `root` is
 * null when it has none.
 */
export interface DockBand {
	size: number;
	root: DockNode;
}

/**
 * A rectangle, in pixels.
 */
export interface DockRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** a floating panel; its rectangle is relative to the box that holds the layout */
export interface DockFloat extends DockRect {
	panel: string;				// its id
}

/**
 * Where every panel is (see the top of this file).
 *
 * `top` and `bottom` may be missing: a band that is missing is an empty
 * one. A layout that does not use them does not have them.
 */
export interface DockLayout {
	left: DockBand;
	right: DockBand;
	top?: DockBand;
	bottom?: DockBand;
	content: DockNode;			// the tree of the contents, null when there is none
	floats: DockFloat[];		// the floating tools, the last one above the others
	hidden: string[];			// the ids of the closed panels; they stay where they are
}

/** the panels that exist, by kind */
export interface DockKinds {
	tools: string[];			// their ids
	contents: string[];			// their ids

	/** the bands a tool may be docked in, by its id; the left and the right ones for a tool that is not there */
	sides?: Record<string, DockSide[]>;
}

/** the bands, in the order they are looked at */
const SIDES: DockSide[] = ["left", "right", "top", "bottom"];

/** where a tool may be docked when nothing says it */
const USUAL_SIDES: DockSide[] = ["left", "right"];

/**
 * A deep copy of a layout, to be changed.
 */
function copy( layout: DockLayout ): DockLayout {
	return structuredClone( layout );
}

/**
 * true for the bands of the top and of the bottom: they lie flat. Their
 * size is a height, and their tools are side by side where those of the
 * left and of the right are one above the other.
 */
export function isFlat( side: DockSide ): boolean {
	return side === "top" || side === "bottom";
}

/**
 * The bands a tool may be docked in. A list that is empty counts as none
 * given: a tool has to be somewhere when its layout is lost.
 */
export function dockSides( kinds: DockKinds, panel: string ): DockSide[] {
	// nothing said for that tool: the usual bands
	const given = kinds.sides ? kinds.sides[panel] : null;

	if( !given ) {
		return USUAL_SIDES;
	}

	// a name that is not a side is dropped
	const sides = given.filter( side => SIDES.includes( side ) );
	return sides.length ? sides : USUAL_SIDES;
}

/**
 * The stacks of a tree, from left to right and from top to bottom; none for
 * a null tree.
 */
export function stacksOf( node: DockNode ): DockStack[] {
	if( !node ) {
		return [];
	}

	return node.type === "stack" ? [node] : node.children.flatMap( child => stacksOf( child ) );
}

/**
 * Every stack of a layout: those of the bands, in the order of SIDES, then
 * those of the contents.
 */
function allStacks( layout: DockLayout ): DockStack[] {
	return [...SIDES.flatMap( side => stacksOf( layout[side]?.root ) ), ...stacksOf( layout.content )];
}

/**
 * The split that holds `node` as one of its children, searched in the tree
 * of `root`; null when `node` is that root or is not in the tree.
 */
function parentOf( root: DockNode, node: DockNode ): DockSplit {
	if( !root || root.type === "stack" ) {
		return null;
	}

	return root.children.includes( node ) ? root : root.children.map( child => parentOf( child, node ) ).find( p => !!p ) ?? null;
}

/**
 * Tidies a tree: no stack without panel, no split with a single child, no
 * split straight inside a split of the same direction; the active panel of
 * a stack is one of its panels. The tree given is changed; the one returned
 * may be another node of it, or null when nothing is left.
 */
function normalize( node: DockNode ): DockNode {
	if( !node ) {
		return null;
	}

	// a stack stays while it has panels, the active one among them
	if( node.type === "stack" ) {
		if( node.panels.length === 0 ) {
			return null;
		}

		if( !node.panels.includes( node.active ) ) {
			node.active = node.panels[0];
		}

		return node;
	}

	// a split: its children tidied, those left empty dropped, and the
	// children of a split of the same direction taken in its place
	node.children = node.children.flatMap( child => {
		const tidy = normalize( child );
		if( !tidy ) {
			return [];
		}

		return tidy.type === "split" && tidy.dir === node.dir ? tidy.children : [tidy];
	} );

	// no child left: the split goes too
	if( node.children.length === 0 ) {
		return null;
	}

	// the only child takes the place of the split, and its share
	if( node.children.length === 1 ) {
		node.children[0].size = node.size;
		return node.children[0];
	}

	return node;
}

/**
 * Tidies every tree of a layout, in place (see normalize).
 */
function tidy( layout: DockLayout ): void {
	layout.content = normalize( layout.content );

	for( const side of SIDES ) {
		const band = layout[side];
		if( band ) {
			band.root = normalize( band.root );
		}
	}
}

/**
 * Takes a panel out of where it is, docked or floating, in place; it stays
 * hidden if it was. The layout is not tidied: a stack may be left empty.
 */
function detach( layout: DockLayout, panel: string ): void {
	// A tool that was beside others, alone in its stack, takes its width
	// with it: its band gets narrower by its share of the row. In a band
	// that lies flat it is its height, and its share of the column.
	for( const side of SIDES ) {
		const band = layout[side];
		const root = band?.root;
		const across = isFlat( side ) ? "column" : "row";
		const at = root?.type === "split" && root.dir === across ? root.children.findIndex( child => child.type === "stack" && child.panels.length === 1 && child.panels[0] === panel ) : -1;

		if( root?.type === "split" && at >= 0 ) {
			const shares = sharesOf( root.children );
			band.size = Math.round( band.size * ( 1 - shares[at] / shares.reduce( ( a, b ) => a + b ) ) );
		}
	}

	// out of every stack, and out of the floats
	for( const stack of allStacks( layout ) ) {
		stack.panels = stack.panels.filter( id => id !== panel );
	}

	layout.floats = layout.floats.filter( float => float.panel !== panel );
}

/**
 * every panel of a layout: docked, floating, hidden or not
 */
export function dockPanels( layout: DockLayout ): string[] {
	return [...allStacks( layout ).flatMap( stack => stack.panels ), ...layout.floats.map( float => float.panel )];
}

/**
 * the stack a panel is docked in, null when it floats or is unknown
 */
export function stackOf( layout: DockLayout, panel: string ): DockStack {
	return allStacks( layout ).find( stack => stack.panels.includes( panel ) ) ?? null;
}

/**
 * the band a panel is docked in, null when it is a content, floats or is unknown
 */
export function bandOf( layout: DockLayout, panel: string ): DockSide {
	return SIDES.find( side => stacksOf( layout[side]?.root ).some( stack => stack.panels.includes( panel ) ) ) ?? null;
}

/**
 * the place of a floating panel, null when it does not float
 */
export function floatOf( layout: DockLayout, panel: string ): DockFloat {
	return layout.floats.find( float => float.panel === panel ) ?? null;
}

/**
 * the panels of a stack that are not hidden
 */
export function visiblePanels( stack: DockStack, hidden: string[] ): string[] {
	return stack.panels.filter( id => !hidden.includes( id ) );
}

/**
 * the panel a stack shows: its active one, or the first that is not hidden;
 * null when they all are
 */
export function shownPanel( stack: DockStack, hidden: string[] ): string {
	const visible = visiblePanels( stack, hidden );
	return visible.includes( stack.active ) ? stack.active : visible[0] ?? null;
}

/**
 * false for a stack whose panels are all hidden, for a split of such stacks,
 * and for a null tree
 */
export function isShown( node: DockNode, hidden: string[] ): boolean {
	return stacksOf( node ).some( stack => visiblePanels( stack, hidden ).length > 0 );
}

/**
 * The share of each node among those that are shown together, as numbers
 * that only mean something compared to each other. A node whose size is
 * not known gets the average of the others.
 */
export function sharesOf( nodes: DockNode[] ): number[] {
	// the average of the sizes that are known; 1 when none is: the same for all
	const known = nodes.map( node => node.size ).filter( size => size > 0 );
	const average = known.length ? known.reduce( ( a, b ) => a + b ) / known.length : 1;

	return nodes.map( node => node.size > 0 ? node.size : average );
}

/**
 * Docks a panel beside another one, or with it as a tab, in front.
 *
 * `target` is a panel of the stack that receives it. Beside it, the panel
 * takes half of its room. But a tool put on the left or on the right of
 * another one does not make it narrower: with `width`, the band gets
 * wider by that much, which is what the tool gets.
 *
 * In a band that lies flat (top, bottom) it is the other way round: a
 * tool put above or under another one makes the band higher, by `width`,
 * which is then a height.
 *
 * The layout given comes back when the target is not docked, and when the
 * panel goes beside the stack it is alone in.
 */
export function dockMove( layout: DockLayout, panel: string, target: string, where: DockWhere, width = 0 ): DockLayout {
	// the stack of the target, in the copy; a target that is not docked: nothing to do
	const result = copy( layout );
	const dest = stackOf( result, target );

	if( !dest ) {
		return layout;
	}

	// as a tab: it joins the stack, if not already in it, and comes in front
	if( where === "tab" ) {
		if( !dest.panels.includes( panel ) ) {
			detach( result, panel );
			dest.panels.push( panel );
		}

		dest.active = panel;
		tidy( result );
		return result;
	}

	// beside the stack it is alone in: nothing to do
	if( dest.panels.length === 1 && dest.panels[0] === panel ) {
		return layout;
	}

	// the band of the target, null among the contents; then the panel leaves
	// where it was (its band, if it was beside others across it, gets narrower)
	const side = bandOf( result, target );
	const band = side ? result[side] : null;

	detach( result, panel );

	// the direction of the cut, and on which side of the target the panel goes
	const dir = where === "left" || where === "right" ? "row" : "column";
	const before = where === "left" || where === "top";

	// a cut across the band, the direction in which it grows: with a width,
	// the band grows instead of the target giving half of its room
	const wider = !!band && dir === ( isFlat( side ) ? "column" : "row" ) && width > 0;

	// the panel in a stack of its own, next to the target in the tree
	const half = dest.size / 2;
	const fresh: DockStack = { type: "stack", size: wider ? width : half, panels: [panel], active: panel };
	const parent = parentOf( band ? band.root : result.content, dest );

	// the parent already cuts that way: one more child
	if( parent && parent.dir === dir ) {
		dest.size = wider ? dest.size : half;
		parent.children.splice( parent.children.indexOf( dest ) + ( before ? 0 : 1 ), 0, fresh );
	}
	else {
		// the stack is cut in two: a split takes its place, its two children share it
		const split: DockSplit = { type: "split", dir, size: dest.size, children: before ? [fresh, dest] : [dest, fresh] };

		dest.size = wider ? band.size : 0;
		fresh.size = wider ? width : 0;

		if( parent ) {
			parent.children[parent.children.indexOf( dest )] = split;
		}
		else if( band ) {
			band.root = split;
		}
		else {
			result.content = split;
		}
	}

	// the band gets wider by what the tool gets
	if( wider ) {
		band.size += width;
	}

	// the trees tidied: a stack the panel left empty goes away
	tidy( result );
	return result;
}

/**
 * Docks a tool in a band, after the tools that are already there: under
 * them on the left and on the right, on their right in a band that lies
 * flat (top, bottom). `size` is the width the band gets when it was empty;
 * its height, when it lies flat.
 */
export function dockBand( layout: DockLayout, panel: string, side: DockSide, size = 0 ): DockLayout {
	// the band, made when the layout has none (top, bottom)
	const result = copy( layout );
	const band = result[side] ??= { size: 0, root: null };

	// the tool leaves where it was: the band may be empty now
	detach( result, panel );
	tidy( result );

	// along the band: the direction its tools follow each other in
	const along = isFlat( side ) ? "row" : "column";

	// the tool in a stack of its own
	const fresh: DockStack = { type: "stack", size: 0, panels: [panel], active: panel };
	const root = band.root;

	// an empty band: the tool is all of it, as wide as asked
	if( !root ) {
		band.root = fresh;

		if( size > 0 ) {
			band.size = size;
		}
	}
	else if( root.type === "split" && root.dir === along ) {
		// as big as the others, on average
		fresh.size = sharesOf( root.children ).reduce( ( a, b ) => a + b ) / root.children.length;
		root.children.push( fresh );
	}
	else {
		// what was there and the tool share the band
		root.size = 0;
		band.root = { type: "split", dir: along, size: 0, children: [root, fresh] };
	}

	return result;
}

/**
 * Adds a content that is nowhere yet: a tab of the first stack of contents,
 * in front, or the only content when there is none.
 */
function addContent( layout: DockLayout, panel: string ): DockLayout {
	// a tab beside the first content
	const first = stacksOf( layout.content )[0];
	if( first ) {
		return dockMove( layout, panel, first.panels[0], "tab" );
	}

	// no content yet: a stack of its own
	const result = copy( layout );
	result.content = { type: "stack", size: 0, panels: [panel], active: panel };
	return result;
}

/**
 * Makes a panel float, or moves the one that already does. It comes above
 * the other floating panels.
 */
export function dockFloat( layout: DockLayout, panel: string, rect: DockRect ): DockLayout {
	const result = copy( layout );

	// out of where it was, then last of the floats: above them
	detach( result, panel );
	tidy( result );
	result.floats.push( { panel, x: rect.x, y: rect.y, w: rect.w, h: rect.h } );

	return result;
}

/**
 * Hides a panel (show false) or shows it again, where it was.
 */
export function dockShow( layout: DockLayout, panel: string, show = true ): DockLayout {
	const result = copy( layout );

	// once in the hidden panels when it hides, out of them when it shows
	result.hidden = result.hidden.filter( id => id !== panel );
	if( !show ) {
		result.hidden.push( panel );
	}

	// a panel that comes back is the one its stack shows
	const stack = stackOf( result, panel );
	if( show && stack ) {
		stack.active = panel;
	}

	return result;
}

/**
 * the tab of a panel comes in front of the others of its stack; no change
 * for a panel that is not docked
 */
export function dockActivate( layout: DockLayout, panel: string ): DockLayout {
	const result = copy( layout );
	const stack = stackOf( result, panel );

	if( stack ) {
		stack.active = panel;
	}

	return result;
}

// ### RESTORE ################################################################

/**
 * true for any object, an array included; false for null
 */
function isObject( value: unknown ): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/** a number of a saved layout: 0 when it is missing or not a size above 0 */
function sizeOf( from: Record<string, unknown>, name: string ): number {
	const value = name in from ? from[name] : 0;
	return typeof value === "number" && Number.isFinite( value ) && value > 0 ? value : 0;
}

/**
 * A layout rebuilt from something that was saved, or null when it is not a
 * layout or holds no panel. Only what is understood is kept, and only the
 * panels that are known, each once and where its kind may be: a tool in a
 * band it may be docked in, or floating; a content among the contents.
 *
 * (a field is read only once it is known to be there: what was saved may be
 * a state of x4, which reports the reading of a missing property)
 */
function sanitize( saved: unknown, kinds: DockKinds ): DockLayout {
	if( !isObject( saved ) ) {
		return null;
	}

	// the panels kept so far: a panel met again later is dropped
	const seen = new Set<string>( );

	/**
	 * A filter that keeps the ids of `among` not kept yet, and notes them
	 * as kept.
	 */
	const known = ( among: string[] ) => ( id: unknown ): id is string => {
		if( typeof id !== "string" || !among.includes( id ) || seen.has( id ) ) {
			return false;
		}

		seen.add( id );
		return true;
	};

	/**
	 * A stack rebuilt from a saved one, with the panels of `among` it holds;
	 * null when none is left. Its active panel is the saved one if kept,
	 * otherwise the first.
	 */
	const stack = ( from: unknown, among: string[] ): DockStack => {
		if( !isObject( from ) || !( "panels" in from ) || !Array.isArray( from.panels ) ) {
			return null;
		}

		// the panels of `among` not kept yet, and which one is in front
		const ids = [...from.panels].filter( known( among ) );
		const active = "active" in from && ids.includes( from.active as string ) ? from.active as string : ids[0];

		return ids.length ? { type: "stack", size: sizeOf( from, "size" ), panels: ids, active } : null;
	};

	/**
	 * A tree rebuilt from a saved one, with the panels of `among` it holds;
	 * null when it is not a node. It is not tidied: a split may be left
	 * with one child or none.
	 */
	const node = ( from: unknown, among: string[] ): DockNode => {
		if( !isObject( from ) || !( "type" in from ) ) {
			return null;
		}

		if( from.type === "stack" ) {
			return stack( from, among );
		}

		// a split keeps the children that are nodes; a row unless it says column
		if( from.type === "split" && "children" in from && Array.isArray( from.children ) ) {
			const children = [...from.children].map( child => node( child, among ) ).filter( child => !!child );
			const dir = "dir" in from && from.dir === "column" ? "column" : "row";

			return { type: "split", dir, size: sizeOf( from, "size" ), children };
		}

		return null;
	};

	/**
	 * A band rebuilt from a saved one, its tree tidied; an empty band when
	 * it is missing. It only keeps the tools that may be docked in it.
	 */
	const band = ( name: DockSide ): DockBand => {
		const from = name in saved ? saved[name] : null;
		if( !isObject( from ) ) {
			return { size: 0, root: null };
		}

		const allowed = kinds.tools.filter( id => dockSides( kinds, id ).includes( name ) );
		return { size: sizeOf( from, "size" ), root: normalize( "root" in from ? node( from.root, allowed ) : null ) };
	};

	// the bands first, in the order of SIDES, then the contents: a panel
	// saved twice stays where it is met first
	const left = band( "left" );
	const right = band( "right" );
	const top = band( "top" );
	const bottom = band( "bottom" );
	const content = normalize( "content" in saved ? node( saved.content, kinds.contents ) : null );

	// then the floats, tools only, with their rectangle
	const floats: DockFloat[] = [];
	const hidden: string[] = [];
	const floating = known( kinds.tools );

	if( "floats" in saved && Array.isArray( saved.floats ) ) {
		for( const float of [...saved.floats] ) {
			if( isObject( float ) && "panel" in float && floating( float.panel ) ) {
				floats.push( { panel: float.panel, x: sizeOf( float, "x" ), y: sizeOf( float, "y" ), w: sizeOf( float, "w" ), h: sizeOf( float, "h" ) } );
			}
		}
	}

	// the hidden panels, among those kept, each once
	if( "hidden" in saved && Array.isArray( saved.hidden ) ) {
		for( const id of [...saved.hidden] ) {
			if( typeof id === "string" && seen.has( id ) && !hidden.includes( id ) ) {
				hidden.push( id );
			}
		}
	}

	// nothing in it that is known: not worth more than no layout at all
	if( seen.size === 0 ) {
		return null;
	}

	// the bands of the top and of the bottom are only there when they hold
	// something: a layout that does not use them is as it always was
	const layout: DockLayout = { left, right, content, floats, hidden };

	if( top.root ) {
		layout.top = top;
	}

	if( bottom.root ) {
		layout.bottom = bottom;
	}

	return layout;
}

/**
 * The layout to start with: the one that was saved if it can be used,
 * otherwise the default one.
 *
 * `kinds` are the panels that exist today. A saved layout may be older
 * than the application: the panels it does not know are added, those that
 * are gone are dropped. So is a tool that is in a band it may not be docked
 * in anymore, and it is added again. A tool is added at the end of the band
 * where the default layout has it, or floating where it floats there; a
 * content as a tab of the first contents. Each is hidden when the default
 * layout hides it.
 */
export function dockRestore( saved: unknown, kinds: DockKinds, defaults: DockLayout ): DockLayout {
	// the default layout, checked as a saved one; an empty one when nothing in it can be used
	const usual = sanitize( defaults, kinds ) ?? { left: { size: 0, root: null }, right: { size: 0, root: null }, content: null, floats: [], hidden: [] };
	let layout = sanitize( saved, kinds ) ?? usual;

	// every panel that is not in it yet is added, the contents first
	for( const panel of [...kinds.contents, ...kinds.tools] ) {
		if( dockPanels( layout ).includes( panel ) ) {
			continue;
		}

		// where the default layout has it; otherwise on the right if it may, or in the first band it may be in
		const allowed = dockSides( kinds, panel );
		const float = floatOf( usual, panel );
		const side = bandOf( usual, panel ) ?? ( allowed.includes( "right" ) ? "right" : allowed[0] );

		// a content among the contents; a tool that floats in the default layout floats as there
		if( kinds.contents.includes( panel ) ) {
			layout = addContent( layout, panel );
		}
		else if( float ) {
			layout = dockFloat( layout, panel, float );
		}
		else {
			// as wide as the default layout has that band, when it has it
			const band = usual[side];
			layout = dockBand( layout, panel, side, band ? band.size : 0 );
		}

		// hidden when the default layout hides it
		if( usual.hidden.includes( panel ) ) {
			layout = dockShow( layout, panel, false );
		}
	}

	return layout;
}

// ### GEOMETRY ###############################################################

/**
 * Where a point falls in a rectangle: near one of its sides, in a band of
 * `band` pixels (a third of the rectangle at most), or in its "center".
 * null when it is outside.
 */
export function dropZone( rect: DockRect, x: number, y: number, band: number ): DockSide | "center" {
	if( x < rect.x || y < rect.y || x >= rect.x + rect.w || y >= rect.y + rect.h ) {
		return null;
	}

	// the depth of the bands, a third of the rectangle at most
	const bandX = Math.min( band, rect.w / 3 );
	const bandY = Math.min( band, rect.h / 3 );

	// how deep the point is in each band: 0 on the side, 1 where the band ends
	const depths: [DockSide, number][] = [
		["left", ( x - rect.x ) / bandX],
		["right", ( rect.x + rect.w - x ) / bandX],
		["top", ( y - rect.y ) / bandY],
		["bottom", ( rect.y + rect.h - y ) / bandY],
	];

	// the side whose band it is the least deep in; in none: the center
	const [side, depth] = depths.reduce( ( a, b ) => b[1] < a[1] ? b : a );
	return depth < 1 ? side : "center";
}

/**
 * the part of a rectangle a panel takes when it is docked on one of its
 * sides; `size` is its width, or its height on the top or the bottom
 */
export function sideRect( rect: DockRect, side: DockSide, size: number ): DockRect {
	switch( side ) {
		case "left": {
			return { x: rect.x, y: rect.y, w: size, h: rect.h };
		}
		case "right": {
			return { x: rect.x + rect.w - size, y: rect.y, w: size, h: rect.h };
		}
		case "top": {
			return { x: rect.x, y: rect.y, w: rect.w, h: size };
		}
		case "bottom": {
			return { x: rect.x, y: rect.y + rect.h - size, w: rect.w, h: size };
		}
	}
}

/**
 * A rectangle brought back inside another one, as far as needed for its
 * top-left part to stay there: `keep` pixels of it, so that a floating
 * panel can always be caught by its title. Its size does not change.
 */
export function keepInside( rect: DockRect, within: DockRect, keep: number ): DockRect {
	const x = Math.max( within.x, Math.min( rect.x, within.x + within.w - keep ) );
	const y = Math.max( within.y, Math.min( rect.y, within.y + within.h - keep ) );

	return { x, y, w: rect.w, h: rect.h };
}
