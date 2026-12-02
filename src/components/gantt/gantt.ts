/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file gantt.ts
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
import { SvgBuilder, SvgComponent } from '../../core/core_svg';
import { UnsafeHtml, clamp, date_calc_weeknum, date_format, date_week_start, formatDate, formatDateTime, formatPercent, formatUnit } from '../../core/core_tools';
import { Icon } from '../icon/icon';
import { CSizer } from '../sizers/sizer';
import icons from '../assets/icons';

import "./gantt.module.scss";

export type GanttID = string | number;
export type GanttScale = "hour" | "day" | "week" | "month";

export interface GanttTask {
	id: GanttID;
	title: string;
	start?: Date;					// none: no bar; a group takes it from its tasks
	end?: Date;						// its last day, included, when it has no hours; else the hour it ends. none: the day of start (no length for a start with hours)
	progress?: number;				// 0 to 100: the part of the bar filled
	milestone?: boolean;			// a diamond in the middle of the task: of its day, for a date without hours
	children?: GanttTask[];			// a group: its bar goes from the first start of its tasks to their last end
	open?: boolean;					// a group: its tasks shown; true by default
	deps?: GanttID[];				// the tasks that end before this one starts: an arrow from each of them
	color?: string;					// a CSS colour for its bar; a group gives it to its tasks that have none. none: the theme
	tooltip?: string;				// on its line and its bar, as html (see initTooltips)
	cls?: string;					// on its line, its lane and its bar
	data?: any;						// the application's, not read by the Gantt
}

export interface GanttColumn {
	id: string;						// "title", "start", "end", "duration", "progress", or a field of the task
	title?: string;					// none: for the ids above, their title in the language (_tr.global.gantt)
	width?: number;					// 100 by default
	align?: "left" | "center" | "right";
	formatter?: ( task: GanttTask ) => string | UnsafeHtml;	// the text of its cells, in place of the one of its id
}

export interface EvGanttChange extends ComponentEvent {
	readonly task: GanttTask;		// as it was: the new values are written in it after the event, unless ev.preventDefault( )
	readonly start: Date;			// the new start
	readonly end: Date;				// the new end, as GanttTask.end: its last day, included, or the hour it ends
	readonly progress: number;		// the new progress, 0 to 100
}

export interface EvGanttScale extends ComponentEvent {
	readonly scale: GanttScale;
}

export interface GanttEvents extends ComponentEvents {
	click: EvClick;					// context: the task
	dblClick: EvDblClick;			// context: the task
	contextMenu: EvContextMenu;		// context: the task
	selectionChange: EvSelectionChange;
	change: EvGanttChange;			// a bar moved, stretched or its progress set by the pointer
	scaleChange: EvGanttScale;		// the zoom took another scale
}

export interface GanttProps extends Omit<ComponentProps,"content"> {
	tasks?: GanttTask[];
	columns?: GanttColumn[];		// the list on the left; the titles alone by default
	scale?: GanttScale;				// what a column of the chart is: "day" by default; the zoom changes it
	start?: Date;					// the chart starts at its week (its day by hours, its month by months); else at the first task
	end?: Date;						// the chart goes on after it, to the end of its month (its day by hours, its year by months); else after the last task
	rowHeight?: number;				// 32 by default
	readonly?: boolean;				// the bars cannot be moved, stretched nor their progress changed; the tasks are still clicked
	click?: EventCallback<EvClick>;
	dblClick?: EventCallback<EvDblClick>;
	contextMenu?: EventCallback<EvContextMenu>;
	selectionChange?: EventCallback<EvSelectionChange>;
	change?: EventCallback<EvGanttChange>;
	scaleChange?: EventCallback<EvGanttScale>;
}

// a task shown: its line, its place in days (see toDays)
interface GanttRow {
	task: GanttTask;
	level: number;					// 0 at the top, 1 in a group...
	index: number;					// its line, from the top
	from: number;					// undefined: a task without start (a group without one in its tasks), no bar
	to: number;						// the day after it, or the hour it ends
	progress: number;				// 0 to 100
	color: string;					// its own, else the one of its group
	line: Component;				// in the list
	lane: Component;				// in the chart
	bar: Component;					// on its lane; undefined: no bar
	fill: Component;				// the progress, in the bar
}

// a bar taken by the pointer, from the pointer down to its release
interface GanttDrag {
	row: GanttRow;
	mode: "move" | "start" | "end" | "progress";	// what the pointer changes: the place, an end, the progress
	x: number;						// where the pointer went down, clientX
	from: number;					// the row as it was
	to: number;
	progress: number;
	moved: boolean;					// the pointer went 3px away across: a drag, not a click
}

// the days in view, [from, to[
interface GanttView {
	from: number;
	to: number;
}

// the last notch of the zoom: the day under the pointer, and where the pointer and the scroll were
interface GanttZoom {
	day: number;
	x: number;						// in px, from the left of the chart in view
	scroll: number;					// scrollLeft of the body
}

// a cell of the header: [from, to[ in days
interface GanttCell {
	from: number;
	to: number;
	text: string;
	weekend?: boolean;				// a saturday or a sunday: shaded
}

const DAY = 86400000;				// in ms
const GAP = 8;						// the arrows: their length out of a bar, and into the next one
const DIAMOND = 8;					// half the width of a milestone

// the width of a day, by scale
const DAY_WIDTHS: Record<GanttScale, number> = { hour: 24 * 28, day: 32, week: 14, month: 4 };

// the zoom: a month of 45px at least, an hour of 60px at most
const MIN_DW = 1.5;
const MAX_DW = 24 * 60;

/**
 * A date as a number of days: the days from 1/1/1970 to its day in the local calendar, plus the
 * part of its day gone at its hour, to the minute. A day of 23 or 25 hours (summer time) counts as
 * one all the same.
 */
function toDays( date: Date ): number {
	return Date.UTC( date.getFullYear( ), date.getMonth( ), date.getDate( ) ) / DAY + ( date.getHours( ) * 60 + date.getMinutes( ) ) / 1440;
}

/**
 * The date of a number of days (toDays), to the minute.
 */
