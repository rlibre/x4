/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file calendar.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, EvChange, Flex } from '../../core/component'
import { date_clone, date_hash, date_week_start, formatIntlDate, Point, unsafeHtml } from "../../core/core_tools"
import { _tr } from '../../core/core_i18n';
import { EventCallback } from '../../core/core_events';

import { Button } from '../button/button';
import { Label } from '../label/label';
import { HBox, VBox } from '../boxes/boxes'
import { Menu, MenuItem } from '../menu/menu';

import "./calendar.module.scss"

import icon_prev from "./chevron-left-sharp-light.svg";
import icon_today from "./calendar-check-sharp-light.svg";
import icon_next from "./chevron-right-sharp-light.svg";

interface CalendarEventMap extends ComponentEvents {
	change?: EvChange;
}

interface CalendarProps extends ComponentProps {
	date?: Date;	// the date selected at start, and its month shown (today by default)
	minDate?: Date;	// the first day that can be chosen; none: no limit
	maxDate?: Date;	// the last day that can be chosen; none: no limit

	change?: EventCallback<EvChange>; // shortcut to events: { change: ... }
}

/**
 * A month calendar: a click on a day selects it; the header changes the month and the year.
 *
 * fires:
 * 		change ( value = the Date clicked )
 *
 * @cssvar
 * ```
 * --calendar-btn-background
 * --calendar-btn-color
 * --calendar-btn-color-hover
 * --calendar-week-color
 * --calendar-week-color-hover
 * --calendard-day-background-hover
 * --calendard-day-color-hover
 * --calendar-sel-background
 * --calendar-sel-color
 * --calendar-today-background
 * --calendar-today-color
 * --calendar-today-border
 * --calendar-header-color
 * --calendar-out-color
 * --calendar-disabled-background
 * --calendar-day-color
 * ```
 */
export class Calendar extends VBox<CalendarProps, CalendarEventMap>
{
	static classPrefix = "x4";

	#date: Date;		// the selected date; its month is shown

	/**
	 * Builds the calendar on props.date (today by default), kept between minDate and maxDate.
	 */
	constructor(props: CalendarProps) {
		super(props);

		// the change handler of the props; the date is copied: the calendar never changes the
		// one it was given
		this.mapPropEvents( props, 'change' );
		this.#date = this.#clamp( props.date ? date_clone( props.date ) : new Date() );

		this.#update( );
	}

	/**
	 * Rebuilds the whole content: the header, the day names, then the weeks of the month of the
	 * selected date.
	 * @ignore
	 */
	#update( ) {

