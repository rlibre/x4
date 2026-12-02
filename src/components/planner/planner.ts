/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file planner.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps, EvClick, EvContextMenu, EvDblClick, EvSelectionChange } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { _tr } from '../../core/core_i18n';
import { isMac } from '../../core/core_shortcuts';
import { SvgBuilder, SvgComponent, SvgPath } from '../../core/core_svg';
import { clamp, date_add_days, date_clone, date_format, date_hash, date_week_start, formatIntlDate } from '../../core/core_tools';
import { Icon } from '../icon/icon';
import icons from '../assets/icons';

import "./planner.module.scss";

export type PlannerID = string | number;
export type PlannerView = "day" | "week" | "month";

export interface PlannerEvent {
	id: PlannerID;					// unique among the events: the selection is kept by it
	title: string;
	start: Date;
	end?: Date;						// a date without hours is a whole day: end is its last day, included; else the time it ends. none: the day of start, or an hour after it
	text?: string;					// under the title, on as many lines as it has room for
	color?: string;					// a CSS colour for its border, its icon and a tint of its background; none: the accent of the theme
	icon?: string;					// on the right of its title, in its colour (as Icon: an svg)
	tooltip?: string;				// as html (see initTooltips)
	cls?: string;					// on each part of it: in each day, in the band, in the month
	data?: any;						// the application's own: the planner does not read it
}

export interface EvPlannerChange extends ComponentEvent {
	readonly event: PlannerEvent;	// as it was: the new dates are written in it after the event, unless ev.preventDefault( )
	readonly start: Date;			// the new start
	readonly end: Date;				// as PlannerEvent.end
}

export interface EvPlannerSelect extends ComponentEvent {
	readonly start: Date;			// as an event: whole days have no hours, end is the last one
	readonly end: Date;
}

export interface EvPlannerView extends ComponentEvent {
	readonly view: PlannerView;		// the view taken
	readonly date: Date;			// the day shown, at midnight
}

export interface PlannerEvents extends ComponentEvents {
	click: EvClick;					// context: the event
	dblClick: EvDblClick;			// context: the event
	contextMenu: EvContextMenu;		// context: the event
	selectionChange: EvSelectionChange;
	change: EvPlannerChange;		// an event moved, or one of its ends
	copy: EvPlannerChange;			// an event copied (ctrl, option on a Mac): nothing is written, the application adds it
	select: EvPlannerSelect;		// a range of time or of days, to create an event
	viewChange: EvPlannerView;		// the planner took another view: a day of the month opened
}

export interface PlannerProps extends Omit<ComponentProps,"content"> {
	events?: PlannerEvent[];
	view?: PlannerView;				// "week" by default
	date?: Date;					// a day shown; today by default
	workDays?: number[];			// as Date.getDay( ): monday to friday by default
	workHours?: [number, number];	// in minutes from midnight: 8:00 to 18:00 by default
	showOffDays?: boolean;			// the other days, narrower: true by default; false: the working days alone
	showOffHours?: boolean;			// the other hours, above and under the working ones, reached by the scroll: true by default; false: the working hours alone
	band?: boolean;					// the events of whole days in a band under the days: true by default; false: in the working hours of their days
	showSubGrid?: boolean;			// the lines of the steps between the hours: false by default
	step?: number;					// the precision of the pointer, in minutes: 15 by default
	readonly?: boolean;				// nothing is created, moved, stretched nor copied; the events are still clicked, the view moved
	click?: EventCallback<EvClick>;
	dblClick?: EventCallback<EvDblClick>;
	contextMenu?: EventCallback<EvContextMenu>;
	selectionChange?: EventCallback<EvSelectionChange>;
	change?: EventCallback<EvPlannerChange>;
	copy?: EventCallback<EvPlannerChange>;
	select?: EventCallback<EvPlannerSelect>;
	viewChange?: EventCallback<EvPlannerView>;
}

// an event on the planner: [start, end[, whole days from the midnight of the first one to the one after the last
interface PlannerItem {
	event: PlannerEvent;
	start: Date;
	end: Date;
	allDay: boolean;				// whole days: start and end at midnight
}

// a day of the week, its place
interface PlannerColumn {
	date: Date;						// at midnight
	work: boolean;					// a working day
	x: number;						// its left in the canvas and in the band, in px
	w: number;						// its width, in px
}

// the part of an event with hours on a day, in minutes from midnight
interface PlannerSegment {
	item: PlannerItem;
	from: number;
	to: number;						// 24:00 when it goes on after the day
	first: boolean;					// the day it starts
	last: boolean;					// the day it ends
}

// an event of whole days in the band: its columns, its line
interface PlannerBar {
	item: PlannerItem;
	c0: number;						// its first column
	c1: number;						// its last column, included
	lane: number;					// its line in the band, from 0
}

// a day of the month
interface PlannerDay {
	date: Date;						// at midnight
	cell: Component;				// the day in the grid of the month
	list: Component;				// its events
	more: Component;				// the "+n" of its events not shown
}

// a point of the planner: the day, and the minutes in the canvas
interface PlannerPoint {
	day: Date;						// at midnight
	t: number;						// 0 out of the canvas
}

// a press of the pointer, then its drag, until it is released
interface PlannerDrag {
	area: "canvas" | "band" | "month";	// where the pointer went down
	kind: "select" | "move" | "start" | "end";	// a range, the event, or one of its ends
	pointer: number;				// its id, captured once it is a drag
	x: number;						// where the pointer went down, in the window
	y: number;
	moved: boolean;					// the pointer went 4px away: a drag, not a click
	copy: boolean;					// the key of the copy is down
	item: PlannerItem;				// move, start, end
	block: Component;				// the part of it under the pointer: stretched by one of its ends
	blocks: Component[];			// all its parts: faded while it is moved, not copied
	ghost: Component;				// where it goes, while it is moved
	day: Date;						// the day under the pointer at the start
	t0: number;						// canvas: the minutes under the pointer at the start
	preview: { start: Date, end: Date };	// the event where it goes
}

// the range selected, [start, end[: on a day of the canvas, or days of the band or of the month
interface PlannerRange {
	area: PlannerDrag["area"];		// where it was selected
	start: Date;
	end: Date;
}

const DAY = 86400000;				// in ms
const DAY_MINUTES = 24 * 60;
const GUTTER = 52;					// the hours, on the left
const MIN_STEP_PX = 10;				// a step of the working hours, at least
const HOURS_MARGIN = 12;			// shown above and under the working hours: their first and last hours can be read
const OFF_DAY_WEIGHT = 0.35;		// the width of a day off in the week, a working day being 1
const OFF_DAY_WEIGHT_MONTH = 0.5;	// the same, in the month
const FREE_STRIP = 14;				// on the right of a day: a press there selects, even over an event
const SMALL_EVENT = 40;				// under this height, an event is on one line
const EVENT_GAP = 2;				// between an event and the next one, from top to bottom
const GHOST_SHIFT = 16;				// the ghost of an event alone in its day: not on the event alone in the other one
const BAND_LINE = 22;				// a line of the band of the whole days
const MONTH_LINE = 20;				// a line of a day of the month, its gap included (scss)
const SCROLL_EDGE = 24;				// a drag that near the top or the bottom of the body scrolls it
const SCROLL_STEP = 8;				// by so many px every 20ms

// the days of the week from monday, as Date.getDay( ) numbers them
const WEEK = [ 1, 2, 3, 4, 5, 6, 0 ];

/**
 * True when a date is not at midnight; a date at midnight is a whole day.
 */
function hasTime( date: Date ) {
	return date.getHours( )!=0 || date.getMinutes( )!=0;
}

/**
 * The midnight that starts the day of a date.
 */
function dayOf( date: Date ) {
	return new Date( date.getFullYear( ), date.getMonth( ), date.getDate( ) );
}

/**
 * The time of a date, in minutes from midnight.
 */
function minutesOf( date: Date ) {
	return date.getHours( ) * 60 + date.getMinutes( );
}

/**
 * The date at a time of a day, in minutes from midnight; 24:00: the midnight after it.
 */
function atMinutes( day: Date, minutes: number ) {
	return new Date( day.getFullYear( ), day.getMonth( ), day.getDate( ), 0, minutes );
}

/**
 * The count of days from a midnight to another one (a day of summer time counts as one).
 */
function daysBetween( from: Date, to: Date ) {
	return Math.round( ( to.getTime( ) - from.getTime( ) ) / DAY );
}

/**
 * The time of a date as text: the hour on 24 hours, the minutes on 2 digits.
 */
function timeText( date: Date ) {
	return formatIntlDate( date, "h:I" );
}

/**
 * Measures an event on the planner: [start, end[.
 */
function measure( event: PlannerEvent ): PlannerItem {
	const start = event.start;

	// whole days: from the midnight of the first one to the midnight after the last one; without
	// an end, or with one before the start, the day of the start alone
	if( !hasTime( start ) && ( !event.end || !hasTime( event.end ) ) ) {
		const last = event.end && event.end.getTime( ) > start.getTime( ) ? event.end : start;
		return { event, start: dayOf( start ), end: date_add_days( dayOf( last ), 1 ), allDay: true };
	}

	// with hours: to the time it ends; without an end, one hour; an end before the start, no length
	const end = event.end ?? new Date( start.getTime( ) + 3600000 );
	return { event, start, end: end.getTime( ) > start.getTime( ) ? end : start, allDay: false };
}