function fromDays( days: number ): Date {
	const day = Math.floor( days );
	const utc = new Date( day * DAY );
	return new Date( utc.getUTCFullYear( ), utc.getUTCMonth( ), utc.getUTCDate( ), 0, Math.round( ( days - day ) * 1440 ) );
}

/**
 * True when a number of days falls on a midnight, give or take the rounding of the computations.
 */
function isWhole( days: number ) {
	return Math.abs( days - Math.round( days ) ) < 1e-6;
}

/**
 * True when a date is not at midnight; a date at midnight is a whole day.
 */
function hasTime( date: Date ) {
	return date.getHours( )!=0 || date.getMinutes( )!=0;
}

/**
 * True when a task has tasks of its own; an empty children list is a task.
 */
function isGroup( task: GanttTask ) {
	return !!task.children && task.children.length > 0;
}

/**
 * The end of a task, as GanttTask.end, from the day it stops: at midnight, the day before (its
 * last day, included); else that hour.
 */
function toEnd( to: number ): Date {
	return isWhole( to ) ? fromDays( Math.round( to ) - 1 ) : fromDays( to );
}

/**
 * A date of a task as text: its day, and its time when it has one.
 */
export function dateText( date: Date ) {
	return hasTime( date ) ? formatDateTime( date ) : formatDate( date );
}

/**
 * A length in days as text, in hours under a day: "3 j", "5 h" in fr-FR; one decimal at most.
 */
function durationText( days: number ) {
	return days < 1 ? formatUnit( days * 24, "hour", 1 ) : formatUnit( days, "day", 1 );
}

/**
 * The scale of a width of a day, in px: the one whose cells on the second line of the header stay
 * readable (an hour of 20px, a day of 18px, a week of 35px at least).
 */
function scaleOf( dw: number ): GanttScale {
	if( dw >= 24 * 20 ) {
		return "hour";
	}

	if( dw >= 18 ) {
		return "day";
	}

	return dw >= 5 ? "week" : "month";
}

/**
 * Not in `x4js`: import it from `"x4js/gantt"`.
 *
 * Tasks on a calendar: their list on the left (a tree, with columns), a bar for each one on the
 * days it lasts, an arrow from each task it waits for. The pointer moves a bar, stretches it by
 * its ends, sets its progress by the mark under it. Ctrl+wheel on the chart zooms it: the scale
 * follows the width of a day.
 *
 * Read only (readonly, setReadOnly): no bar is moved, stretched nor its progress changed. Disabled
 * (disabled, enable( false )): nothing, faded as a Box (--box-disabled-opacity).
 *
 * A date without hours is a whole day: `end` is the last day of the task, included.
 *
 * @cssvar
 * ```
 * --gantt-background
 * --gantt-border
 * --gantt-border-focus
 * --gantt-header-background
 * --gantt-header-color
 * --gantt-line-color
 * --gantt-major-line-color
 * --gantt-weekend-background
 * --gantt-today-color
 * --gantt-row-background-sel
 * --gantt-row-color-sel
 * --gantt-lane-background-sel
 * --gantt-icon-color
 * --gantt-bar-background
 * --gantt-bar-border
 * --gantt-bar-progress
 * --gantt-bar-label
 * --gantt-handle-color
 * --gantt-group-background
 * --gantt-milestone-background
 * --gantt-link-color
 * --gantt-link-color-sel
 * ```
 */

export class Gantt extends Component<GanttProps, GanttEvents> {
	static classPrefix = "x4";

	#tasks: GanttTask[];			// as the application gave them
	#columns: GanttColumn[];		// the columns of the list
	#widths: number[];				// the width of each column, in px: the sizers change it
	#scale: GanttScale;				// the unit of the second line of the header
	#rowHeight: number;				// in px
	#readonly: boolean;				// the bars are not moved, stretched nor their progress changed

	#rows: GanttRow[] = [];			// the tasks shown, from the top
	#byId = new Map<GanttID, GanttRow>( );	// the same, by the id of their task
	#selection: GanttID;			// the id of the task selected; undefined: none
	#drag: GanttDrag;				// from the pointer down on a bar to its release; null: none
	#zoom: GanttZoom;				// the last notch of ctrl+wheel; undefined: none yet

	#origin: number;				// the first day shown (toDays)
	#end: number;					// the day after the last one
	#dw: number;					// the width of a day, in px

	#body: Component;				// a grid of two columns, the corner over the list, the header over the chart: scrolls them
	#head: Component;				// the two lines of the header, over the chart
	#top: Component;				// its first line: the days, the months or the years
	#bottom: Component;				// its second line: the hours, the days, the weeks or the months
	#list: Component;				// the lines of the tasks, on the left
	#chart: Component;				// the grid, the lanes and the arrows
	#grid: SvgComponent;			// behind the bars: the week-ends, the lines, now
	#lanes: Component;				// a lane by task, with its bar
	#links: SvgComponent;			// the arrows, over the lanes