		// the first line: the week of the 1st, from its monday
		let month_start = date_clone(this.#date);
		month_start.setDate(1);

		let dte = date_week_start(month_start);

		// the days compared by their hash (year, month, day), the time left out
		let selection = date_hash( this.#date );
		let today = date_hash( new Date() );

		// the last day of the month: day 0 of the next one
		let month_end = date_clone(this.#date);
		month_end.setDate(1);
		month_end.setMonth(month_end.getMonth() + 1);
		month_end.setDate(0);

		let end_of_month = date_hash(month_end);

		let rows: HBox[] = [];

		// the header: the month and the year open a menu to choose them; previous, today, next
		let header = new HBox({
			cls: 'month-sel',
			content: [
				new Label({
					cls: 'month',
					text: formatIntlDate(this.#date, 'O'),
					dom_events: {
						click: () => this.#choose('month')
					}
				}),
				new Label({
					cls: 'year',
					text: formatIntlDate(this.#date, 'Y'),
					dom_events: {
						click: () => this.#choose('year')
					}
				}),
				new Flex( ),
				new Button({ icon: icon_prev, click: () => this.#next(false) } ),
				new Button({ icon: icon_today, click: () => this.setDate( new Date() ), tooltip: _tr.global.today } ),
				new Button({ icon: icon_next, click: () => this.#next(true) } )
			]
		});

		rows.push(header);

		// the line of the day names, under an empty week number cell
		let day_names = [];

		day_names.push(new HBox({
			cls: 'weeknum cell',
		}));

		// from monday: day_short starts on sunday
		for (let d = 0; d < 7; d++) {
			day_names.push(new Label({
				cls: 'cell',
				text: _tr.global.day_short[(d + 1) % 7]
			}));
		}

		rows.push(new HBox({
			cls: 'week header',
			content: day_names
		}));

		// the limits, as day hashes; null: no limit
		let cmonth = this.#date.getMonth();
		const { minDate, maxDate } = this.props;
		const min_hash = minDate ? date_hash( minDate ) : null;
		const max_hash = maxDate ? date_hash( maxDate ) : null;

		// the weeks, until the one of the last day of the month
		let first = true;

		while (date_hash(dte) <= end_of_month) {

			// a week starts with its number
			let days: Component[] = [
				new HBox({ cls: 'weeknum cell', content: new Component({ tag: 'span', content: formatIntlDate(dte, 'w') }) })
			];

			// then its 7 days, marked: selected, today, out of the month
			for (let d = 0; d < 7; d++) {

				let cls = 'cell day';
				if (date_hash(dte) == selection) {
					cls += ' selection';
				}

				if (date_hash(dte) == today) {
					cls += ' today';
				}

				if (dte.getMonth() != cmonth) {
					cls += ' out';
				}

				// out of minDate..maxDate: shown, not chosen
				const hash = date_hash( dte );
				const off = (min_hash!==null && hash < min_hash) || (max_hash!==null && hash > max_hash);
				if( off ) {
					cls += ' disabled';
				}

				// the day, on its own copy of the date: dte moves on to the next day
				const mkItem = ( dte: Date ) => {
					return new HBox({
						cls,
						flex: 1,
						content: new Component({
							cls: "text",
							content: unsafeHtml( `<span>${formatIntlDate(dte, 'd')}</span>` ),
						}),
						dom_events: off ? undefined : {
							click: () => this.#select(dte)
						}
					})
				}

				days.push( mkItem( date_clone( dte ) ) );

				dte.setDate(dte.getDate() + 1);
				first = false;
			}

			rows.push(new HBox({
				cls: 'week',
				flex: 1,
				content: days
			}));
		}

		this.setContent(rows);
	}

	/**
	 * Selects the date clicked, fires `change`, and shows it.
	 */
	#select(date: Date) {
		this.#date = date;
		this.fire('change', {value:date} );
		this.#update();
	}

	/**
	 * Shows the next month (n true) or the previous one; no event.
	 */
	#next(n: boolean) {
		this.#goto( this.#date.getFullYear( ), this.#date.getMonth() + (n ? 1 : -1) );
	}

	/**
	 * Shows another month, the date selected in it; no event. The day is kept, not past the end
	 * of the month (31 January → 28 February), and the date stays between minDate and maxDate.
	 * month: 0 to 11; -1 and 12 are the months of the years around.
	 */
	#goto( year: number, month: number ) {
		// from the 1st, so that the month does not overflow into the next one
		const day = this.#date.getDate( );
		const d = date_clone( this.#date );
		d.setDate( 1 );
		d.setFullYear( year, month );		// month 12: January of the next year

		// the day kept, or the last day of a shorter month
		d.setDate( Math.min( day, new Date( d.getFullYear( ), d.getMonth( )+1, 0 ).getDate( ) ) );

		this.#date = this.#clamp( d );
		this.#update( );
	}

	/**
	 * Returns d brought between minDate and maxDate: a copy of the limit passed, d itself
	 * otherwise.
	 */
	#clamp( d: Date ) {
		const { minDate, maxDate } = this.props;
		if( minDate && d < minDate ) {
			return date_clone( minDate );
		}

		if( maxDate && d > maxDate ) {
			return date_clone( maxDate );
		}

		return d;
	}

	/**
	 * Opens a menu of the months or of the years that can be shown, at the top left corner of
	 * the calendar; a choice shows that month.
	 */
	#choose(type: 'month' | 'year') {

		let items: MenuItem[] = [];

		if (type == 'month') {
			// the months of the year shown that have days between minDate and maxDate (as year * 12 + month)
			const year = this.#date.getFullYear( );
			const { minDate, maxDate } = this.props;
			const first = minDate ? minDate.getFullYear( ) * 12 + minDate.getMonth( ) : -Infinity;
			const last = maxDate ? maxDate.getFullYear( ) * 12 + maxDate.getMonth( ) : Infinity;

			for (let m = 0; m < 12; m++) {
				if( year * 12 + m < first || year * 12 + m > last ) {
					continue;
				}

				items.push(({
					text: _tr.global.month_long[m],
					click: () => {
						this.#goto( this.#date.getFullYear( ), m );
					}
				}));
			}
		}
		else if (type == 'year') {

			// the years between minDate and maxDate (1900 to 2037 without them), the latest first
			let min = this.props.minDate?.getFullYear() ?? 1900;
			let max = this.props.maxDate?.getFullYear() ?? 2037;

			for (let m = max; m >= min; m--) {
				items.push({
					text: '' + m,
					click: () => {
						this.#goto( m, this.#date.getMonth( ) );
					}
				});
			}
		}

		// the menu over the calendar
		let menu = new Menu({
			items
		});

		let rc = this.getBoundingRect();
		menu.displayAt(rc.left, rc.top);
	}

	/**
	 * The selected date, as a copy: the calendar and its caller do not share the object.
	 */
	getDate() {
		return date_clone( this.#date );
	}

	/**
	 * Selects a copy of date, kept between minDate and maxDate, and shows its month; no event.
	 */
	setDate(date: Date) {
		const copy = date_clone( date );
		this.#date = this.#clamp( copy );
		this.#update();
	}
}