/**
 * The end of an event from [start, end[, as PlannerEvent.end: the day before for whole days (their
 * last one), else that time.
 */
function endOf( start: Date, end: Date ) {
	return !hasTime( start ) && !hasTime( end ) ? date_add_days( end, -1 ) : end;
}

/**
 * Places the segments of a day in lanes: the lane of each segment in its group of segments that
 * overlap, and the count of lanes of that group, which share the width of their day.
 * segments: sorted by start.
 */
function layoutLanes( segments: PlannerSegment[] ) {
	const result: { segment: PlannerSegment, lane: number, lanes: number }[] = [];

	// the group being built: its segments, the end of the last segment of each of its lanes, its end
	let group: typeof result = [];
	let ends: number[] = [];
	let groupEnd = -1;

	// a group closed: all its segments take its count of lanes
	const close = ( ) => {
		group.forEach( r => r.lanes = ends.length );
		result.push( ...group );
		group = [];
		ends = [];
	};

	segments.forEach( segment => {
		// a segment that starts after the end of the group starts another one
		if( segment.from >= groupEnd ) {
			close( );
		}

		// the first lane free at its start, else a new lane
		let lane = ends.findIndex( end => end <= segment.from );
		if( lane < 0 ) {
			lane = ends.length;
			ends.push( segment.to );
		}
		else {
			ends[lane] = segment.to;
		}

		// in the group, which ends with the latest of its segments
		group.push( { segment, lane, lanes: 0 } );
		groupEnd = Math.max( groupEnd, segment.to );
	} );

	// the last group
	close( );
	return result;
}

/**
 * Finds the first and the last index of the dates from a day to another, [from, to[; null: none
 * of them.
 */
function indicesOf( dates: Date[], from: Date, to: Date ): [ number, number ] {
	let first = -1;
	let last = -1;

	dates.forEach( ( date, i ) => {
		if( date.getTime( ) >= from.getTime( ) && date.getTime( ) < to.getTime( ) ) {
			if( first < 0 ) {
				first = i;
			}

			last = i;
		}
	} );

	return first < 0 ? null : [ first, last ];
}

/**
 * True when the key that makes a drag a copy is down: option on a Mac, where ctrl+click is the
 * right click; ctrl elsewhere.
 */
function isCopyKey( ev: MouseEvent ) {
	return isMac ? ev.altKey : ev.ctrlKey;
}

/**
 * Not in `x4js`: import it from `"x4js/planner"`.
 *
 * Events on a calendar, by day, by week or by month.
 *
 * In a day or a week, the days are in columns, the hours from top to bottom: the working hours
 * fill the height of the view, the others above and under them are reached by the scroll, or not
 * shown (showOffHours); the days
 * off are narrower, or not shown (showOffDays). The events of whole days are in a band under the
 * days, or in the working hours of their days (band). The lines of the steps between the hours
 * can be shown (showSubGrid).
 *
 * With the pointer: a drag on an empty place selects a range (`select`: the application creates
 * the event); the strip on the right of a day, or shift, select over the events too. A drag moves
 * an event, or one of its ends (`change`); ctrl (option on a Mac) copies it (`copy`). In the month,
 * a double click on a day, or its "+n", opens its week.
 *
 * Read only (readonly, setReadOnly): nothing is created, moved, stretched nor copied. Disabled
 * (disabled, enable( false )): nothing, faded as a Box (--box-disabled-opacity).
 *
 * A date without hours is a whole day: `end` is the last day of the event, included.
 *
 * @cssvar
 * ```
 * --planner-background
 * --planner-border
 * --planner-border-focus
 * --planner-header-color
 * --planner-day-color
 * --planner-off-color
 * --planner-today-background
 * --planner-today-color
 * --planner-today-column
 * --planner-off-background
 * --planner-line-color
 * --planner-step-color
 * --planner-hour-line-color
 * --planner-hour-color
 * --planner-hour-color-work
 * --planner-edge-background
 * --planner-edge-color
 * --planner-edge-shadow
 * --planner-edge-opacity
 * --planner-now-color
 * --planner-now-tag
 * --planner-now-text
 * --planner-event-background
 * --planner-event-color
 * --planner-event-tint
 * --planner-event-radius
 * --planner-event-title
 * --planner-event-text
 * --planner-event-selected
 * --planner-range-background
 * --planner-range-border
 * --planner-out-color
 * --planner-more-color
 * ```
 */

export class Planner extends Component<PlannerProps, PlannerEvents> {
	static classPrefix = "x4";

	#events: PlannerEvent[];		// as the application gave them
	#items: PlannerItem[] = [];		// the events measured: [start, end[
	#view: PlannerView;				// day, week or month
	#date: Date;					// a day shown, at midnight
	#workDays: number[];			// as Date.getDay( )
	#workHours: [number, number];	// in minutes from midnight
	#offDays: boolean;				// the days off shown
	#offHours: boolean;				// the hours out of the working ones shown
	#bandShown: boolean;			// the events of whole days in the band
	#readonly: boolean;				// nothing is created, moved, stretched nor copied
	#step: number;					// the precision of the pointer, in minutes

	#columns: PlannerColumn[] = [];	// the days shown in a day or a week, their place
	#monthDays: PlannerDay[] = [];	// the days shown in the month
	#blocks: Component[] = [];		// the events drawn: in the days, in the band, in the month
	#hourPx = 40;					// the height of a working hour
	#scrolled = false;				// the first layout shows the start of the working hours
	#selection: PlannerID;			// the id of the event selected; undefined: none
	#drag: PlannerDrag;				// from the pointer down to its release; null: none
	#range: PlannerRange;			// the range selected; null: none
	#scrollDir = 0;					// a drag near the top (-1) or the bottom (1) of the body: it scrolls
	#scrollEv: PointerEvent;		// the last move of that drag
	#parts: { col: PlannerColumn, top: number, bottom: number }[] = [];	// the events in the days: where they are

	#head: Component;				// the names and the numbers of the days, over their columns
	#band: Component;				// the events of whole days, under the days
	#bandRange: Component;			// the range of days selected in the band
	#body: Component;				// scrolls the hours
	#canvas: Component;				// the hours of the days shown, from top to bottom
	#grid: SvgComponent;			// behind the events: the days off, today, the lines
	#hours: Component;				// the hours on the left
	#layer: Component;				// the events in the days
	#marks: Component;				// the range selected in a day, its times
	#now: Component;				// the line of now: on the days before today
	#nowToday: Component;			// on today, paler
	#nowAfter: Component;			// on the days after it
	#nowTime: Component;			// the time of now, in the hours on the left
	#edges: Component;				// the marks of the events out of the view
	#month: Component;				// the view of the month
	#names: Component;				// the names of the days, over the month
	#cells: Component;				// the days of the month