	/**
	 * Builds the list, the header and the chart, and draws the tasks of the props.
	 */
	constructor( props: GanttProps ) {
		super( props );

		// the props, or their defaults
		this.#tasks = props.tasks ?? [];
		this.#columns = props.columns ?? [ { id: "title", width: 240 } ];
		this.#widths = this.#columns.map( col => col.width ?? 100 );
		this.#scale = props.scale ?? "day";
		this.#dw = DAY_WIDTHS[this.#scale];
		this.#rowHeight = props.rowHeight ?? 32;

		// focusable, for its keys; read only and the height of a row: for the stylesheet
		this.setAttribute( "tabindex", 0 );
		this.#readonly = !!props.readonly;
		this.setClass( "readonly", this.#readonly );
		this.setStyleVariable( "--gantt-row-height", this.#rowHeight + "px" );

		// the titles of the columns in the corner, the header over the chart, the list beside it
		this.setContent( this.#body = new Component( { cls: "body", content: [
			new Component( { cls: "corner", content: this.#columns.map( ( col, i ) => this.#makeTitle( col, i ) ) } ),
			this.#head = new Component( { cls: "head", content: [
				this.#top = new Component( { cls: "line top" } ),
				this.#bottom = new Component( { cls: "line bottom" } ),
			] } ),
			this.#list = new Component( { cls: "list" } ),
			this.#chart = new Component( { cls: "chart", content: [
				this.#grid = new SvgComponent( { cls: "grid", attrs: { preserveAspectRatio: "none" } } ),
				this.#lanes = new Component( { cls: "lanes" } ),
				this.#links = new SvgComponent( { cls: "links" } ),
			] } ),
		] } ) );

		// the callbacks of the props, on their events
		this.mapPropEvents( props, "click", "dblClick", "contextMenu", "selectionChange", "change", "scaleChange" );

		// the clicks, the keys, the zoom; a resize may need more days
		this.addDOMEvent( "click", ( ev ) => this.#onClick( ev ) );
		this.addDOMEvent( "dblclick", ( ev ) => this.#onDblClick( ev ) );
		this.addDOMEvent( "contextmenu", ( ev ) => this.#onContextMenu( ev ) );
		this.addDOMEvent( "keydown", ( ev ) => this.#onKey( ev ) );
		this.addDOMEvent( "wheel", ( ev ) => this.#onWheel( ev ) );
		this.addDOMEvent( "resized", ( ) => this.#onResize( ) );

		// the drags of the bars
		this.#chart.addDOMEvent( "pointerdown", ( ev ) => this.#onPointerDown( ev ) );
		this.#chart.addDOMEvent( "pointermove", ( ev ) => this.#onPointerMove( ev ) );
		this.#chart.addDOMEvent( "pointerup", ( ev ) => this.#onPointerUp( ev ) );
		this.#chart.addDOMEvent( "pointercancel", ( ) => this.#onPointerCancel( ) );
		this.#chart.addDOMEvent( "lostpointercapture", ( ) => this.#onPointerCancel( ) );

		// the line of now follows the time
		this.setInterval( "now", 60 * 1000, ( ) => this.#placeNow( ) );

		this.#render( );
	}

	/**
	 * Replaces the tasks and draws them; the chart takes their days alone, not the ones in view.
	 * The task selected, when it is not shown any more: none, without selectionChange.
	 */
	setTasks( tasks: GanttTask[] ) {
		this.#tasks = tasks;
		this.#render( null );

		// the selection stays while its task is shown
		if( !this.#byId.has( this.#selection ) ) {
			this.#selection = undefined;
		}
	}

	/**
	 * Sets the scale and its width of a day; the date at the left of the chart in view stays
	 * there, unless the end of the props comes before the right of the view. No scaleChange.
	 */
	setScale( scale: GanttScale ) {
		// the day at the left of the chart in view
		const left = this.#origin + this.#body.dom.scrollLeft / this.#dw;

		// drawn again from it
		this.#scale = scale;
		this.#dw = DAY_WIDTHS[scale];
		this.#render( this.#viewAt( left, 0 ) );
	}

	/**
	 * Read only: the bars cannot be moved, stretched nor their progress changed; the tasks are
	 * still clicked.
	 */
	setReadOnly( ro: boolean ) {
		this.#readonly = ro;
		this.setClass( "readonly", ro );
		this.#render( );		// their handles
	}

	/**
	 * The scale shown: the one of the props, of setScale, or the one the zoom took.
	 */
	getScale( ): GanttScale {
		return this.#scale;
	}

	/**
	 * Selects a task shown (not in a closed group) and scrolls its line into view; null, or a task
	 * not shown: none. No selectionChange.
	 */
	selectTask( id: GanttID ) {
		const row = this.#byId.get( id );
		this.#select( row, false );

		if( row ) {
			this.#ensureVisible( row );
		}
	}

	/**
	 * The id of the task selected; undefined: none.
	 */
	getSelection( ): GanttID {
		return this.#selection;
	}

	/**
	 * Scrolls the chart to put a date in the middle of its view.
	 */
	scrollToDate( date: Date ) {
		const body = this.#body.dom;
		body.scrollLeft = this.#x( toDays( date ) ) - ( body.clientWidth - this.#listWidth( ) ) / 2;
	}

	// ### RENDER ###############################################################################

	/**
	 * Draws everything again: the header, the list, the grid, the bars, the arrows.
	 * view: the days to show, the first one at the left of the chart in view, not before the
	 * first day of the chart; by default the days in view stay where they are. null: the chart
	 * takes the days of the tasks alone, the scroll is left to the browser.
	 */
	#render( view = this.#view( ) ) {
		// the tasks shown, from the top, and by id
		this.#rows = [];
		this.#flatten( this.#tasks, 0 );
		this.#byId = new Map( this.#rows.map( row => [ row.task.id, row ] ) );

		// the days of the chart
		const range = this.#calcRange( view );
		this.#origin = range.origin;
		this.#end = range.end;

		// the two lines of the header, the list
		const top = this.#topCells( );
		const bottom = this.#bottomCells( );

		this.#top.setContent( top.map( cell => this.#makeCell( cell ) ) );
		this.#bottom.setContent( bottom.map( cell => this.#makeCell( cell ) ) );
		this.#list.setContent( this.#rows.map( row => row.line = this.#makeLine( row ) ) );

		// the chart: the grid behind, the lanes and their bars, the arrows over them; then the widths
		this.#renderGrid( top, bottom );
		this.#lanes.setContent( this.#rows.map( row => row.lane = this.#makeLane( row ) ) );
		this.#drawLinks( );
		this.#layout( );

		// once the chart is wide enough: the first day in view at the left
		if( view ) {
			this.#body.dom.scrollLeft = this.#x( view.from );
		}
	}

	/**
	 * Lists the tasks shown in #rows, one under the other: the tasks of a group after it, when it
	 * is open. color: the one of the group, for its tasks that have none.
	 */
	#flatten( tasks: GanttTask[], level: number, color?: string ) {
		tasks.forEach( task => {
			const row = { task, level, index: this.#rows.length, color: task.color ?? color } as GanttRow;

			// its days, when it has some
			const m = this.#measure( task );
			if( m ) {
				row.from = m.from;
				row.to = m.to;
				row.progress = m.progress;
			}

			this.#rows.push( row );

			// then the tasks of an open group, under it
			if( isGroup( task ) && task.open!==false ) {
				this.#flatten( task.children, level + 1, row.color );
			}
		} );
	}

	/**
	 * Measures a task: its days, [from, to[, and its progress; a group: those of its tasks, open
	 * or not, its progress weighted by their length (milestones left out). null: a task without
	 * start, a group without one in its tasks.
	 */
	#measure( task: GanttTask ): { from: number, to: number, progress: number } {
		if( isGroup( task ) ) {
			let from = Infinity;
			let to = -Infinity;
			let work = 0;
			let length = 0;

			// from the first start of its tasks to their last end; the progress of each by its length
			task.children.forEach( child => {
				const m = this.#measure( child );
				if( m ) {
					from = Math.min( from, m.from );
					to = Math.max( to, m.to );

					if( !child.milestone ) {
						work += m.progress * ( m.to - m.from );
						length += m.to - m.from;
					}
				}
			} );

			return isFinite( from ) ? { from, to, progress: length ? work / length : 0 } : null;
		}

		if( !task.start ) {
			return null;
		}

		// an end with hours: that hour; else the midnight after its last day. An end before the
		// start: no length
		const end = task.end ?? task.start;
		const from = toDays( task.start );
		const to = hasTime( end ) ? toDays( end ) : toDays( end ) + 1;
		return { from, to: Math.max( from, to ), progress: task.progress ?? 0 };
	}

	/**
	 * The days of the chart, [origin, end[: from the unit of the first task (its week, its day by
	 * hours, its month by months) to the end of the unit of the first line of the header after
	 * the last one (or after the last day in view), and more units until the chart fills the
	 * width of the view. The start and the end of the props win over the tasks and the view.
	 */
	#calcRange( view: GanttView ) {
		let min = Infinity;
		let max = -Infinity;

		// the days of the tasks
		this.#rows.forEach( row => {
			if( row.from!==undefined ) {
				min = Math.min( min, row.from );
				max = Math.max( max, row.to );
			}
		} );

		// the chart goes to the end of what is in view (the zoom keeps the day under the pointer),
		// but does not start before the first task for it
		if( view ) {
			max = Math.max( max, view.to );
		}

		if( this.props.start ) {
			min = toDays( this.props.start );
		}

		if( this.props.end ) {
			max = toDays( this.props.end ) + 1;
		}

		// no task: today
		if( !isFinite( min ) ) {
			min = Math.floor( toDays( new Date( ) ) );
		}

		if( !isFinite( max ) ) {
			max = min + 1;
		}

		// on whole units
		const origin = this.#floor( min );
		let end = this.#next( max );

		const width = this.#body.dom.clientWidth - this.#listWidth( );

		while( ( end - origin ) * this.#dw < width ) {
			end = this.#next( end );
		}

		return { origin, end };
	}

	/**
	 * The first day of the chart for a day: its midnight (by hours), the first of its month (by
	 * months), else its monday.
	 */
	#floor( days: number ): number {
		const date = fromDays( days );

		switch( this.#scale ) {
			case "hour": {
				return Math.floor( days );
			}
			case "month": {
				return toDays( new Date( date.getFullYear( ), date.getMonth( ), 1 ) );
			}
			default: {
				return Math.floor( toDays( date_week_start( date ) ) );
			}
		}
	}

	/**
	 * The start of the unit of the first line of the header after a day: the next day (by hours),
	 * the next year (by months), else the next month.
	 */
	#next( days: number ): number {
		const date = fromDays( days );

		switch( this.#scale ) {
			case "hour": {
				return Math.floor( days ) + 1;
			}
			case "month": {
				return toDays( new Date( date.getFullYear( ) + 1, 0, 1 ) );
			}
			default: {
				return toDays( new Date( date.getFullYear( ), date.getMonth( ) + 1, 1 ) );
			}
		}
	}

	/**
	 * The cells of the first line of the header: the days (by hours), the years (by months), else
	 * the months.
	 */
	#topCells( ): GanttCell[] {
		const cells: GanttCell[] = [];

		for( let day = this.#origin; day < this.#end; ) {
			const next = this.#next( day );
			const date = fromDays( day );

			// a cell from a unit to the next one, its text by the scale
			let text: string;
			switch( this.#scale ) {
				case "hour": {
					text = date_format( date, { weekday: "short", day: "numeric", month: "short" } );
					break;
				}
				case "month": {
					text = "" + date.getFullYear( );
					break;
				}
				default: {
					text = date_format( date, { month: "long", year: "numeric" } );
					break;
				}
			}

			cells.push( { from: day, to: next, text } );
			day = next;
		}

		return cells;
	}

	/**
	 * The cells of the second line of the header: the hours, the days, the weeks (from monday,
	 * the last one cut at the end of the chart) or the months; the week-ends marked by hours and
	 * by days.
	 */
	#bottomCells( ): GanttCell[] {
		const cells: GanttCell[] = [];

		for( let day = this.#origin; day < this.#end; ) {
			const date = fromDays( day );
			const weekend = date.getDay( )==0 || date.getDay( )==6;

			switch( this.#scale ) {
				case "hour": {
					for( let h = 0; h < 24; h++ ) {
						cells.push( { from: day + h / 24, to: day + ( h + 1 ) / 24, text: ( "" + h ).padStart( 2, "0" ), weekend } );
					}

					day++;
					break;
				}

				case "day": {
					cells.push( { from: day, to: day + 1, text: "" + date.getDate( ), weekend } );
					day++;
					break;
				}

				case "week": {
					const next = Math.min( Math.floor( toDays( date_week_start( date ) ) ) + 7, this.#end );
					cells.push( { from: day, to: next, text: "" + date_calc_weeknum( date ) } );
					day = next;
					break;
				}

				case "month": {
					const next = toDays( new Date( date.getFullYear( ), date.getMonth( ) + 1, 1 ) );
					cells.push( { from: day, to: next, text: date_format( date, { month: "short" } ) } );
					day = next;
					break;
				}
			}
		}

		return cells;
	}

	/**
	 * A cell of the header, on its days.
	 */
	#makeCell( cell: GanttCell ) {
		const el = new Component( { cls: "cell", style: this.#place( cell.from, cell.to ), content: new Component( { tag: "span", content: cell.text } ) } );
		el.setClass( "weekend", !!cell.weekend );
		return el;
	}

	/**
	 * The title of a column of the list, with its sizer; the title of its id in the language when
	 * it has none.
	 */
	#makeTitle( col: GanttColumn, index: number ) {
		const sizer = new CSizer( "right" );
		const cell = new Component( { cls: "cell " + ( col.align ?? "left" ), style: { width: `var(--gantt-col${index}-width)` }, content: [
			new Component( { tag: "span", content: col.title ?? _tr.global.gantt[col.id as keyof typeof _tr.global.gantt] } ),
			sizer,
		] } );

		// the width of the column, 24px at least; the sizer gives the cell a width: it follows its
		// column again
		sizer.on( "resize", ( ev ) => {
			this.#widths[index] = Math.max( 24, Math.round( ev.width ) );
			cell.setStyleValue( "width", `var(--gantt-col${index}-width)` );
			this.#layout( );
		} );

		// the list resized: the chart may need more days
		sizer.on( "stop", ( ) => this.#onResize( ) );
		return cell;
	}

	/**
	 * The line of a task in the list: a cell by column.
	 */
	#makeLine( row: GanttRow ) {
		const line = new Component( { cls: "row", tooltip: row.task.tooltip, content: this.#columns.map( ( col, i ) => this.#makeField( col, i, row ) ) } );

		this.#classify( line, row );
		line.setClass( "selected", row.task.id===this.#selection );
		line.setInternalData( "row", row );
		return line;
	}

	/**
	 * The cell of a task in a column of the list; in the column "title", the tree.
	 */
	#makeField( col: GanttColumn, index: number, row: GanttRow ) {
		const cell = new Component( { cls: "cell " + ( col.align ?? "left" ), style: { width: `var(--gantt-col${index}-width)` } } );

		if( col.id=="title" ) {
			// the tree: the level by the margin, the arrow of a group
			cell.addClass( "title" );
			cell.setStyle( { paddingLeft: row.level * 16 + 2 } );
			cell.setContent( [
				new Icon( { cls: "arrow", iconId: isGroup( row.task ) ? icons.chevron : undefined } ),
				new Component( { tag: "span", cls: "text", content: this.#fieldText( col, row ) } ),
			] );
		}
		else {
			cell.setContent( this.#fieldText( col, row ) );
		}

		return cell;
	}

	/**
	 * The text of a task in a column: its formatter's; else the title, the dates, the length or
	 * the progress; else the field of the task of that id ("" when it has none).
	 */
	#fieldText( col: GanttColumn, row: GanttRow ): string | UnsafeHtml {
		if( col.formatter ) {
			return col.formatter( row.task );
		}

		// the columns the Gantt knows; a milestone has no length nor progress
		const task = row.task;
		const timed = row.from!==undefined;		// a task without start has no dates

		switch( col.id ) {
			case "title": {
				return task.title;
			}
			case "start": {
				return timed ? dateText( fromDays( row.from ) ) : "";
			}
			case "end": {
				return timed ? dateText( toEnd( row.to ) ) : "";
			}
			case "duration": {
				return timed && !task.milestone ? durationText( row.to - row.from ) : "";
			}
			case "progress": {
				return timed && !task.milestone ? formatPercent( row.progress ) : "";
			}
		}

		// else a field of the task
		const value = ( task as any )[col.id];
		return value===undefined || value===null ? "" : "" + value;
	}

	/**
	 * Sets the classes of a task on its line, its lane or its bar: group, open, milestone, and its
	 * cls.
	 */
	#classify( el: Component, row: GanttRow ) {
		const task = row.task;

		el.setClass( "group", isGroup( task ) );
		el.setClass( "open", isGroup( task ) && task.open!==false );
		el.setClass( "milestone", !!task.milestone );

		if( task.cls ) {
			el.addClass( task.cls );
		}
	}

	/**
	 * Draws the grid behind the bars, a path for each: the week-ends, the lines of the rows, a
	 * line by cell of the second line of the header, a line by cell of the first, now over them.
	 * Drawn in a height of 1, that the svg stretches to the one of the chart.
	 */
	#renderGrid( top: GanttCell[], bottom: GanttCell[] ) {
		const svg = new SvgBuilder( );
		const weekends = svg.path( ).addClass( "weekend" );
		svg.path( ).addClass( "row" );			// placed by #placeRows
		const cols = svg.path( ).addClass( "col" );
		const majors = svg.path( ).addClass( "major" );

		// a line at the start of each cell of the second line; the week-ends filled
		bottom.forEach( cell => {
			const x = this.#x( cell.from );
			cols.moveTo( x, 0 ).lineTo( x, 1 );

			if( cell.weekend ) {
				const x2 = this.#x( cell.to );
				weekends.moveTo( x, 0 ).lineTo( x2, 0 ).lineTo( x2, 1 ).lineTo( x, 1 ).closePath( );
			}
		} );

		// a stronger line at the start of each cell of the first line
		top.forEach( cell => {
			const x = this.#x( cell.from );
			majors.moveTo( x, 0 ).lineTo( x, 1 );
		} );

		// now over them, placed by #placeNow
		svg.path( ).addClass( "today" );

		// as wide as the chart; the lines of the rows need its height, known once it is drawn
		this.#grid.setAttribute( "viewBox", `0 0 ${this.#x( this.#end )} 1` );
		this.#grid.setSvg( svg );
		this.#placeRows( );
		this.#placeNow( );
	}

	/**
	 * Places the lines under the rows, in the height of 1 of the grid: on the last pixel of each
	 * row, from the height of the chart, which can be more than the rows (again when it changes).
	 */
	#placeRows( ) {
		const height = this.#chart.dom.clientHeight;
		const path = this.#grid.dom.querySelector( ".row" );
		if( !height || !path ) {
			return;		// not shown yet: the resize will come
		}

		// a line by row, as wide as the chart
		const width = this.#x( this.#end );
		const d = this.#rows.map( ( row, i ) => `M0 ${( ( i + 1 ) * this.#rowHeight - 0.5 ) / height} H${width}` );
		path.setAttribute( "d", d.join( " " ) );
	}

	/**
	 * Places the line of now in the grid, when now is in the chart; again each minute, it
	 * follows the time.
	 */
	#placeNow( ) {
		const path = this.#grid.dom.querySelector( ".today" );
		const now = toDays( new Date( ) );

		if( now >= this.#origin && now < this.#end ) {
			const x = this.#x( now );
			path.setAttribute( "d", `M${x} 0 V1` );
		}
		else {
			path.removeAttribute( "d" );
		}
	}

	/**
	 * The lane of a task in the chart, with its bar when it has days.
	 */
	#makeLane( row: GanttRow ) {
		const lane = new Component( { cls: "lane" } );

		this.#classify( lane, row );
		lane.setClass( "selected", row.task.id===this.#selection );
		lane.setInternalData( "row", row );

		// no days: an empty lane
		if( row.from===undefined ) {
			return lane;
		}

		// the bar: its progress, its title
		const task = row.task;
		const content = [
			row.fill = new Component( { cls: "fill" } ),
			new Component( { cls: "label", content: task.title } ),
		];

		// the handles of the progress and of the ends; a group follows its tasks, a milestone is
		// only moved
		if( !this.#readonly && !isGroup( task ) && !task.milestone ) {
			row.fill.setContent( new Component( { cls: "handle", attrs: { "data-mode": "progress" } } ) );
			content.push(
				new Component( { cls: "handle", attrs: { "data-mode": "start" } } ),
				new Component( { cls: "handle", attrs: { "data-mode": "end" } } ),
			);
		}

		row.bar = new Component( { cls: "bar", tooltip: task.tooltip, content } );
		this.#classify( row.bar, row );
		row.bar.setInternalData( "row", row );

		// its colour: the stylesheet puts it on the bar
		if( row.color ) {
			row.bar.addClass( "colored" );
			row.bar.setStyleVariable( "--gantt-task-color", row.color );
		}

		// on its days, in its lane
		this.#placeBar( row );

		lane.setContent( row.bar );
		return lane;
	}

	/**
	 * Places a bar on its days, 2px wide at least, and fills its progress; a milestone in the
	 * middle of its days.
	 */
	#placeBar( row: GanttRow ) {
		const left = this.#x( row.from );
		const width = ( row.to - row.from ) * this.#dw;

		if( row.task.milestone ) {
			row.bar.setStyle( { left: left + width / 2 } );
		}
		else {
			row.bar.setStyle( { left, width: Math.max( width, 2 ) } );
			row.fill.setStyleValue( "width", clamp( row.progress, 0, 100 ) + "%" );
		}
	}

	/**
	 * Draws an arrow from the end of each task a task waits for to its start; around, back between
	 * the lines, when it starts before. The arrows of the task selected are marked.
	 */
	#drawLinks( ) {
		const svg = new SvgBuilder( );
		const rh = this.#rowHeight;

		this.#rows.forEach( dst => {
			if( !dst.task.deps || dst.from===undefined ) {
				return;
			}

			dst.task.deps.forEach( id => {
				const src = this.#byId.get( id );
				if( !src || src.from===undefined ) {
					return;		// in a group closed, or without dates
				}

				// from the end of the one it waits for to its start, in the middle of their lines
				const x1 = this.#linkX( src, true );
				const y1 = ( src.index + 0.5 ) * rh;
				const x2 = this.#linkX( dst, false );
				const y2 = ( dst.index + 0.5 ) * rh;

				const path = svg.path( ).moveTo( x1, y1 ).lineTo( x1 + GAP, y1 );

				// room for both gaps: down (or up) to the line of the second; else along the edge of
				// the line of the first on the side of the second, back to before the second
				if( x2 - x1 >= 2 * GAP ) {
					path.lineTo( x1 + GAP, y2 );
				}
				else {
					const y = dst.index > src.index ? ( src.index + 1 ) * rh : src.index * rh;
					path.lineTo( x1 + GAP, y ).lineTo( x2 - GAP, y ).lineTo( x2 - GAP, y2 );
				}

				// the head
				path.lineTo( x2, y2 ).moveTo( x2 - 5, y2 - 4 ).lineTo( x2, y2 ).lineTo( x2 - 5, y2 + 4 );
				path.addClass( "link" );

				if( src.task.id===this.#selection || dst.task.id===this.#selection ) {
					path.addClass( "selected" );
				}
			} );
		} );

		this.#links.setSvg( svg );
	}

	/**
	 * Where an arrow leaves a task (out: its end) or comes to it (its start), in px; the tip of
	 * the diamond for a milestone.
	 */
	#linkX( row: GanttRow, out: boolean ) {
		if( row.task.milestone ) {
			return this.#x( ( row.from + row.to ) / 2 ) + ( out ? DIAMOND : -DIAMOND );
		}

		return this.#x( out ? row.to : row.from );
	}

	/**
	 * Sets the widths: the columns of the list, the list, the chart.
	 */
	#layout( ) {
		this.#widths.forEach( ( width, i ) => {
			this.setStyleVariable( `--gantt-col${i}-width`, width + "px" );
		} );

		const list = this.#listWidth( );
		this.setStyleVariable( "--gantt-list-width", list + "px" );
		this.#body.setStyleValue( "gridTemplateColumns", `${list}px ${this.#x( this.#end )}px` );
	}

	/**
	 * The width of the list, in px: the sum of its columns.
	 */
	#listWidth( ) {
		return this.#widths.reduce( ( sum, width ) => sum + width, 0 );
	}

	/**
	 * A day in the chart, in px from its left.
	 */
	#x( days: number ) {
		return ( days - this.#origin ) * this.#dw;
	}

	/**
	 * The left and the width of the days [from, to[ in the chart, in px.
	 */
	#place( from: number, to: number ) {
		return { left: this.#x( from ), width: ( to - from ) * this.#dw };
	}

	/**
	 * The days in view when a day is at x px from the left of the chart in view.
	 */
	#viewAt( day: number, x: number ): GanttView {
		const from = day - x / this.#dw;
		return { from, to: from + ( this.#body.dom.clientWidth - this.#listWidth( ) ) / this.#dw };
	}

	/**
	 * The days in view; null before the first render.
	 */
	#view( ): GanttView {
		if( this.#origin===undefined ) {
			return null;
		}

		return this.#viewAt( this.#origin + this.#body.dom.scrollLeft / this.#dw, 0 );
	}

	/**
	 * Draws the chart again when the view needs other days (not during a drag); else places the
	 * lines of the rows for the height of the chart.
	 */
	#onResize( ) {
		if( !this.#drag && this.#calcRange( this.#view( ) ).end!=this.#end ) {
			this.#render( );
		}
		else {
			this.#placeRows( );		// the height of the chart: the lines of the rows in the grid
		}
	}

	/**
	 * Ctrl+wheel on the chart or its header: changes the width of a day, the day under the pointer
	 * stays under it; when the first day of the chart would come after the left of the view, it
	 * stays at the left, and with an end in the props, its last day stays at the right. On the
	 * list, the browser zooms the page. Fires scaleChange when the scale follows.
	 */
	#onWheel( ev: WheelEvent ) {
		if( !ev.ctrlKey || this.#drag ) {
			return;
		}

		// the pointer on the list: left to the browser
		const body = this.#body.dom;
		const x = ev.clientX - body.getBoundingClientRect( ).left - this.#listWidth( );	// from the left of the chart in view
		if( x < 0 ) {
			return;
		}

		ev.preventDefault( );

		// a deltaY of 100: a day 1.25 times wider or narrower, within the limits of the zoom
		const dw = clamp( this.#dw * Math.exp( -ev.deltaY / 450 ), MIN_DW, MAX_DW );
		if( dw==this.#dw ) {
			return;
		}

		// the day of the last notch while neither the pointer nor the scroll moved: not the one of
		// the scroll, rounded to the pixel at each notch
		let day = this.#origin + ( body.scrollLeft + x ) / this.#dw;
		const last = this.#zoom;
		if( last && last.x==x && last.scroll==body.scrollLeft ) {
			day = last.day;
		}

		// the scale follows the width of a day
		const scale = scaleOf( dw );
		const changed = scale!=this.#scale;

		// drawn again with the day under the pointer; remembered for the next notch
		this.#scale = scale;
		this.#dw = dw;
		this.#render( this.#viewAt( day, x ) );
		this.#zoom = { day, x, scroll: body.scrollLeft };

		if( changed ) {
			this.fire( "scaleChange", { scale } );
		}
	}

	// ### SELECTION ############################################################################

	/**
	 * Selects a row (undefined or null: none): its line, its lane and its arrows marked.
	 * notify: fires selectionChange; nothing when the selection does not change.
	 */
	#select( row: GanttRow, notify: boolean ) {
		const id = row ? row.task.id : undefined;
		if( id===this.#selection ) {
			return;
		}

		// the old one unmarked, when it is shown
		const old = this.#byId.get( this.#selection );
		if( old ) {
			old.line.removeClass( "selected" );
			old.lane.removeClass( "selected" );
		}

		// the new one marked, and the arrows of both drawn again
		this.#selection = id;

		if( row ) {
			row.line.addClass( "selected" );
			row.lane.addClass( "selected" );
		}

		this.#drawLinks( );

		if( notify ) {
			this.fire( "selectionChange", { selection: row ? [ id ] : [], empty: !row } );
		}
	}

	/**
	 * Scrolls the body up or down, the least, to show the line of a row under the header.
	 */
	#ensureVisible( row: GanttRow ) {
		const body = this.#body.dom;
		const head = this.#head.getBoundingRect( ).height;
		const top = row.index * this.#rowHeight;

		if( top < body.scrollTop ) {
			body.scrollTop = top;
		}
		else if( head + top + this.#rowHeight > body.scrollTop + body.clientHeight ) {
			body.scrollTop = head + top + this.#rowHeight - body.clientHeight;
		}
	}

	/**
	 * Opens a closed group, closes an open one (written in its task) and draws again; no event.
	 */
	#toggle( row: GanttRow ) {
		row.task.open = row.task.open===false;
		this.#render( );
	}

	/**
	 * The row of the line of the list or of the lane of the chart an event is on; null: none.
	 */
	#rowOf( ev: Event ): GanttRow {
		const el = Component.closest( ev.target as Element, ".row, .lane" );
		if( el && this.contains( el ) ) {
			return el.getInternalData<GanttRow>( "row" );
		}

		return null;
	}

	/**
	 * A click on a task selects it and fires click; on the arrow of a group, opens or closes it.
	 */
	#onClick( ev: MouseEvent ) {
		const row = this.#rowOf( ev );
		if( !row ) {
			return;
		}

		// the arrow of a group: no selection, no click
		if( isGroup( row.task ) && Component.closest( ev.target as Element, ".arrow" ) ) {
			this.#toggle( row );
			return;
		}

		// else selected, and told
		this.#select( row, true );
		this.fire( "click", { context: row.task } );
	}

	/**
	 * A double click on a task fires dblClick; not on the arrow of a group.
	 */
	#onDblClick( ev: MouseEvent ) {
		const row = this.#rowOf( ev );
		if( row && !Component.closest( ev.target as Element, ".arrow" ) ) {
			this.fire( "dblClick", { context: row.task } );
		}
	}

	/**
	 * The menu of the browser never shows; on a task: selects it and fires contextMenu.
	 */
	#onContextMenu( ev: MouseEvent ) {
		ev.preventDefault( );

		const row = this.#rowOf( ev );
		if( row ) {
			this.#select( row, true );
			this.fire( "contextMenu", { uievent: ev, context: row.task } );
		}
	}

	/**
	 * Up, down, home, end: select a task (selectionChange); right opens a group, left closes it,
	 * or goes back to the group of the task. Other keys are left to the browser.
	 */
	#onKey( ev: KeyboardEvent ) {
		const rows = this.#rows;
		const cur = this.#byId.get( this.#selection );
		let next: GanttRow;

		// the row to select, or the group to open or close
		switch( ev.key ) {
			case "ArrowDown": {
				next = rows[cur ? cur.index + 1 : 0];
				break;
			}
			case "ArrowUp": {
				next = rows[cur ? cur.index - 1 : 0];
				break;
			}
			case "Home": {
				next = rows[0];
				break;
			}
			case "End": {
				next = rows[rows.length - 1];
				break;
			}

			case "ArrowRight": {
				if( cur && isGroup( cur.task ) && cur.task.open===false ) {
					this.#toggle( cur );
				}

				break;
			}

			case "ArrowLeft": {
				if( cur && isGroup( cur.task ) && cur.task.open!==false ) {
					this.#toggle( cur );
				}
				else if( cur ) {
					next = rows.slice( 0, cur.index ).reverse( ).find( row => row.level < cur.level );
				}

				break;
			}

			default: {
				return;
			}
		}

		// the key is the Gantt's, even with nothing to do; the row selected and shown
		ev.preventDefault( );

		if( next ) {
			this.#select( next, true );
			this.#ensureVisible( next );
		}
	}

	// ### DRAG #################################################################################

	/**
	 * Takes the bar under the pointer: to move it, stretch it by an end, or set its progress by
	 * the mark under it. Nothing changes before the pointer went 3px away: a click stays a click.
	 */
	#onPointerDown( ev: PointerEvent ) {
		if( ev.button!=0 || this.#readonly ) {
			return;
		}

		// the bar of a task, not of a group, which follows its tasks
		const bar = Component.closest( ev.target as Element, ".bar" );
		if( !bar || !this.contains( bar ) || bar.hasClass( "group" ) ) {
			return;
		}

		// by a handle: an end or the progress; else the whole bar
		let mode: GanttDrag["mode"] = "move";
		const handle = Component.closest( ev.target as Element, ".handle" );
		if( handle ) {
			mode = handle.getData( "mode" ) as GanttDrag["mode"];
		}

		// taken as it is, to put it back
		const row = bar.getInternalData<GanttRow>( "row" );
		this.#drag = { row, mode, x: ev.clientX, from: row.from, to: row.to, progress: row.progress, moved: false };
	}

	/**
	 * Moves the bar taken, one of its ends or its progress, with the pointer; once it went 3px
	 * away, the pointer is captured and the task selected (selectionChange).
	 */
	#onPointerMove( ev: PointerEvent ) {
		const drag = this.#drag;
		if( !drag ) {
			return;
		}

		const dx = ev.clientX - drag.x;

		if( !drag.moved ) {
			// the button let go out of the chart, before any capture: no drag
			if( !( ev.buttons & 1 ) ) {
				this.#drag = null;
				return;
			}

			if( Math.abs( dx ) < 3 ) {
				return;
			}

			// 3px away: a drag
			drag.moved = true;
			this.#chart.setCapture( ev.pointerId );
			this.addClass( drag.mode=="move" ? "moving" : "sizing" );
			this.#select( drag.row, true );
		}

		// by the hour, else by the day
		const steps = this.#scale=="hour" ? 24 : 1;
		const snap = ( days: number ) => Math.round( days * steps ) / steps;

		// the step before a day, or after it: the one next to it when it is on a step
		// (1e-6: the rounding of the computations, as isWhole)
		const stepBefore = ( days: number ) => Math.ceil( days * steps - 1e-6 ) / steps - 1 / steps;
		const stepAfter = ( days: number ) => Math.floor( days * steps + 1e-6 ) / steps + 1 / steps;

		const days = dx / this.#dw;
		const row = drag.row;

		switch( drag.mode ) {
			case "move": {
				const delta = snap( days );
				row.from = drag.from + delta;
				row.to = drag.to + delta;
				break;
			}

			// an end stops on the step next to the other one
			case "start": {
				row.from = Math.min( snap( drag.from + days ), stepBefore( drag.to ) );
				break;
			}

			case "end": {
				row.to = Math.max( snap( drag.to + days ), stepAfter( drag.from ) );
				break;
			}

			// the width of the bar is 100%
			case "progress": {
				const width = ( drag.to - drag.from ) * this.#dw;
				row.progress = Math.round( clamp( drag.progress + dx / width * 100, 0, 100 ) );
				break;
			}
		}

		// the bar and its arrows follow; the task is written on release
		this.#placeBar( row );
		this.#drawLinks( );
	}

	/**
	 * Ends a drag: fires change before the new values are written in the task;
	 * ev.preventDefault( ) puts the bar back. A click without a drag does nothing here.
	 */
	#onPointerUp( ev: PointerEvent ) {
		const drag = this.#drag;
		this.#drag = null;

		if( !drag || !drag.moved ) {
			return;
		}

		// the drag over before the capture is released: the lostpointercapture finds none
		this.#chart.releaseCapture( ev.pointerId );
		this.removeClass( "moving sizing" );

		// told before it is written
		const row = drag.row;
		const task = row.task;
		const change: EvGanttChange = { task, start: fromDays( row.from ), end: toEnd( row.to ), progress: row.progress };
		this.fire( "change", change );

		if( change.defaultPrevented ) {
			this.#restore( drag );
			return;
		}

		// written in the task, then all drawn again: its group, its columns and its arrows follow
		if( drag.mode=="progress" ) {
			task.progress = change.progress;
		}
		else {
			task.start = change.start;
			task.end = change.end;
		}

		this.#render( );
	}

	/**
	 * The browser took the pointer (a touch, a gesture) or the capture was lost: the bar goes back.
	 * After a pointerup the drag is already over: the capture it releases changes nothing.
	 */
	#onPointerCancel( ) {
		const drag = this.#drag;
		this.#drag = null;

		if( drag && drag.moved ) {
			this.removeClass( "moving sizing" );
			this.#restore( drag );
		}
	}

	/**
	 * Puts a bar back as it was when the drag took it, and its arrows.
	 */
	#restore( drag: GanttDrag ) {
		const row = drag.row;
		row.from = drag.from;
		row.to = drag.to;
		row.progress = drag.progress;

		this.#placeBar( row );
		this.#drawLinks( );
	}
}