	/**
	 * Builds the planner, the day, the week and the month, and draws the view of the props.
	 */
	constructor( props: PlannerProps ) {
		super( props );

		// the props, or their defaults
		this.#events = props.events ?? [];
		this.#view = props.view ?? "week";
		this.#date = dayOf( props.date ?? new Date( ) );
		this.#workDays = props.workDays ?? [ 1, 2, 3, 4, 5 ];
		this.#workHours = props.workHours ?? [ 8 * 60, 18 * 60 ];
		this.#offDays = props.showOffDays ?? true;
		this.#offHours = props.showOffHours ?? true;
		this.#bandShown = props.band ?? true;
		this.#step = props.step ?? 15;

		// focusable, for its keys; read only and the lines of the steps: classes of the stylesheet
		this.setAttribute( "tabindex", 0 );
		this.#readonly = !!props.readonly;
		this.setClass( "readonly", this.#readonly );
		this.setClass( "nosubgrid", !props.showSubGrid );

		// the range of days of the band: put back in the band each time it is drawn
		this.#bandRange = new Component( { cls: "range" } );

		// a day or a week: the days, the band, the hours in their scroll; and the month
		this.setContent( [
			this.#head = new Component( { cls: "head" } ),
			this.#band = new Component( { cls: "band" } ),
			this.#body = new Component( { cls: "body", content:
				this.#canvas = new Component( { cls: "canvas", content: [
					this.#grid = new SvgComponent( { cls: "grid" } ),
					this.#hours = new Component( { cls: "hours" } ),
					this.#layer = new Component( { cls: "layer" } ),
					this.#marks = new Component( { cls: "marks" } ),
					this.#now = new Component( { cls: "now" } ),
					this.#nowToday = new Component( { cls: "now today" } ),
					this.#nowAfter = new Component( { cls: "now" } ),
					this.#nowTime = new Component( { cls: "now-time" } ),
					this.#edges = new Component( { cls: "edges" } ),
				] } ),
			} ),
			this.#month = new Component( { cls: "month", content: [
				this.#names = new Component( { cls: "names" } ),
				this.#cells = new Component( { cls: "cells" } ),
			] } ),
		] );

		// the callbacks of the props, on their events
		this.mapPropEvents( props, "click", "dblClick", "contextMenu", "selectionChange", "change", "copy", "select", "viewChange" );

		// the double click, the menu, the keys; a resize lays it out again, a scroll of the hours
		// counts again the events out of the view
		this.addDOMEvent( "dblclick", ( ev ) => this.#onDblClick( ev ) );
		this.addDOMEvent( "contextmenu", ( ev ) => this.#onContextMenu( ev ) );
		this.addDOMEvent( "keydown", ( ev ) => this.#onKey( ev ) );
		this.addDOMEvent( "resized", ( ) => this.#onResize( ) );
		this.#body.addDOMEvent( "scroll", ( ) => this.#renderEdges( ) );

		// the clicks and the drags
		this.addDOMEvent( "pointerdown", ( ev ) => this.#onPointerDown( ev ) );
		this.addDOMEvent( "pointermove", ( ev ) => this.#onPointerMove( ev ) );
		this.addDOMEvent( "pointerup", ( ev ) => this.#onPointerUp( ev ) );
		this.addDOMEvent( "pointercancel", ( ) => this.#onPointerCancel( ) );
		this.addDOMEvent( "lostpointercapture", ( ) => this.#onPointerCancel( ) );

		// the line of now follows the time
		this.setInterval( "now", 60 * 1000, ( ) => this.#placeNow( ) );

		this.#render( );
	}

	/**
	 * Replaces the events and draws them again; the event selected, when it is not in them any
	 * more: none, without selectionChange.
	 */
	setEvents( events: PlannerEvent[] ) {
		this.#events = events;
		this.#range = null;

		// the selection stays while its event does
		if( !events.some( event => event.id===this.#selection ) ) {
			this.#selection = undefined;
		}

		this.#render( );
	}

	/**
	 * Shows the day, the week or the month of the date shown; no viewChange.
	 */
	setView( view: PlannerView ) {
		this.#view = view;
		this.#range = null;
		this.#render( );
	}

	/**
	 * The view shown: day, week or month.
	 */
	getView( ): PlannerView {
		return this.#view;
	}

	/**
	 * Read only: nothing is created, moved, stretched nor copied; the events are still clicked,
	 * the view moved.
	 */
	setReadOnly( ro: boolean ) {
		this.#readonly = ro;
		this.setClass( "readonly", ro );
		this.#renderItems( );		// their ends to drag
	}

	/**
	 * Shows the events of whole days in a band under the days; false: in the working hours of
	 * their days.
	 */
	setBand( band: boolean ) {
		this.#bandShown = band;
		this.#range = null;
		this.#render( );
	}

	/**
	 * Shows the days off, narrower; false: the working days alone.
	 */
	setShowOffDays( show: boolean ) {
		this.#offDays = show;
		this.#range = null;
		this.#render( );
	}

	/**
	 * Shows the lines of the steps between the hours; false: the lines of the hours alone.
	 */
	setShowSubGrid( show: boolean ) {
		this.setClass( "nosubgrid", !show );
	}

	/**
	 * Sets the precision of the pointer, in minutes; its lines in the working hours are 10px apart
	 * at least.
	 */
	setStep( step: number ) {
		this.#step = step;
		this.#range = null;
		this.#render( );
	}

	/**
	 * Shows the hours out of the working ones, reached by the scroll; false: the working hours
	 * alone. The view goes back to the start of the working hours.
	 */
	setShowOffHours( show: boolean ) {
		this.#offHours = show;
		this.#scrolled = false;
		this.#range = null;
		this.#render( );
	}

	/**
	 * Shows a day: its day, its week or its month, as the view.
	 */
	setDate( date: Date ) {
		this.#date = dayOf( date );
		this.#range = null;
		this.#render( );
	}

	/**
	 * The day shown, at midnight: a copy.
	 */
	getDate( ): Date {
		return date_clone( this.#date );
	}

	/**
	 * Shows the day, the week or the month after.
	 */
	next( ) {
		this.#moveBy( 1 );
	}

	/**
	 * Shows the day, the week or the month before.
	 */
	prev( ) {
		this.#moveBy( -1 );
	}

	/**
	 * The first and the last day of the view, at midnight: the day, its whole week (its days off
	 * too), or the days of its month (not those of the weeks around it).
	 */
	getRange( ): { start: Date, end: Date } {
		const date = this.#date;

		switch( this.#view ) {
			case "day": {
				return { start: date_clone( date ), end: date_clone( date ) };
			}

			case "week": {
				const start = date_week_start( date );
				return { start, end: date_add_days( start, 6 ) };
			}

			default: {
				return { start: new Date( date.getFullYear( ), date.getMonth( ), 1 ), end: new Date( date.getFullYear( ), date.getMonth( ) + 1, 0 ) };
			}
		}
	}

	/**
	 * Selects an event, without selectionChange; null, or an id not in the events: none.
	 */
	selectEvent( id: PlannerID ) {
		const item = this.#items.find( item => item.event.id===id );
		this.#select( item ?? null, false );
	}

	/**
	 * The id of the event selected; undefined: none.
	 */
	getSelection( ): PlannerID {
		return this.#selection;
	}

	/**
	 * Shows the day, the week or the month n before (n < 0) or after.
	 */
	#moveBy( n: number ) {
		const date = this.#date;

		switch( this.#view ) {
			case "day": {
				// the days off not shown: the working day before or after
				let day = date_add_days( date, n );

				while( !this.#offDays && this.#workDays.length && !this.#isWorkDay( day ) ) {
					day = date_add_days( day, n );
				}

				this.setDate( day );
				break;
			}

			case "week": {
				// the same day of the week, n weeks away
				this.setDate( date_add_days( date, 7 * n ) );
				break;
			}
			case "month": {
				// the first day of the month, n months away
				this.setDate( new Date( date.getFullYear( ), date.getMonth( ) + n, 1 ) );
				break;
			}
		}
	}

	// ### RENDER ###############################################################################

	/**
	 * Measures the events and draws the view: the month, or a day or a week.
	 */
	#render( ) {
		// the events with a start, measured; the view, a class of the stylesheet
		this.#items = this.#events.filter( event => !!event.start ).map( measure );
		this.setClass( "month", this.#view=="month" );
		this.setClass( "day-view", this.#view=="day" );

		if( this.#view=="month" ) {
			this.#renderMonth( );
		}
		else {
			this.#renderWeek( );
		}
	}

	/**
	 * Lays out and draws a day or a week: the days in columns (the days off too, or not), the
	 * hours from top to bottom: the working hours fill what remains of the height, the others as
	 * high (or not shown), a step never smaller than MIN_STEP_PX.
	 */
	#renderWeek( ) {
		// the days of the view: the day, or its week
		const day = this.#view=="day";
		const first = day ? this.#date : date_week_start( this.#date );
		let dates: Date[] = [];

		for( let i = 0; i < ( day ? 1 : 7 ); i++ ) {
			dates.push( date_add_days( first, i ) );
		}

		// in a week, the days off not shown: the working days alone, when there are some
		if( !day && !this.#offDays && this.#workDays.length ) {
			dates = dates.filter( date => this.#isWorkDay( date ) );
		}

		// the band first: its height is taken from the one of the body
		this.#band.show( this.#bandShown );
		if( this.#bandShown ) {
			this.#setBandHeight( this.#layoutBars( this.#items, dates ) );
		}

		// the height left to the hours, under the band
		const height = this.#body.dom.clientHeight;
		if( !height ) {
			return;		// not shown yet: the resize will come
		}

		// the time at the top of the view: it stays there when the height of an hour changes (a resize)
		const top = this.#scrolled ? this.#tOf( this.#body.dom.scrollTop ) : 0;

		// the working hours fill the height, but for a margin above and under them where their first
		// and last hours can be read; the others, as high, above and under them: the scroll reaches them
		const [ workStart, workEnd ] = this.#workHours;
		const margin = this.#offHours ? HOURS_MARGIN * 2 : 0;
		this.#hourPx = Math.max( MIN_STEP_PX * 60 / this.#step, ( height - 1 - margin ) / ( ( workEnd - workStart ) / 60 ) );

		// the canvas as high as the hours shown
		const total = Math.ceil( this.#yOf( DAY_MINUTES ) );
		this.#canvas.setStyle( { height: total } );

		// the width of the body without its scroll bar, shared by the days: a day off weighs less
		// (but in a day alone)
		const width = this.#body.dom.clientWidth - GUTTER;
		const weights = dates.map( date => dates.length > 1 && !this.#isWorkDay( date ) ? OFF_DAY_WEIGHT : 1 );
		const sum = weights.reduce( ( a, b ) => a + b, 0 );

		// the columns side by side, on the right of the hours
		let x = GUTTER;
		this.#columns = dates.map( ( date, i ) => {
			const w = width * weights[i] / sum;
			const col = { date, work: this.#isWorkDay( date ), x, w };
			x += w;
			return col;
		} );

		// everything drawn in them
		this.#renderHead( );
		this.#renderGrid( x, total );
		this.#renderHours( );
		this.#renderItems( );
		this.#placeNow( );

		// the first time, the start of the working hours at the top of the view, under the margin;
		// then the time that was there
		if( !this.#scrolled ) {
			this.#scrolled = true;
			this.#body.dom.scrollTop = this.#yOf( workStart ) - HOURS_MARGIN;
		}
		else {
			this.#body.dom.scrollTop = this.#yOf( top );
		}
	}

	/**
	 * Draws the days over their columns: the name of the day, its number under it; today and the
	 * days off marked.
	 */
	#renderHead( ) {
		const today = date_hash( new Date( ) );

		this.#head.setContent( this.#columns.map( col => {
			const cell = new Component( { cls: "day", style: { left: col.x, width: col.w }, content: [
				new Component( { cls: "name", content: date_format( col.date, { weekday: "short" } ) } ),
				new Component( { cls: "num", content: "" + col.date.getDate( ) } ),
			] } );
			cell.setClass( "off", !col.work );
			cell.setClass( "today", date_hash( col.date )==today );
			return cell;
		} ) );
	}

	/**
	 * Draws the grid behind the events, a path for each: the days off and the hours out of the
	 * working ones, today, the steps, the lines between the days and of the hours off, the lines
	 * of the working hours. width: the right of the last column; height: the canvas, in px.
	 */
	#renderGrid( width: number, height: number ) {
		// a path for each kind, a class of the stylesheet
		const svg = new SvgBuilder( );
		const off = svg.path( ).addClass( "off" );
		const today = svg.path( ).addClass( "today" );
		const steps = svg.path( ).addClass( "step" );
		const lines = svg.path( ).addClass( "line" );
		const hours = svg.path( ).addClass( "hour" );
		const [ workStart, workEnd ] = this.#workHours;
		const [ shownStart, shownEnd ] = this.#hoursShown( );

		// a rectangle added to a path
		const rect = ( path: SvgPath, x1: number, y1: number, x2: number, y2: number ) => {
			path.moveTo( x1, y1 ).lineTo( x2, y1 ).lineTo( x2, y2 ).lineTo( x1, y2 ).closePath( );
		};

		// the hours out of the working ones, above and under them
		if( this.#offHours ) {
			rect( off, GUTTER, 0, width, this.#yOf( workStart ) );
			rect( off, GUTTER, this.#yOf( workEnd ), width, height );
		}

		// each day: off, today, the line on its left
		const now = date_hash( new Date( ) );
		this.#columns.forEach( col => {
			if( !col.work ) {
				rect( off, col.x, 0, col.x + col.w, height );
			}

			if( date_hash( col.date )==now ) {
				rect( today, col.x, 0, col.x + col.w, height );
			}

			lines.moveTo( col.x, 0 ).lineTo( col.x, height );
		} );

		// the hours shown, but on their edges: darker in the working ones
		for( let h = 1; h < 24; h++ ) {
			const t = h * 60;
			if( t <= shownStart || t >= shownEnd ) {
				continue;
			}

			const y = this.#yOf( t );
			( t >= workStart && t <= workEnd ? hours : lines ).moveTo( GUTTER, y ).lineTo( width, y );
		}

		// the steps from midnight, in the working hours, but on the hours
		for( let t = Math.ceil( workStart / this.#step ) * this.#step; t < workEnd; t += this.#step ) {
			if( t % 60 ) {
				const y = this.#yOf( t );
				steps.moveTo( GUTTER, y ).lineTo( width, y );
			}
		}

		// the svg: to the right of the last day, as high as the canvas
		this.#grid.setAttribute( "width", width );
		this.#grid.setAttribute( "height", height );
		this.#grid.setAttribute( "viewBox", `0 0 ${width} ${height}` );
		this.#grid.setSvg( svg );
	}

	/**
	 * Draws the hours shown on the left, but on the edges; those out of the working ones paler.
	 */
	#renderHours( ) {
		const [ workStart, workEnd ] = this.#workHours;
		const [ shownStart, shownEnd ] = this.#hoursShown( );
		const labels: Component[] = [];

		// each one at its line; its y kept: the time of now covers the ones near it
		for( let h = 1; h < 24; h++ ) {
			const t = h * 60;
			const work = t >= workStart && t <= workEnd;
			if( t <= shownStart || t >= shownEnd ) {
				continue;
			}

			const label = new Component( { cls: "hour", style: { top: this.#yOf( t ) }, content: timeText( atMinutes( this.#date, t ) ) } );
			label.setClass( "work", work );
			label.setInternalData( "y", this.#yOf( t ) );
			labels.push( label );
		}

		this.#hours.setContent( labels );
	}

	/**
	 * Draws the events: in the band and in the days, or in the month; then the range selected.
	 */
	#renderItems( ) {
		this.#blocks = [];

		if( this.#view=="month" ) {
			this.#renderLines( );
		}
		else {
			if( this.#bandShown ) {
				this.#renderBand( );
			}

			this.#renderEvents( );
		}

		this.#renderRange( );
	}

	/**
	 * Lays out the events of whole days on the days shown: each on the first line of the band
	 * where it has room.
	 */
	#layoutBars( items: PlannerItem[], dates: Date[] ): PlannerBar[] {
		const bars: PlannerBar[] = [];
		const ends: number[] = [];		// the last column of each line

		// the whole days by start, the longest first among those that start the same day
		items
			.filter( item => item.allDay )
			.sort( ( a, b ) => a.start.getTime( ) - b.start.getTime( ) || b.end.getTime( ) - a.end.getTime( ) )
			.forEach( item => {
				// on the days shown only
				const cols = indicesOf( dates, item.start, item.end );
				if( !cols ) {
					return;
				}

				// the first line free before its first column, else a new line
				const [ c0, c1 ] = cols;
				let lane = ends.findIndex( end => end < c0 );
				if( lane < 0 ) {
					lane = ends.length;
					ends.push( c1 );
				}
				else {
					ends[lane] = c1;
				}

				bars.push( { item, c0, c1, lane } );
			} );

		return bars;
	}

	/**
	 * Sets the height of the band: a line for each line of bars, one at least, where a range of
	 * days can be selected.
	 */
	#setBandHeight( bars: PlannerBar[] ) {
		const lanes = bars.reduce( ( n, bar ) => Math.max( n, bar.lane + 1 ), 1 );
		this.#band.setStyle( { height: lanes * BAND_LINE + 4 } );
	}

	/**
	 * Draws the band of the whole days: the days off and today, the bars, the range of days
	 * selected.
	 */
	#renderBand( ) {
		// its bars on the columns, its height
		const cols = this.#columns;
		const bars = this.#layoutBars( this.#items, cols.map( col => col.date ) );
		this.#setBandHeight( bars );

		// a cell under each day, marked off or today
		const today = date_hash( new Date( ) );
		const content: Component[] = cols.map( col => {
			const day = new Component( { cls: "day", style: { left: col.x, width: col.w } } );
			day.setClass( "off", !col.work );
			day.setClass( "today", date_hash( col.date )==today );
			return day;
		} );

		// each bar from its first column to its last one, on its line
		bars.forEach( bar => {
			const x = cols[bar.c0].x + 2;
			const block = this.#makeBar( bar.item );
			block.setStyle( { left: x, width: cols[bar.c1].x + cols[bar.c1].w - x - 3, top: bar.lane * BAND_LINE + 2, height: BAND_LINE - 2 } );
			content.push( block );
		} );

		// the range of days over them
		content.push( this.#bandRange );
		this.#band.setContent( content );
	}

	/**
	 * Draws the events in their days (those of whole days too, without the band); those that
	 * overlap share the width of their day, but for the strip on its right.
	 */
	#renderEvents( ) {
		// the events of whole days are in the band when it is shown; the place of each part drawn
		// is kept for the marks of the events out of the view
		const items = this.#bandShown ? this.#items.filter( item => !item.allDay ) : this.#items;
		const blocks: Component[] = [];
		this.#parts = [];

		this.#columns.forEach( col => {
			// the parts of the events on that day, by start
			const segments = items.map( item => this.#segmentOn( item, col.date ) ).filter( segment => !!segment );
			segments.sort( ( a, b ) => a.from - b.from || a.to - b.to );

			// each in its lane, from its start to its end; the strip on the right left free
			const free = Math.min( FREE_STRIP, col.w * 0.2 );
			layoutLanes( segments ).forEach( ( { segment, lane, lanes } ) => {
				const w = ( col.w - 4 - free ) / lanes;
				const span = this.#span( segment.from, segment.to );

				// its part and whether it is alone in its day are kept for a drag
				const block = this.#makeEvent( segment );
				block.setStyle( { left: col.x + 2 + lane * w, width: w - 2, ...span } );
				block.setClass( "small", span.height < SMALL_EVENT );
				block.setInternalData( "segment", segment );
				block.setInternalData( "alone", lanes==1 );
				blocks.push( block );
				this.#parts.push( { col, top: span.top, bottom: span.top + span.height } );
			} );
		} );

		// shown, then the marks of those out of the view
		this.#layer.setContent( blocks );
		this.#renderEdges( );
	}

	/**
	 * Draws the marks of the events out of the view, above or under it: in each day, a mark at the
	 * top or the bottom of the view, how many; a click on it scrolls to the nearest of them.
	 */
	#renderEdges( ) {
		// the part of the canvas in view, in px
		const body = this.#body.dom;
		const top = body.scrollTop;
		const bottom = top + body.clientHeight;
		const edges: Component[] = [];

		this.#columns.forEach( col => {
			// the parts of the events of that day wholly above the view, wholly under it
			const parts = this.#parts.filter( part => part.col===col );
			const above = parts.filter( part => part.bottom <= top );
			const under = parts.filter( part => part.top >= bottom );

			// the nearest one above comes under the top of the view, past the margin
			if( above.length ) {
				const nearest = above.reduce( ( a, b ) => b.bottom > a.bottom ? b : a );
				edges.push( this.#makeEdge( col, "up", above.length, top, ( ) => body.scrollTop = nearest.top - HOURS_MARGIN ) );
			}

			// the nearest one under comes over the bottom of the view, past the margin
			if( under.length ) {
				const nearest = under.reduce( ( a, b ) => b.top < a.top ? b : a );
				edges.push( this.#makeEdge( col, "down", under.length, bottom, ( ) => body.scrollTop = nearest.bottom - body.clientHeight + HOURS_MARGIN ) );
			}
		} );

		this.#edges.setContent( edges );
	}

	/**
	 * Builds a mark of the events out of the view in a day, at y: the top of the view, or its
	 * bottom; count: how many there are.
	 */
	#makeEdge( col: PlannerColumn, dir: "up" | "down", count: number, y: number, click: ( ) => void ) {
		return new Component( {
			cls: "edge " + dir,
			style: { left: col.x + col.w / 2, top: y },
			// the triangle of x4, turned up or down by the stylesheet
			content: [ new Icon( { iconId: icons.caret } ), new Component( { tag: "span", content: String( count ) } ) ],
			dom_events: { click },
		} );
	}

	/**
	 * Places the line of now, when today is shown, in the hours shown: a line across the days,
	 * over their events, paler across today; its time in the hours on the left, over the one it
	 * would cover.
	 */
	#placeNow( ) {
		// the column of today, out of the month and in the hours shown; null: no line
		const now = new Date( );
		const [ shownStart, shownEnd ] = this.#hoursShown( );
		const t = minutesOf( now );
		const col = this.#view=="month" || t < shownStart || t > shownEnd ? null : this.#columnOf( now );
		const shown = !!col;
		const top = this.#yOf( t );
		const first = this.#columns[0];
		const last = this.#columns[this.#columns.length - 1];

		// its parts before today and after it, when there are days there
		this.#now.show( shown && col!==first );
		this.#nowToday.show( shown );
		this.#nowAfter.show( shown && col!==last );
		this.#nowTime.show( shown );

		// at the time of now, across the days; its time on the left
		if( shown ) {
			this.#now.setStyle( { left: first.x, width: col.x - first.x, top } );
			this.#nowToday.setStyle( { left: col.x, width: col.w, top } );
			this.#nowAfter.setStyle( { left: col.x + col.w, width: last.x + last.w - col.x - col.w, top } );
			this.#nowTime.setStyle( { top } );
			this.#nowTime.setContent( timeText( now ) );
		}

		// the hours its time would cover, less than 14px away, hidden by the stylesheet
		this.#hours.enumChildComponents( false ).forEach( label => {
			label.setClass( "covered", shown && Math.abs( label.getInternalData<number>( "y" ) - top ) < 14 );
		} );
	}

	/**
	 * Draws the month of the date: its weeks from the monday before its first day to the sunday
	 * after its last one, the days off narrower (or not shown).
	 */
	#renderMonth( ) {
		// its weeks; the days of the week shown
		const month = new Date( this.#date.getFullYear( ), this.#date.getMonth( ), 1 );
		const first = date_week_start( month );
		const last = new Date( month.getFullYear( ), month.getMonth( ) + 1, 0 );
		const weeks = Math.ceil( ( daysBetween( first, last ) + 1 ) / 7 );
		const today = date_hash( new Date( ) );
		const shown = ( d: number ) => this.#offDays || !this.#workDays.length || this.#workDays.includes( d );
		const week = WEEK.filter( shown );

		// the grid of the stylesheet: a column per day, the days off narrower; a row per week
		this.#month.setStyleVariable( "--planner-cols", week.map( d => this.#workDays.includes( d ) ? "1fr" : OFF_DAY_WEIGHT_MONTH + "fr" ).join( " " ) );
		this.#month.setStyleVariable( "--planner-rows", "" + weeks );

		// the names of the days, over their columns
		this.#names.setContent( week.map( d => {
			const name = new Component( { cls: "name", content: _tr.global.day_short[d] } );
			name.setClass( "off", !this.#workDays.includes( d ) );
			return name;
		} ) );

		// each day shown: its number, its events, the "+n" of those not shown; marked out of the
		// month, today, off
		this.#monthDays = [];

		for( let i = 0; i < weeks * 7; i++ ) {
			const date = date_add_days( first, i );
			if( !shown( date.getDay( ) ) ) {
				continue;
			}

			const list = new Component( { cls: "list" } );
			const more = new Component( { cls: "more", hidden: true } );
			const cell = new Component( { cls: "day", content: [ new Component( { cls: "num", content: "" + date.getDate( ) } ), list, more ] } );

			cell.setClass( "out", date.getMonth( )!=month.getMonth( ) );
			cell.setClass( "today", date_hash( date )==today );
			cell.setClass( "off", !this.#isWorkDay( date ) );
			this.#monthDays.push( { date, cell, list, more } );
		}

		// the days in place first: their events are counted on their height
		this.#cells.setContent( this.#monthDays.map( day => day.cell ) );
		this.#renderItems( );
	}

	/**
	 * Draws the events of each day of the month, the whole days first; when they do not hold in
	 * it, the last line tells how many are not shown.
	 */
	#renderLines( ) {
		const items = this.#items;

		this.#monthDays.forEach( day => {
			// the day, from its midnight to the next one
			const from = day.date.getTime( );
			const next = date_add_days( day.date, 1 ).getTime( );

			// its events (one that ends at its midnight is not on it, unless it starts there too),
			// the whole days first, then by start and end
			const list = items
				.filter( item => item.start.getTime( ) < next && ( item.end.getTime( ) > from || item.start.getTime( )==from ) )
				.sort( ( a, b ) => +b.allDay - +a.allDay || a.start.getTime( ) - b.start.getTime( ) || a.end.getTime( ) - b.end.getTime( ) );

			// how many lines hold: all of them while the month is not shown
			const height = day.list.getBoundingRect( ).height + day.more.getBoundingRect( ).height;
			const room = height > 0 ? Math.max( 1, Math.floor( height / MONTH_LINE ) ) : list.length;
			const shown = list.length > room ? room - 1 : list.length;

			// those that hold, then how many are not
			day.list.setContent( list.slice( 0, shown ).map( item => this.#makeLine( item, day.date ) ) );
			day.more.setContent( "+" + ( list.length - shown ) );
			day.more.show( list.length > shown );
		} );
	}

	/**
	 * Draws the range selected: on a day of the canvas, on days of the band or of the month.
	 */
	#renderRange( ) {
		const range = this.#range;

		// in the month: its days marked
		if( this.#view=="month" ) {
			this.#monthDays.forEach( day => {
				const date = day.date.getTime( );
				day.cell.setClass( "range", !!range && date >= range.start.getTime( ) && date < range.end.getTime( ) );
			} );
			return;
		}

		// a day or a week: nothing shown but what the range is on
		const cols = this.#columns;
		const marks: Component[] = [];
		this.#bandRange.hide( );

		// on a day: a frame from its start to its end, its times at its top; in the band: over
		// its days shown
		if( range && range.area=="canvas" ) {
			const col = this.#columnOf( range.start );
			if( col ) {
				const top = this.#yOf( minutesOf( range.start ) );

				marks.push(
					new Component( { cls: "range", style: { left: col.x + 1, width: col.w - 2, top, height: this.#yOf( this.#minutesTo( col.date, range.end ) ) - top } } ),
					new Component( { cls: "range-label", style: { left: col.x + 6, top: top + 2 }, content: `${timeText( range.start )} – ${timeText( range.end )}` } ),
				);
			}
		}
		else if( range && range.area=="band" ) {
			const shown = indicesOf( cols.map( col => col.date ), range.start, range.end );
			if( shown ) {
				const [ c0, c1 ] = shown;
				this.#bandRange.setStyle( { left: cols[c0].x + 1, width: cols[c1].x + cols[c1].w - cols[c0].x - 2 } );
				this.#bandRange.show( );
			}
		}

		this.#marks.setContent( marks );
	}

	// ### EVENTS DRAWN #########################################################################

	/**
	 * Builds a part of an event, with what each part has: its colour, its tooltip, its classes;
	 * kept in the events drawn.
	 */
	#makeBlock( item: PlannerItem, cls: string, content: Component[] ) {
		const event = item.event;
		const block = new Component( { cls: "event " + cls, tooltip: event.tooltip, content } );

		// marked when its event is selected
		block.setClass( "selected", event.id===this.#selection );

		// the stylesheet puts it on its border, its texts and its tint
		if( event.color ) {
			block.addClass( "colored" );
			block.setStyleVariable( "--planner-color", event.color );
		}

		if( event.cls ) {
			block.addClass( event.cls );
		}

		// its event kept on it: the pointer finds it from the element
		block.setInternalData( "item", item );
		this.#blocks.push( block );
		return block;
	}

	/**
	 * Builds the title of an event, its icon on its right.
	 */
	#makeHead( event: PlannerEvent ) {
		const content: Component[] = [ new Component( { cls: "title", content: event.title } ) ];

		if( event.icon ) {
			content.push( new Icon( { cls: "icon", iconId: event.icon } ) );
		}

		return new Component( { cls: "head", content } );
	}

	/**
	 * Builds an event in a day: its title, its times (a whole day has none), its text; the ends
	 * that can be dragged, on the days it starts and ends.
	 */
	#makeEvent( segment: PlannerSegment ) {
		const item = segment.item;
		const event = item.event;
		const content: Component[] = [ this.#makeHead( event ) ];

		if( !item.allDay ) {
			content.push( new Component( { cls: "time", content: `${timeText( item.start )} – ${timeText( item.end )}` } ) );
		}

		if( event.text ) {
			content.push( new Component( { cls: "text", content: event.text } ) );
		}

		// the ends to drag, but in read only
		if( !this.#readonly ) {
			if( segment.first ) {
				content.push( new Component( { cls: "grip start" } ) );
			}

			if( segment.last ) {
				content.push( new Component( { cls: "grip end" } ) );
			}
		}

		return this.#makeBlock( item, "", content );
	}

	/**
	 * Builds an event of whole days in the band: its title, its ends that can be dragged.
	 */
	#makeBar( item: PlannerItem ) {
		const content: Component[] = [ this.#makeHead( item.event ) ];

		if( !this.#readonly ) {
			content.push( new Component( { cls: "grip start" } ), new Component( { cls: "grip end" } ) );
		}

		return this.#makeBlock( item, "bar", content );
	}

	/**
	 * Builds an event in a day of the month: the time it starts, on the day it starts, then its
	 * title.
	 */
	#makeLine( item: PlannerItem, day: Date ) {
		const content: Component[] = [ this.#makeHead( item.event ) ];

		if( !item.allDay && item.start.getTime( ) >= day.getTime( ) ) {
			content.unshift( new Component( { cls: "time", content: timeText( item.start ) } ) );
		}

		return this.#makeBlock( item, "line", content );
	}

	// ### GEOMETRY #############################################################################

	/**
	 * True when the day of a date is a working day.
	 */
	#isWorkDay( date: Date ) {
		return this.#workDays.includes( date.getDay( ) );
	}

	/**
	 * The hours shown, in minutes from midnight: the whole day, or the working hours alone.
	 */
	#hoursShown( ): [ number, number ] {
		return this.#offHours ? [ 0, DAY_MINUTES ] : this.#workHours;
	}

	/**
	 * The column of the day of a date, null when it is not shown.
	 */
	#columnOf( date: Date ): PlannerColumn {
		const day = dayOf( date ).getTime( );
		return this.#columns.find( col => col.date.getTime( )==day ) ?? null;
	}

	/**
	 * The part of an event on a day, in minutes from midnight; null: none, or out of the hours
	 * shown. A whole day (without the band): the working hours, without ends to drag.
	 */
	#segmentOn( item: PlannerItem, day: Date ): PlannerSegment {
		const from = day.getTime( );
		const next = date_add_days( day, 1 ).getTime( );
		const start = item.start.getTime( );
		const end = item.end.getTime( );

		// not on that day: one that ends at its midnight is not on it, unless it starts there too
		if( start >= next || end < from || ( end==from && start < from ) ) {
			return null;
		}

		// a whole day: its working hours
		if( item.allDay ) {
			const [ workStart, workEnd ] = this.#workHours;
			return { item, from: workStart, to: workEnd, first: false, last: false };
		}

		// from its start, or midnight when it started before; to its end, or 24:00 when it goes on
		const segment = { item, from: start >= from ? minutesOf( item.start ) : 0, to: this.#minutesTo( day, item.end ), first: start >= from, last: end <= next };
		const [ shownStart, shownEnd ] = this.#hoursShown( );
		return segment.from >= shownEnd || segment.to <= shownStart ? null : segment;
	}

	/**
	 * The y in the canvas of a time of a day, in minutes, kept in the hours shown.
	 */
	#yOf( t: number ) {
		const [ shownStart, shownEnd ] = this.#hoursShown( );
		return ( clamp( t, shownStart, shownEnd ) - shownStart ) / 60 * this.#hourPx;
	}

	/**
	 * The time at y in the canvas, in minutes, kept in the hours shown; not snapped to a step.
	 */
	#tOf( y: number ) {
		const [ shownStart, shownEnd ] = this.#hoursShown( );
		return clamp( shownStart + y / this.#hourPx * 60, shownStart, shownEnd );
	}

	/**
	 * A time in minutes on the start of its step.
	 */
	#snap( t: number ) {
		return Math.floor( t / this.#step ) * this.#step;
	}

	/**
	 * A time in minutes on the nearest step.
	 */
	#snapRound( t: number ) {
		return Math.round( t / this.#step ) * this.#step;
	}

	/**
	 * The top and the height of a part of an event in the canvas, from a time of its day to
	 * another: on the line of its start, the gap under it, 6px high at least, never past the bottom.
	 */
	#span( from: number, to: number ) {
		const top = this.#yOf( from );
		const height = Math.max( this.#yOf( to ) - top - EVENT_GAP, 6 );
		return { top: Math.min( top, this.#yOf( DAY_MINUTES ) - height ), height };
	}

	/**
	 * Where an event that ends at a date stops on a day, in minutes: 24:00 when it goes on after it.
	 */
	#minutesTo( day: Date, end: Date ) {
		return end.getTime( ) < date_add_days( day, 1 ).getTime( ) ? minutesOf( end ) : DAY_MINUTES;
	}

	/**
	 * The index of the column at x in the canvas or the band, kept in the columns.
	 */
	#colOf( x: number ) {
		const cols = this.#columns;

		for( let i = 0; i < cols.length; i++ ) {
			if( x < cols[i].x + cols[i].w ) {
				return i;
			}
		}

		return cols.length - 1;
	}

	/**
	 * The index of the day of the month at a point of the window; -1: none.
	 */
	#dayAt( x: number, y: number ) {
		return this.#monthDays.findIndex( day => day.cell.getBoundingRect( ).contains( { x, y } ) );
	}

	/**
	 * The part of the planner an element is in: the hours of the days, the band or the days of
	 * the month; null: none of them.
	 */
	#areaOf( el: Element ): PlannerDrag["area"] {
		if( this.#canvas.dom.contains( el ) ) {
			return "canvas";
		}

		if( this.#band.dom.contains( el ) ) {
			return "band";
		}

		if( this.#cells.dom.contains( el ) ) {
			return "month";
		}

		return null;
	}

	/**
	 * The day under the pointer, and its minutes in the canvas; null out of the days of the month.
	 */
	#pointAt( area: PlannerDrag["area"], ev: MouseEvent ): PlannerPoint {
		// in the month: the day under it
		if( area=="month" ) {
			const i = this.#dayAt( ev.clientX, ev.clientY );
			return i < 0 ? null : { day: this.#monthDays[i].date, t: 0 };
		}

		// else the column under it, always one; its time in the canvas, 0 in the band
		const rc = ( area=="canvas" ? this.#canvas : this.#band ).getBoundingRect( );
		const col = this.#columns[this.#colOf( ev.clientX - rc.left )];
		return { day: col.date, t: area=="canvas" ? this.#tOf( ev.clientY - rc.top ) : 0 };
	}

	/**
	 * The event drawn by an element or one of its parents in this planner; null: none.
	 */
	#itemOf( el: Element ): PlannerItem {
		const block = Component.closest( el, ".event" );
		if( block && this.contains( block ) ) {
			return block.getInternalData<PlannerItem>( "item" );
		}

		return null;
	}

	// ### SELECTION ############################################################################

	/**
	 * Selects an event, null: none; notify: tells it by selectionChange. The same selection again
	 * changes nothing.
	 */
	#select( item: PlannerItem, notify: boolean ) {
		const id = item ? item.event.id : undefined;
		if( id===this.#selection ) {
			return;
		}

		// all the parts of the event marked, those of the others not
		this.#selection = id;
		this.#blocks.forEach( block => block.setClass( "selected", block.getInternalData<PlannerItem>( "item" ).event.id===id ) );

		if( notify ) {
			this.fire( "selectionChange", { selection: item ? [ id ] : [], empty: !item } );
		}
	}

	/**
	 * Opens the week of a day of the month, and tells it by viewChange.
	 */
	#openWeek( date: Date ) {
		this.#view = "week";
		this.#date = dayOf( date );
		this.#range = null;
		this.#render( );
		this.fire( "viewChange", { view: this.#view, date: this.getDate( ) } );
	}

	/**
	 * Lays the view out again for its new size, but during a drag.
	 */
	#onResize( ) {
		if( !this.#drag ) {
			this.#render( );
		}
	}

	/**
	 * A double click on an event tells it by dblClick; on a day of the month, opens its week.
	 */
	#onDblClick( ev: MouseEvent ) {
		const item = this.#itemOf( ev.target as Element );
		if( item ) {
			this.fire( "dblClick", { context: item.event } );
			return;
		}

		// else, on a day of the month: its week
		if( this.#view=="month" ) {
			const i = this.#dayAt( ev.clientX, ev.clientY );
			if( i >= 0 ) {
				this.#openWeek( this.#monthDays[i].date );
			}
		}
	}

	/**
	 * A right click on an event selects it and tells contextMenu; the menu of the browser never
	 * shows.
	 */
	#onContextMenu( ev: MouseEvent ) {
		ev.preventDefault( );

		const item = this.#itemOf( ev.target as Element );
		if( item ) {
			this.#select( item, true );
			this.fire( "contextMenu", { uievent: ev, context: item.event } );
		}
	}

	/**
	 * Escape during a press or a drag: cancels it, the event goes back.
	 */
	#onKey( ev: KeyboardEvent ) {
		const drag = this.#drag;
		if( ev.key=="Escape" && drag ) {
			ev.preventDefault( );
			this.#onPointerCancel( );

			// then the pointer captured by a drag released: the drag is over, its lost capture
			// changes nothing
			if( drag.moved ) {
				this.releaseCapture( drag.pointer );
			}
		}
	}

	// ### DRAG #################################################################################

	/**
	 * Takes a press: an event under the pointer is moved, or one of its ends; an empty place, the
	 * strip on the right of a day or shift: a range. Nothing is taken before the pointer went 4px
	 * away: a click stays a click.
	 */
	#onPointerDown( ev: PointerEvent ) {
		// the main button alone
		if( ev.button!=0 ) {
			return;
		}

		// the part of the planner under the pointer
		const target = ev.target as Element;
		const area = this.#areaOf( target );
		if( !area || Component.closest( target, ".edge" ) ) {
			return;		// out of the days, or a mark of the events out of the view: its click
		}

		// the hours, on the left
		let x = 0;
		if( area!="month" ) {
			x = ev.clientX - ( area=="canvas" ? this.#canvas : this.#band ).getBoundingRect( ).left;
			if( x < GUTTER ) {
				return;
			}
		}

		// the day and the time under it; none between the days of the month
		const at = this.#pointAt( area, ev );
		if( !at ) {
			return;
		}

		// a press drops the range selected
		this.#range = null;
		this.#renderRange( );

		// the event under it, the part of it pressed; with shift, none: a range over the events
		let item = ev.shiftKey ? null : this.#itemOf( target );
		const block = item ? Component.closest( target, ".event" ) : null;

		// the strip on the right of a day: a range over the events too
		if( item && area=="canvas" ) {
			const col = this.#columns[this.#colOf( x )];
			if( x > col.x + col.w - Math.min( FREE_STRIP, col.w * 0.2 ) ) {
				item = null;
			}
		}

		// an event moved, or one of its ends when one of its grips is pressed; else a range
		let kind: PlannerDrag["kind"] = item ? "move" : "select";
		const grip = item ? Component.closest( target, ".grip" ) : null;
		if( grip ) {
			kind = grip.hasClass( "start" ) ? "start" : "end";
		}

		// the time under the pointer: on the start of its step for a range, one step before the
		// end of the hours shown at the latest; the press kept, not a drag yet
		const t0 = kind=="select" ? Math.min( this.#snap( at.t ), this.#hoursShown( )[1] - this.#step ) : at.t;
		this.#drag = { area, kind, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: false, copy: false, item, block, blocks: [], ghost: null, day: at.day, t0, preview: null };
	}

	/**
	 * Follows the pointer pressed: 4px away, the press becomes a drag; then the range follows
	 * it, or the event, or one of its ends.
	 */
	#onPointerMove( ev: PointerEvent ) {
		const drag = this.#drag;
		if( !drag ) {
			return;
		}

		if( !drag.moved ) {
			// the button let go out of the planner, before any capture: no drag
			if( !( ev.buttons & 1 ) ) {
				this.#drag = null;
				return;
			}

			// still a click while the pointer stays less than 4px away
			if( Math.abs( ev.clientX - drag.x ) < 4 && Math.abs( ev.clientY - drag.y ) < 4 ) {
				return;
			}

			// read only: no range, an event is only clicked
			if( this.#readonly ) {
				return;
			}

			// a drag: the pointer captured, the cursor of its kind
			drag.moved = true;
			this.setCapture( ev.pointerId );
			this.addClass( drag.kind=="select" ? "selecting" : drag.kind=="move" ? "moving" : "sizing" );

			// its event selected, all its parts kept to be faded
			if( drag.item ) {
				this.#select( drag.item, true );
				drag.blocks = this.#blocks.filter( block => block.getInternalData<PlannerItem>( "item" )===drag.item );
			}
		}

		// in the hours, near the top or the bottom of the view: it scrolls
		if( drag.area=="canvas" ) {
			this.#autoScroll( ev );
		}

		// the day and the time under the pointer; none between the days of the month
		const at = this.#pointAt( drag.area, ev );
		if( !at ) {
			return;
		}

		// the range follows it; or the event goes where it is taken, copied while the key is down
		if( drag.kind=="select" ) {
			this.#range = this.#rangeOf( drag, at );
			this.#renderRange( );
		}
		else {
			drag.copy = drag.kind=="move" && isCopyKey( ev );
			drag.preview = this.#place( drag, at );
			this.#showDrag( drag, at, ev );
		}
	}

	/**
	 * Shows the drag on screen, nothing else drawn again: a move shows a ghost where the event
	 * goes, its parts faded at their place unless it is copied; an end stretches the part under
	 * the pointer.
	 */
	#showDrag( drag: PlannerDrag, at: PlannerPoint, ev: PointerEvent ) {
		const preview = drag.preview;
		const cols = this.#columns;

		// a move: another ghost where it goes
		if( drag.kind=="move" ) {
			drag.blocks.forEach( block => block.setClass( "faded", !drag.copy ) );
			this.#removeGhost( drag );
			drag.ghost = this.#makeGhost( drag, { ...drag.item, start: preview.start, end: preview.end }, at, ev );
			return;
		}

		// an end: in a day, the part from its new start or to its new end, its new times; in the
		// band, over its new days shown
		const block = drag.block;
		if( drag.area=="canvas" ) {
			const segment = block.getInternalData<PlannerSegment>( "segment" );
			const span = this.#span( drag.kind=="start" ? minutesOf( preview.start ) : segment.from, drag.kind=="end" ? this.#minutesTo( drag.day, preview.end ) : segment.to );

			block.setStyle( span );
			block.setClass( "small", span.height < SMALL_EVENT );
			block.query( ".time" ).setContent( `${timeText( preview.start )} – ${timeText( preview.end )}` );
		}
		else {
			const shown = indicesOf( cols.map( col => col.date ), preview.start, preview.end );
			if( shown ) {
				const [ c0, c1 ] = shown;
				const x = cols[c0].x + 2;
				block.setStyle( { left: x, width: cols[c1].x + cols[c1].w - x - 3 } );
			}
		}
	}

	/**
	 * Builds the ghost of the event moved, where it goes, over the others: in the column of its
	 * new day, as wide as it is and at its place in its column (alone in its day: as wide as the
	 * new one, shifted); in the band on its new days, on its line; in the month under the pointer,
	 * the day it goes to framed. item: the event at its new place. Returns null, no ghost, out of
	 * the days or the hours shown.
	 */
	#makeGhost( drag: PlannerDrag, item: PlannerItem, at: PlannerPoint, ev: PointerEvent ): Component {
		const cols = this.#columns;
		let ghost: Component;

		switch( drag.area ) {
			case "canvas": {
				// its first day shown, out of the hours shown: no ghost
				const col = this.#columnOf( item.start );
				const segment = col ? this.#segmentOn( item, col.date ) : null;
				if( !segment ) {
					return null;
				}

				// not taken for another one: the width of the part dragged, at its place in its column;
				// alone in its day, the width of the new one, shifted
				const span = this.#span( segment.from, segment.to );
				const block = drag.block.dom as HTMLElement;
				const from = this.#columnOf( drag.day );

				let left = col.x + ( from ? block.offsetLeft - from.x : 2 );
				let width = block.offsetWidth;
				if( drag.block.getInternalData<boolean>( "alone" ) ) {
					left = col.x + 2 + GHOST_SHIFT;
					width = Math.max( 20, col.w - 6 - Math.min( FREE_STRIP, col.w * 0.2 ) - GHOST_SHIFT );
				}

				ghost = this.#makeEvent( segment );
				ghost.setStyle( { left, width, ...span } );
				ghost.setClass( "small", span.height < SMALL_EVENT );
				this.#layer.appendContent( ghost );
				break;
			}

			case "band": {
				// none of its new days shown: no ghost
				const shown = indicesOf( cols.map( col => col.date ), item.start, item.end );
				if( !shown ) {
					return null;
				}

				// over its days shown, on the line of the bar dragged
				const [ c0, c1 ] = shown;
				const x = cols[c0].x + 2;

				ghost = this.#makeBar( item );
				ghost.setStyle( { left: x, width: cols[c1].x + cols[c1].w - x - 3, top: ( drag.block.dom as HTMLElement ).offsetTop, height: BAND_LINE - 2 } );
				this.#band.appendContent( ghost );
				break;
			}

			default: {
				// under the pointer, as wide as the line dragged; the day under it framed
				const rc = this.#cells.getBoundingRect( );

				ghost = this.#makeLine( item, at.day );
				ghost.setStyle( { left: ev.clientX - rc.left - 20, top: ev.clientY - rc.top - MONTH_LINE / 2, width: ( drag.block.dom as HTMLElement ).offsetWidth } );
				this.#cells.appendContent( ghost );
				this.#monthDays.forEach( day => day.cell.setClass( "drop", day.date.getTime( )==at.day.getTime( ) ) );
				break;
			}
		}

		// over the others, out of the way of the pointer
		ghost.addClass( "dragging" );
		return ghost;
	}

	/**
	 * Removes the ghost of a drag, if any.
	 */
	#removeGhost( drag: PlannerDrag ) {
		if( drag.ghost ) {
			drag.ghost.dom.remove( );
			drag.ghost = null;
		}
	}

	/**
	 * Scrolls the hours during a drag near the top or the bottom of the body, while the pointer
	 * stays there, the drag following the time under the pointer.
	 */
	#autoScroll( ev: PointerEvent ) {
		// up near the top, down near the bottom, else none
		const rc = this.#body.getBoundingRect( );
		const dir = ev.clientY < rc.top + SCROLL_EDGE ? -1 : ev.clientY > rc.bottom - SCROLL_EDGE ? 1 : 0;

		// the last move kept for the timer; the same way, the timer goes on
		this.#scrollEv = ev;
		if( dir==this.#scrollDir ) {
			return;
		}

		// another way: a step every 20ms, the drag moved again at each one; none, the timer stopped
		this.#scrollDir = dir;
		if( dir ) {
			this.setInterval( "autoscroll", 20, ( ) => {
				this.#body.dom.scrollTop += this.#scrollDir * SCROLL_STEP;
				this.#onPointerMove( this.#scrollEv );
			} );
		}
		else {
			this.clearInterval( "autoscroll" );
		}
	}

	/**
	 * Ends a drag on screen: no scroll, no ghost, no day framed, the cursor of the planner back.
	 */
	#endDrag( drag: PlannerDrag ) {
		this.#scrollDir = 0;
		this.clearInterval( "autoscroll" );
		this.#removeGhost( drag );
		this.#monthDays.forEach( day => day.cell.removeClass( "drop" ) );
		this.removeClass( "selecting moving sizing" );
	}

	/**
	 * Ends a press: a click, or a drag. A range is told by select; an event: the change is told
	 * before it is written, ev.preventDefault( ) puts it back; a copy is told, the application
	 * adds it.
	 */
	#onPointerUp( ev: PointerEvent ) {
		// the drag over first: the capture released below then finds none
		const drag = this.#drag;
		this.#drag = null;

		if( !drag ) {
			return;
		}

		// the pointer never went 4px away: a click
		if( !drag.moved ) {
			this.#onTap( ev, drag );
			return;
		}

		// a drag: the pointer released, the drag off the screen
		this.releaseCapture( ev.pointerId );
		this.#endDrag( drag );

		// a range: told as an event would have it
		if( drag.kind=="select" ) {
			const range = this.#range;
			if( range ) {
				this.fire( "select", { start: range.start, end: endOf( range.start, range.end ) } );
			}

			return;
		}

		// the pointer never on a day: the event drawn again at its place
		const preview = drag.preview;
		if( !preview ) {
			this.#renderItems( );
			return;
		}

		// the new dates, as PlannerEvent has them
		const event = drag.item.event;
		const change: EvPlannerChange = { event, start: preview.start, end: endOf( preview.start, preview.end ) };

		// a copy: told, nothing written; the event drawn again at its place
		if( drag.kind=="move" && ( drag.copy || isCopyKey( ev ) ) ) {
			this.fire( "copy", change );
			this.#renderItems( );
			return;
		}

		// else told before it is written
		this.fire( "change", change );

		if( !change.defaultPrevented ) {
			event.start = change.start;
			event.end = change.end;
		}

		this.#render( );
	}

	/**
	 * A click: an event selected and told by click, or none selected; on the "+n" of a day of the
	 * month, its week.
	 */
	#onTap( ev: PointerEvent, drag: PlannerDrag ) {
		if( drag.area=="month" && Component.closest( ev.target as Element, ".more" ) ) {
			this.#openWeek( drag.day );
			return;
		}

		this.#select( drag.item, true );

		if( drag.item ) {
			this.fire( "click", { context: drag.item.event } );
		}
	}

	/**
	 * The browser took the pointer, the capture was lost, Escape: the event goes back, no range.
	 * After a pointerup the drag is already over: the capture it releases changes nothing.
	 */
	#onPointerCancel( ) {
		const drag = this.#drag;
		this.#drag = null;

		// a press alone leaves nothing on screen
		if( drag && drag.moved ) {
			this.#endDrag( drag );
			this.#range = null;
			this.#renderItems( );
		}
	}

	/**
	 * The range from where the pointer went down to where it is: the steps of its day in the
	 * canvas, else the days.
	 */
	#rangeOf( drag: PlannerDrag, at: PlannerPoint ): PlannerRange {
		// in the canvas: from the first step to the end of the last one, on the day of the press
		if( drag.area=="canvas" ) {
			const t1 = Math.min( this.#snap( at.t ), this.#hoursShown( )[1] - this.#step );
			return { area: drag.area, start: atMinutes( drag.day, Math.min( drag.t0, t1 ) ), end: atMinutes( drag.day, Math.max( drag.t0, t1 ) + this.#step ) };
		}

		// else from the first day to the midnight after the last one, either way
		const after = at.day.getTime( ) > drag.day.getTime( );
		return { area: drag.area, start: after ? drag.day : at.day, end: date_add_days( after ? at.day : drag.day, 1 ) };
	}

	/**
	 * Computes where the event dragged goes: moved by the days and the steps the pointer went, or
	 * one of its ends. In the canvas, an event of one day stays in the hours shown of its day: only
	 * its column changes its day; a whole day changes of day only.
	 */
	#place( drag: PlannerDrag, at: PlannerPoint ): { start: Date, end: Date } {
		const item = drag.item;
		const step = this.#step * 60000;
		const canvas = drag.area=="canvas";

		switch( drag.kind ) {
			case "move": {
				// the days the pointer went; the steps too, for an event with hours in the canvas
				const days = daysBetween( drag.day, at.day );
				const minutes = canvas && !item.allDay ? this.#snapRound( at.t - drag.t0 ) : 0;
				const length = item.end.getTime( ) - item.start.getTime( );

				// an event of one day in the canvas: its length kept in the hours shown of its new day
				if( canvas && !item.allDay && daysBetween( dayOf( item.start ), dayOf( new Date( item.end.getTime( ) - 1 ) ) )==0 ) {
					const [ shownStart, shownEnd ] = this.#hoursShown( );
					const t = clamp( minutesOf( item.start ) + minutes, shownStart, Math.max( shownStart, shownEnd - length / 60000 ) );
					const start = atMinutes( date_add_days( dayOf( item.start ), days ), t );
					return { start, end: new Date( start.getTime( ) + length ) };
				}

				// else its start and its end moved alike
				const start = date_add_days( item.start, days );
				const end = date_add_days( item.end, days );
				start.setMinutes( start.getMinutes( ) + minutes );
				end.setMinutes( end.getMinutes( ) + minutes );
				return { start, end };
			}

			case "start": {
				// in a day: the step nearest the pointer, one step before the end at the latest
				if( canvas ) {
					const start = atMinutes( drag.day, this.#snapRound( at.t ) ).getTime( );
					return { start: new Date( Math.min( start, item.end.getTime( ) - step ) ), end: item.end };
				}

				// in the band: the day under the pointer, the last day at the latest
				const last = date_add_days( item.end, -1 );
				return { start: at.day.getTime( ) > last.getTime( ) ? last : at.day, end: item.end };
			}

			default: {
				// in a day: the step nearest the pointer, one step after the start at least
				if( canvas ) {
					const end = atMinutes( drag.day, this.#snapRound( at.t ) ).getTime( );
					return { start: item.start, end: new Date( Math.max( end, item.start.getTime( ) + step ) ) };
				}

				// in the band: to the midnight after the day under the pointer, the first day at least
				return { start: item.start, end: date_add_days( at.day.getTime( ) < item.start.getTime( ) ? item.start : at.day, 1 ) };
			}
		}
	}
}
