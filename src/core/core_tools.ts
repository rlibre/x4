/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_tools.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { _tr, _setLocale, getCurrentLocale, getCurrentCurrency } from "./core_i18n.js";

// todo: split into 2 files
//	core_tools & core_dom_tools
// the functions that need a browser (the DOM):
//		isFeatureAvailable → "EyeDropper" in window
//		asap → requestAnimationFrame (does not exist in Node; Deno has it)
//		beep → new Audio(...) + .play()
//		getScrollbarSize → document.createElement, document.body
//		getGlobalZoom → window.getComputedStyle, document.body
//		getSystemMetrics → calls the two above
//		setWaitCursor → document.body.style
//		getFocusableElements → root.querySelectorAll, HTMLElement
//		saveFile → document.createElement, URL.createObjectURL
//		Element as a parameter type (DOM lib)

/**
 * True when val is a string (a primitive, not a String object).
 */
export function isString(val: any): val is string {
	return typeof val === 'string';
}

/**
 * True when v is a finite number: NaN and Infinity give false.
 */
export function isNumber(v: any): v is number {
	return typeof v === 'number' && isFinite(v);
}

/**
 * True when val is an array.
 */
export function isArray(val: any): val is any[] {
	return val instanceof Array;
}

/**
 * True when val is a function.
 */
export function isFunction(val: any): val is Function {
	return val instanceof Function;
}

/**
 * True when v is a valid date: an invalid Date (from a bad text) gives false.
 */
export function isDate(v: unknown): v is Date {
	return v instanceof Date && !isNaN(v.getTime());
}

/**
 * True when value is a plain object: made by `{ }`, `new Object( )` or `Object.create( null )`,
 * not an instance of a class, an array or a date.
 */
export function isPlainObject(value: unknown): value is Record<string, any> {
	  if (typeof value !== 'object' || value === null) {
		return false;
	}

	return Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null;
}

/**
 * The type of a class whose instances are P: what `new` accepts.
 */
export type Constructor<P> = {
	new(...params: any[]): P;
};

/**
 * A text that is HTML, written as it is where a plain string would be escaped: the code that
 * makes it answers for its safety.
 * @example
 * label.setText( unsafe`<b>Bold</b> text` );
 * label.setText( new UnsafeHtml( "<b>Bold</b> text" ) );
 */
export class UnsafeHtml extends String {
	/**
	 * Wraps value, taken as HTML.
	 */
	constructor(value: string) {
		super(value);
	}
}

/**
 * Wraps x as HTML, written as it is: same as `new UnsafeHtml( x )`.
 */
export function unsafeHtml(x: string): UnsafeHtml {
	return new UnsafeHtml(x);
}

/**
 * Template tag that builds HTML: the text of the template is kept as it is, the values put in
 * it are escaped, except the UnsafeHtml ones; an array puts its items one after the other.
 * It can be nested:
 * const value = "hello";
 * const t = unsafe`<b>${ value }</b>`; // value escaped
 * const result = unsafe`<i> ${ t } ${ [t,t,t] } </i>`
 * const result2 = unsafe`<i> ${ [t,t,t,"world"] } </i>`    // an array can mix both
 */
export function unsafe(strings: TemplateStringsArray, ...values: any[]): UnsafeHtml {

	// the text of a value: HTML kept, anything else escaped
	const resolve = ( value: any ) : string | UnsafeHtml => {
		// nothing to write: null, undefined (after the last part of the template)
		if( value===undefined || value===null ) {
			return "";
		}

		// an array: each item resolved, then joined
		if( isArray( value ) ) {
			return value.map( resolve ).join( '' );
		}

		if ( value instanceof UnsafeHtml ) {
			return value.toString();
		}

		// a string, a number, a boolean...: its text, escaped
		return sanitizeHtml( String( value ) );
	}

	// each part of the template followed by its value
	const result = strings.reduce((acc, str, i) => {
		return acc + str + resolve( values[i] );
	}, '');

	return new UnsafeHtml(result);
}

/**
 * The value v, kept between min and max (both included).
 */
export function clamp<T>(v: T, min: T, max: T): T {
	if (v < min) {
		return min;
	}

	if (v > max) {
		return max;
	}

	return v;
}

/**
 * A rectangle: its top left corner and its size.
 */
export interface IRect {
	left: number;
	top: number;
	height: number;
	width: number;
}

/**
 * A rectangle with its computations; the methods that change it return it, to chain them.
 */
export class Rect implements IRect {
	left: number;		// the x of the left side
	top: number;		// the y of the top side
	height: number;		// may be < 0 before normalize( )
	width: number;		// may be < 0 before normalize( )

	/**
	 * Builds a rectangle from its four values or from another one (copied); without argument,
	 * its four values are undefined.
	 */
	constructor();
	constructor(l: number, t: number, w: number, h: number);
	constructor(l: Rect);
	constructor(l?: number | IRect, t?: number, w?: number, h?: number) {
		if (l !== undefined) {
			if (isNumber(l)) {
				this.left = l;
				this.top = t;
				this.width = w;
				this.height = h;
			}
			else {
				Object.assign(this, l);
			}
		}
	}

	/**
	 * The x of the right side: left + width.
	 */
	get right() {
		return this.left + this.width;
	}

	/**
	 * The y of the bottom side: top + height.
	 */
	get bottom() {
		return this.top + this.height;
	}

	/**
	 * True when a point is in the rectangle (its right and bottom sides excluded), or when a
	 * rectangle is all inside it (sides included).
	 */
	contains(pt: Point): boolean;
	contains(rc: Rect): boolean;
	contains(arg: any): boolean {
		if (arg instanceof Rect) {
			return arg.left >= this.left && arg.right <= this.right && arg.top >= this.top && arg.bottom <= this.bottom;
		}
		else {
			return arg.x >= this.left && arg.x < this.right && arg.y >= this.top && arg.y < this.bottom;
		}
	}

	/**
	 * True when both rectangles overlap or share a side.
	 */
	touches(rc: Rect): boolean {
		if (this.left > rc.right || this.right < rc.left || this.top > rc.bottom || this.bottom < rc.top) {
			return false;
		}

		return true;
	}

	/**
	 * Makes a negative width or height positive, the rectangle covering the same area.
	 */
	normalize(): this {
		let w = this.width,
			h = this.height;

		// a negative size: the side moves to the other end
		if (w < 0) {
			this.left += w;
			this.width = -w;
		}

		if (h < 0) {
			this.top += h;
			this.height = -h;
		}

		return this;
	}

	/**
	 * Grows the rectangle by dx on the left and on the right, by dy on the top and on the bottom
	 * (dx when not given); negative values shrink it.
	 */
	inflate( dx: number, dy?: number ) {
		if( dy===undefined ) {
			dy = dx;
		}

		this.left -= dx;
		this.width += dx+dx;
		this.top -= dy;
		this.height += dy+dy;

		return this;
	}

	/**
	 * Multiplies its position and its size by scale.
	 */
	scale( scale: number ) {
		this.left *= scale;
		this.top *= scale;
		this.width *= scale;
		this.height *= scale;

		return this;
	}

	/**
	 * Moves its top left corner to x, y; the size is kept.
	 */
	moveTo( x: number, y: number ) {
		this.left = x;
		this.top = y;

		return this;
	}
}

/**
 * A point.
 * TODO: name it IPoint
 */
export interface Point {
	x: number;
	y: number;
}

/**
 * A size.
 * TODO: name it ISize
 */
export interface Size {
	w: number;		// the width
	h: number;		// the height
}

/**
 * The largest rectangle with the proportions of innerRect that fits in outerRect less margin
 * on each side, centered in it: a new rectangle; innerRect gives only its proportions.
 */
export function centerRect(innerRect: IRect, outerRect: IRect, margin: number = 0): IRect {

	// the room left inside the margins
	const owidth  = outerRect.width - 2 * margin;
	const oheight = outerRect.height - 2 * margin;

	const ratio = innerRect.width / innerRect.height;

	// the whole width first; too high: the whole height
	let nwidth = owidth;
	let nheight = owidth / ratio;

	if (nheight > oheight) {
		nheight = oheight;
		nwidth = oheight * ratio;
	}

	// centered in the outer rectangle
	const newLeft = outerRect.left + (outerRect.width - nwidth) / 2; 
	const newTop  = outerRect.top + (outerRect.height - nheight) / 2;

	return { left: newLeft, top: newTop, width: nwidth, height: nheight };
}

/**
 * The base of the interfaces a component gives by name.
 * @see queryInterface
 */
export interface IComponentInterface {
}

/**
 * Interface "form-element": a field whose value is read and written as a whole.
 */
export interface IFormElement extends IComponentInterface {
	getRawValue(): any;
	setRawValue(v: any): void;
	isValid(): boolean;
}

/**
 * Interface "tab-handler": a component that moves the focus itself on Tab and Shift+Tab.
 */
export interface ITabHandler extends IComponentInterface {
	focusNext(next: boolean): boolean;	// next false: backward; returns true when it took the key (its default is prevented)
}

/**
 * Interface "tip-handler": a component that gives the text of its tooltip.
 */
export interface ITipHandler extends IComponentInterface {
	getTip(): string;
}

/**
 * The features isFeatureAvailable can test.
 */
interface Features {
	eyedropper: 1,		// the EyeDropper API: picks a color on the screen
}

/**
 * True when the browser offers the feature.
 */
export function isFeatureAvailable(name: keyof Features): boolean {
	switch (name) {
		case "eyedropper": {
			return "EyeDropper" in window;
		}
	}

	return false;
}

/**
 * Named timeouts and intervals: setting a name again replaces its timer.
 */
export class Timer {

	protected _timers: Map<string, any>;		// the running timers by name; not made until the first one

	/**
	 * Calls callback once after time ms; a timer of the same name is stopped first. Returns the
	 * id of setTimeout.
	 */
	setTimeout(name: string, time: number, callback: Function) {
		// the map made on the first timer; else the previous timer of that name stopped
		if (!this._timers) {
			this._timers = new Map();
		}
		else {
			this.clearTimeout(name);
		}

		// the name forgotten before the call: the callback may set it again
		const tm = setTimeout( ( ) => {
			this._timers?.delete( name );
			callback( );
		}, time);

		this._timers.set(name, tm);
		return tm;
	}

	/**
	 * Stops the timeout of that name, if it runs.
	 */
	clearTimeout(name: string) {
		if (this._timers && this._timers.has(name)) {
			clearTimeout(this._timers.get(name));
			this._timers.delete(name);
		}
	}

	/**
	 * Calls callback every time ms; a timer of the same name is stopped first. Returns the id of
	 * setInterval.
	 */
	setInterval(name: string, time: number, callback: Function) {
		// the map made on the first timer; else the previous timer of that name stopped
		if (!this._timers) {
			this._timers = new Map();
		}
		else {
			this.clearInterval(name);
		}

		const tm = setInterval(callback, time);
		this._timers.set(name, tm);

		return tm;
	}

	/**
	 * Stops the interval of that name, if it runs.
	 */
	clearInterval(name: string) {
		if (this._timers && this._timers.has(name)) {
			clearInterval(this._timers.get(name));
			this._timers.delete(name);
		}
	}

	/**
	 * Stops every timer of this object, intervals included (the browser clears both kinds with
	 * clearTimeout).
	 */
	clearAllTimeouts() {
		this._timers?.forEach(t => {
			clearTimeout(t);
		});

		this._timers = null;
	}

	/**
	 * Calls callback once, time ms after the last call of debounce with that name.
	 */
	debounce( name: string, time: number, callback: Function ) {
		this.setTimeout( name, time, callback );
	}
}

/**
 * Calls callback before the next repaint of the browser (requestAnimationFrame); returns its id.
 */
export function asap(callback: () => void) {
	return requestAnimationFrame(callback);
}

/**
 * Calls callback once after ms milliseconds (setTimeout); returns its id.
 */
export function oneshot(callback: () => void, ms = 0) {
	return setTimeout(callback, ms);
}

// ### STRING UTILS ###############################################################################

/**
 * The text of what, filled with ch up to size characters: size < 0 fills on the left (pad( 7, -2 )
 * gives "07"), size > 0 on the right. A longer text is not cut.
 */
export function pad(what: any, size: number, ch: string = '0') {

	// its text
	let value: string;

	if (!isString(what)) {
		value = '' + what;
	}
	else {
		value = what;
	}

	// the sign of size gives the side
	if (size > 0) {
		return value.padEnd(size, ch);
	}
	else {
		return value.padStart(-size, ch);
	}
}

/**
 * The format with each {n} replaced by the argument n (from 0); a {n} without its argument is
 * kept.
 * @example
 * console.log( sprintf( 'here is arg 1 {1} and arg 0 {0}', 'argument 0', 'argument 1' ) )
 */
export function sprintf(format: string, ...args: any[]) {
	return format.replace(/{(\d+)}/g, function (match, index) {
		return typeof args[index] != 'undefined' ? args[index] : match;
	});
}

/**
 * A name in kebab case: words in lower case joined by "-" (the inverse of camelCase).
 * theThingToCase -> the-thing-to-case
 */
export function pascalCase(string: string): string {

	let result = string;

	// a space before each capital that follows a small letter, then all in lower case; any
	// other character than a letter, a digit or "-" becomes a space
	result = result.replace(/([a-z])([A-Z])/g, "$1 $2");
	result = result.toLowerCase();
	result = result.replace(/[^- a-z0-9]+/g, ' ');

	if (result.indexOf(' ') < 0) {
		return result;
	}

	// the spaces become "-", except at both ends
	result = result.trim();
	return result.replace(/ /g, '-');
}

/**
 * A name in camel case: the text in lower case, each character after a run of other characters
 * than letters and digits in upper case, the run taken off.
 * the-thing to_case -> theThingToCase
 */
export function camelCase(text: string) {
	let result = text.toLowerCase();
	result = result.replace(/[^a-zA-Z0-9]+(.)/g, (m, chr) => {
		return chr.toUpperCase();
	});
	return result;
}

// ### DATES ###############################################################################

/**
 * Forces the locale of the formats (see Application.setLocale); the currency does not change.
 * @param locale - empty or null: back to the locale of the language
 */
export function _date_set_locale(locale: string) {
	_setLocale( locale );
}

/**
 * A date as text: with options, the ones of Intl.DateTimeFormat in the current locale;
 * without, the format of the language (_tr.global.date_format)
 * @example
 * let date = new Date( );
 * let options = { day: 'numeric', month: 'long', year: 'numeric' };
 * let text = date_format( date, options );
 */
export function date_format(date: Date, options?: Intl.DateTimeFormatOptions): string {
	if( options ) {
		return new Intl.DateTimeFormat( getCurrentLocale( ), options ).format( date );
	}

	return formatIntlDate(date);
}

// ### FORMATS ###################################################################

// numbers, amounts and dates in the current locale (the one of the language, or the one
// Application.setLocale forced): the objects of Intl, made once by locale and options
const intl_formats = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>( );

/**
 * The Intl.NumberFormat of options in the current locale, made on the first call.
 * key: names options, unique among the formats of this file.
 */
function numberFormat( key: string, options: Intl.NumberFormatOptions ) {
	// one format by locale and key: a change of locale makes new ones
	const locale = getCurrentLocale( );
	const id = locale + "|" + key;
	let fmt = intl_formats.get( id ) as Intl.NumberFormat;
	if( !fmt ) {
		fmt = new Intl.NumberFormat( locale, options );
		intl_formats.set( id, fmt );
	}

	return fmt;
}

/**
 * The Intl.DateTimeFormat of options in the current locale, made on the first call.
 * key: names options, unique among the formats of this file.
 */
function dateFormat( key: string, options: Intl.DateTimeFormatOptions ) {
	// one format by locale and key: a change of locale makes new ones
	const locale = getCurrentLocale( );
	const id = locale + "|" + key;
	let fmt = intl_formats.get( id ) as Intl.DateTimeFormat;
	if( !fmt ) {
		fmt = new Intl.DateTimeFormat( locale, options );
		intl_formats.set( id, fmt );
	}

	return fmt;
}

/**
 * A number as text in the current locale: "1 234,5" in fr-FR, "1,234.5" in en-US.
 * @param decimals - the most decimals shown (Intl: 3 when not given)
 * @param grouping - the separator of thousands, true by default
 */
export function formatNumber( value: number, decimals?: number, grouping = true ): string {
	const options: Intl.NumberFormatOptions = { useGrouping: grouping };
	if( decimals!==undefined ) {
		options.maximumFractionDigits = decimals;
	}

	return numberFormat( "n" + decimals + grouping, options ).format( value );
}

/**
 * An amount as text in the current locale and currency: "1 234,50 €" in fr-FR.
 */
export function formatMoney( value: number ): string {
	const currency = getCurrentCurrency( );
	return numberFormat( "m" + currency, { style: "currency", currency } ).format( value );
}

/**
 * A percent as text in the current locale: 89 gives "89 %" in fr-FR, "89%" in en-US.
 * @param value - from 0 to 100
 * @param decimals - the most decimals shown
 */
export function formatPercent( value: number, decimals = 0 ): string {
	return numberFormat( "p" + decimals, { style: "percent", maximumFractionDigits: decimals } ).format( value / 100 );
}

/**
 * A value and its unit, short, in the current locale: "12 j", "3 h" in fr-FR, "12 days", "3 hr" in en-US.
 * @param unit - a unit of Intl: "day", "hour", "minute", "kilometer"...
 * @param decimals - the most decimals shown (Intl: 3 when not given)
 */
export function formatUnit( value: number, unit: string, decimals?: number ): string {
	const options: Intl.NumberFormatOptions = { style: "unit", unit, unitDisplay: "short" };
	if( decimals!==undefined ) {
		options.maximumFractionDigits = decimals;
	}

	return numberFormat( "u" + unit + decimals, options ).format( value );
}

/**
 * A date as text in the current locale: "22/10/2026" in fr-FR, "10/22/2026" in en-US.
 */
export function formatDate( date: Date ): string {
	return dateFormat( "d", { } ).format( date );
}

/**
 * A date and its time (hours, minutes) as text in the current locale: "22/10/2026 14:05" in fr-FR.
 */
export function formatDateTime( date: Date ): string {
	return dateFormat( "dt", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" } ).format( date );
}

/**
 * The gap between two dates as text, in the language: seconds under a minute, minutes under an
 * hour, else hours and minutes. options: not read.
 */
export function date_diff(date1: Date, date2: Date, options?: any): string {

	// the gap, whichever date comes first
	let dt = Math.abs(date1.getTime() - date2.getTime()) / 1000;

	// seconds
	let sec = dt;
	if (sec < 60) {
		return sprintf(_tr.global.diff_date_seconds, Math.round(sec));
	}

	// minutes
	let min = Math.floor(sec / 60);
	if (min < 60) {
		return sprintf(_tr.global.diff_date_minutes, Math.round(min));
	}

	// hours, and the minutes left
	let hrs = Math.floor(min / 60);
	return sprintf(_tr.global.diff_date_hours, hrs, min % 60);
}

/**
 * A date as SQL text, in local time: "YYYY-MM-DD", "YYYY-MM-DD HH:MM:SS" withHours.
 */
export function date_to_sql(date: Date, withHours: boolean) {

	if (withHours) {
		return formatIntlDate(date, 'Y-M-D H:I:S');
	}
	else {
		return formatIntlDate(date, 'Y-M-D');
	}
}

/**
 * The date of an SQL date and time given in UTC: "YYYY-MM-DD HH:MM:SS".
 */
export function date_sql_utc(date: string): Date {
	let result = new Date(date + ' GMT');
	return result;
}

/**
 * A number for the day of a date (its time ignored): two days compare as their numbers.
 */
export function date_hash(date: Date): number {
	return date.getFullYear() << 16 | date.getMonth() << 8 | date.getDate();
}

/**
 * A copy of a date.
 */
export function date_clone(date: Date): Date {
	return new Date(date.getTime());
}

/**
 * The week number of a date, ISO 8601: weeks from monday,
 * the week 1 holds the first thursday of the year (the 29/12/2025 is in the week 1 of 2026)
 */
export function date_calc_weeknum(date: Date): number {
	// in UTC: a day of 23 or 25 hours (summer time) does not move the weeks
	const d = new Date( Date.UTC( date.getFullYear( ), date.getMonth( ), date.getDate( ) ) );

	// the thursday of its week gives the year of the week
	const day = d.getUTCDay( ) || 7;		// monday 1 .. sunday 7
	d.setUTCDate( d.getUTCDate( ) + 4 - day );

	// the rank of that thursday among the days of its year, by 7: its week
	const jan1 = Date.UTC( d.getUTCFullYear( ), 0, 1 );
	return Math.ceil( ( ( d.getTime( ) - jan1 ) / 86400000 + 1 ) / 7 );
}

/**
 * The monday of the week of a date (the date itself on a monday), at the same time: a new date.
 */
export function date_week_start( date: Date ): Date {
	return date_add_days( date, -( ( date.getDay( ) + 6 ) % 7 ) );		// monday 0 .. sunday 6
}

/**
 * A date some days after (before when days < 0), at the same time: a new date. A day of 23 or
 * 25 hours (summer time) counts as one.
 */
export function date_add_days( date: Date, days: number ): Date {
	const result = date_clone( date );
	result.setDate( result.getDate( ) + days );
	return result;
}

/**
 * The date written in value, read with the first of the formats that matches; null when none
 * matches or when the date does not exist (31/02). A year under 100 is in the 2000s; a part
 * missing from the format: the 1st, january, the current year, 00:00:00.
 * @param value - the text to read, all of it
 * @param fmts - the formats, separated by a pipe (|), the most specific first; by default the
 * ones of the language (_tr.global.date_input_formats)
 * format specifiers:
 * d: date (1 or 2 digits)
 * D: date (2 digits)
 * m: month (1 or 2 digits)
 * M: month (2 digits)
 * y: year (1 to 4 digits)
 * Y: year (2 digits)
 * YY: year (4 digits)
 * h: hours (1 or 2 digits)
 * H: hours (2 digits)
 * i: minutes (1 or 2 digits)
 * I: minutes (2 digits)
 * s: seconds (1 or 2 digits)
 * S: seconds (2 digits)
 * <space>: 1 or more spaces
 * any other char: <0 or more spaces><the char><0 or more spaces>
 * @example
 * 'd/m/y|d m Y|dmy|y-m-d h:i:s|y-m-d|YY-M-D'
 */
export function parseIntlDate(value: string, fmts: string = _tr.global.date_input_formats): Date {

	let formats = fmts.split('|');

	for (let fmatch of formats) {

		// the regular expression of the format, a named group for each part
		// todo: build it once and keep it
		let smatch = '';

		for (let i = 0; i < fmatch.length; i++) {
			const c = fmatch[i];

			if (c == 'd') {
				smatch += '(?<day>\\d{1,2})';
			}
			else if (c == 'D') {
				smatch += '(?<day>\\d{2})';
			}
			else if (c == 'm') {
				smatch += '(?<month>\\d{1,2})';
			}
			else if (c == 'M') {
				smatch += '(?<month>\\d{2})';
			}
			else if (c == 'y') {
				smatch += '(?<year>\\d{1,4})';
			}
			else if (c == 'Y') {
				if (fmatch[i + 1] == 'Y') {
					smatch += '(?<year>\\d{4})';
					i++;
				}
				else {
					smatch += '(?<year>\\d{2})';
				}
			}
			else if (c == 'h') {
				smatch += '(?<hour>\\d{1,2})';
			}
			else if (c == 'H') {
				smatch += '(?<hour>\\d{2})';
			}
			else if (c == 'i') {
				smatch += '(?<min>\\d{1,2})';
			}
			else if (c == 'I') {
				smatch += '(?<min>\\d{2})';
			}
			else if (c == 's') {
				smatch += '(?<sec>\\d{1,2})';
			}
			else if (c == 'S') {
				smatch += '(?<sec>\\d{2})';
			}
			else if (c == ' ') {
				smatch += '\\s+';
			}
			else {
				// the character itself: a \ before it only when it means something in a regex
				const literal = escapeRegExp( c );
				smatch += '\\s*' + literal + '\\s*';
			}
		}

		// the whole text must match
		let rematch = new RegExp('^' + smatch + '$');

		let match = rematch.exec(value);

		if (match) {
			// the parts read, the missing ones by default
			const now = new Date();

			let d = parseInt(match.groups.day ?? '1');
			let m = parseInt(match.groups.month ?? '1');
			let y = parseInt(match.groups.year ?? now.getFullYear() + '');
			let h = parseInt(match.groups.hour ?? '0');
			let i = parseInt(match.groups.min ?? '0');
			let s = parseInt(match.groups.sec ?? '0');

			if (y > 0 && y < 100) {
				y += 2000;
			}

			let result = new Date(y, m - 1, d, h, i, s, 0);

			// Date rolls a day or a month out of range over (31/02 gives 03/03, 0/0/0 a day of
			// 1899): a date that is not the one read is refused
			let ty = result.getFullYear(),
				tm = result.getMonth() + 1,
				td = result.getDate();

			if (ty != y || tm != m || td != d) {
				return null;
			}

			return result;
		}
	}

	return null;
}

/**
 * A date as text, by a format; a null date gives "".
 * @param date - date to format
 * @param fmt - the format; by default the one of the language (_tr.global.date_format)
 * @param utc - true: the parts of the date in UTC, else in local time
 * format specifiers:
 * - d: date (no pad)
 * - D: 2 digits date padded with 0
 * - j: day of week short mode 'mon'
 * - J: day of week long mode 'monday'
 * - w: week number (ISO 8601)
 * - W: 2 digits week number padded with 0
 * - m: month (no pad)
 * - M: 2 digits month padded with 0
 * - o: month short mode 'jan'
 * - O: month long mode 'january'
 * - y or Y: year, 4 digits
 * - h: hour (24 format)
 * - H: 2 digits hour (24 format) padded with 0
 * - i: minutes
 * - I: 2 digits minutes padded with 0
 * - s: seconds
 * - S: 2 digits seconds padded with 0
 * - l: milliseconds
 * - L: 3 digits milliseconds padded with 0
 * - a or A: am or pm
 * - anything else is inserted
 * - if you need to insert some text, put it between {}
 *
 * @example
 *
 * 01/01/1970 11:25:00 with '{this is my demo date formatter: }H-i*O'
 * "this is my demo date formatter: 11-25*january"
 */
export function formatIntlDate(date: Date, fmt: string = _tr.global.date_format, utc = false) {

	if (!date) {
		return '';
	}

	// the parts of the date
	let now = {
		year: 		utc ? date.getUTCFullYear() : date.getFullYear(),
		month: 		utc ? date.getUTCMonth() + 1 : date.getMonth() + 1,
		day: 		utc ? date.getUTCDate() : date.getDate(),
		wday: 		utc ? date.getUTCDay() : date.getDay(),
		hours: 		utc ? date.getUTCHours() : date.getHours(),
		minutes: 	utc ? date.getUTCMinutes() : date.getMinutes(),
		seconds: 	utc ? date.getUTCSeconds() : date.getSeconds(),
		milli: 		utc ? date.getUTCMilliseconds() : date.getMilliseconds()
	};

	// esc: the depth of {}; the outer braces are not written, the inner ones are
	let result = '';
	let esc = 0;

	for (let c of fmt) {

		if (c == '{') {
			if (++esc == 1) {
				continue;
			}
		}
		else if (c == '}') {
			if (--esc == 0) {
				continue;
			}
		}

		// in braces: the character as it is
		if (esc) {
			result += c;
			continue;
		}

		// else a specifier gives its part, any other character is written
		if (c == 'd') {
			result += now.day;
		}
		else if (c == 'D') {
			result += pad(now.day, -2);
		}
		else if (c == 'j') { // day short
			result += _tr.global.day_short[now.wday];
		}
		else if (c == 'J') { // day long
			result += _tr.global.day_long[now.wday];
		}
		else if (c == 'w') {	// week
			result += date_calc_weeknum(date);
		}
		else if (c == 'W') {	// week, 2 digits
			result += pad(date_calc_weeknum(date), -2);
		}
		else if (c == 'm') {
			result += now.month;
		}
		else if (c == 'M') {
			result += pad(now.month, -2);
		}
		else if (c == 'o') {	// month short
			result += _tr.global.month_short[now.month - 1];
		}
		else if (c == 'O') {	// month long
			result += _tr.global.month_long[now.month - 1];
		}
		else if (c == 'y' || c == 'Y') {
			result += pad(now.year, -4);
		}
		else if (c == 'a' || c == 'A') {
			result += now.hours < 12 ? 'am' : 'pm';
		}
		else if (c == 'h') {
			result += now.hours;
		}
		else if (c == 'H') {
			result += pad(now.hours, -2);
		}
		else if (c == 'i') {
			result += now.minutes;
		}
		else if (c == 'I') {
			result += pad(now.minutes, -2);
		}
		else if (c == 's') {
			result += now.seconds;
		}
		else if (c == 'S') {
			result += pad(now.seconds, -2);
		}
		else if (c == 'l') {
			result += now.milli;
		}
		else if (c == 'L') {
			result += pad(now.milli, -3);
		}
		else {
			result += c;
		}
	}

	return result;
}

/**
 * The age in whole years, at ref, of someone born at birth.
 * @param birth - null: 0
 * @param ref - today when not given
 * @returns age in years
 */
export function calcAge(birth: Date, ref?: Date) {
	if (ref === undefined) {
		ref = new Date();
	}

	if (!birth) {
		return 0;
	}

	// the gap of the years, one less when the birthday has not come yet in the year of ref
	let age = ref.getFullYear() - birth.getFullYear();
	if (ref.getMonth() < birth.getMonth() || (ref.getMonth() == birth.getMonth() && ref.getDate() < birth.getDate())) {
		age--;
	}

	return age;
}

// ### MISC ###############################################################################

/**
 * Plays a short beep, a sound held in this file.
 */
export function beep() {
	const snd = new Audio("data:audio/wav;base64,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qJrx4KOQjahZxWbcZgztj2c49nKmkId44S71j0c8eV9yDK6uPRzx5X18eDvjvQ6yKo9ZSS6l//8elePK/Lf//IInrOF/FvDoADYAGBMGb7FtErm5MXMlmPAJQVgWta7Zx2go+8xJ0UiCb8LHHdftWyLJE0QIAIsI+UbXu67dZMjmgDGCGl1H+vpF4NSDckSIkk7Vd+sxEhBQMRU8j/12UIRhzSaUdQ+rQU5kGeFxm+hb1oh6pWWmv3uvmReDl0UnvtapVaIzo1jZbf/pD6ElLqSX+rUmOQNpJFa/r+sa4e/pBlAABoAAAAA3CUgShLdGIxsY7AUABPRrgCABdDuQ5GC7DqPQCgbbJUAoRSUj+NIEig0YfyWUho1VBBBA//uQZB4ABZx5zfMakeAAAAmwAAAAF5F3P0w9GtAAACfAAAAAwLhMDmAYWMgVEG1U0FIGCBgXBXAtfMH10000EEEEEECUBYln03TTTdNBDZopopYvrTTdNa325mImNg3TTPV9q3pmY0xoO6bv3r00y+IDGid/9aaaZTGMuj9mpu9Mpio1dXrr5HERTZSmqU36A3CumzN/9Robv/Xx4v9ijkSRSNLQhAWumap82WRSBUqXStV/YcS+XVLnSS+WLDroqArFkMEsAS+eWmrUzrO0oEmE40RlMZ5+ODIkAyKAGUwZ3mVKmcamcJnMW26MRPgUw6j+LkhyHGVGYjSUUKNpuJUQoOIAyDvEyG8S5yfK6dhZc0Tx1KI/gviKL6qvvFs1+bWtaz58uUNnryq6kt5RzOCkPWlVqVX2a/EEBUdU1KrXLf40GoiiFXK///qpoiDXrOgqDR38JB0bw7SoL+ZB9o1RCkQjQ2CBYZKd/+VJxZRRZlqSkKiws0WFxUyCwsKiMy7hUVFhIaCrNQsKkTIsLivwKKigsj8XYlwt/WKi2N4d//uQRCSAAjURNIHpMZBGYiaQPSYyAAABLAAAAAAAACWAAAAApUF/Mg+0aohSIRobBAsMlO//Kk4soosy1JSFRYWaLC4qZBYWFRGZdwqKiwkNBVmoWFSJkWFxX4FFRQWR+LsS4W/rFRb/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VEFHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAU291bmRib3kuZGUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjAwNGh0dHA6Ly93d3cuc291bmRib3kuZGUAAAAAAAAAACU=");
	snd.play();
}

let sb_width_cache = -1;		// the width of a scrollbar, in pixels; -1: not measured yet
let window_zoom = -1;			// the zoom of the body, 1: none; -1: not read yet

/**
 * The width of a vertical scrollbar, in pixels; measured on the first call, then kept.
 */
export function getScrollbarSize() {

	if (sb_width_cache < 0) {
		// a box of 100px that scrolls a content of 200px: it shows its scrollbars
		let outerDiv = document.createElement('div');
		outerDiv.style.cssText = 'overflow:auto;position:absolute;top:0;width:100px;height:100px';

		let innerDiv = document.createElement('div');
		innerDiv.style.width = '200px';
		innerDiv.style.height = '200px';

		outerDiv.appendChild(innerDiv);
		document.body.appendChild(outerDiv);

		// in the document, the scrollbar is what its border box has more than its client area
		sb_width_cache = outerDiv.offsetWidth - outerDiv.clientWidth;
		document.body.removeChild(outerDiv);
	}

	return sb_width_cache;
}

/**
 * The zoom of the body, 1: none; read on the first call, then kept.
 */
export function getGlobalZoom( ) {
	if( window_zoom<0 ) {
		const style = window.getComputedStyle(document.body);
		const matrix = style.transform;

		// a transform: its first value, the horizontal scale of "matrix( a, b, c, d, e, f )";
		// else the css zoom
		if (matrix !== 'none') {
			const values = matrix.split('(')[1].split(')')[0].split(',');
			window_zoom = parseFloat(values[0]);
		}
		else {
			window_zoom = parseFloat( style.zoom) || 1;
		}
	}

	return window_zoom;
}

/**
 * The width of a scrollbar (getScrollbarSize) or the zoom of the body (getGlobalZoom); 0 for
 * another part.
 */
export function getSystemMetrics( part: "scrollbar" | "zoom" ) {
	switch( part ) {
		case "scrollbar": {
			return getScrollbarSize( );
		}
		case "zoom": {
			return getGlobalZoom( );
		}
	}

	return 0;
}

/**
 * Shows the wait cursor on the whole page, or the default cursor (wait false).
 * @deprecated To be removed: x4 does not use it. It writes "default" on `body`, which takes
 * off a cursor set by the application; write `document.body.style.cursor` directly
 * ("wait", then "").
 */
export function setWaitCursor(wait: boolean) {
	document.body.style.cursor = wait ? "wait" : "default";
}

// the selector of the elements that can take the focus, unless disabled or inert
const FOCUSABLE = [
	'button:not([tabindex="-1"])',
	'[href]',
	'input',
	'select',
	'textarea',
	'[tabindex]:not([tabindex="-1"])'
]	.map( x => x+':not(:disabled):not([inert])' )
	.join( ',' );

/**
 * The elements under root that can take the focus, in the order of the document: shown, and not
 * in an inert or disabled parent.
 */
export function getFocusableElements(root: Element) {
	const focusable = Array.from(root.querySelectorAll(FOCUSABLE));

	return focusable.filter( x => {
		// no offsetParent: not shown
		if( (x as HTMLElement).offsetParent == null ) {
			return false;
		}

		// in an inert or disabled parent (a disabled fieldset)
		if( x.closest('[inert]') || x.closest(":disabled") ) {
			return false;
		}

		return true;
	});
}

/**
 * The moves of the keyboard in a list.
 */
export enum kbNav {
	first,
	prev,
	pgdn,		// a page down
	pgup,		// a page up
	next,
	last,
	left,
	right,
}

// the HTML entity of each character that must be escaped
const _escapes: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

const _rx_escape = /[&<>"']/g;

/**
 * Sanitizes a user-provided string against XSS injection.
 * Escapes HTML special characters so the string is safe to display as text content, or in an
 * attribute between quotes; null or undefined give "".
 */
export function sanitizeHtml( input: string ): string {
	if( input===undefined || input===null || input==="" ) {
		return "";
	}

	// nothing to escape: the string itself
	if( !_rx_escape.test( input ) ) {
		return input;
	}

	// test( ) of a global expression moves its lastIndex on a match: back to 0 for the next call
	_rx_escape.lastIndex = 0;
	return input.replace( _rx_escape, ch => _escapes[ch] )
}

/**
 * Calls fn with each name of a string of class names separated by spaces; the empty ones
 * (spaces in a row, at the ends) are skipped. No array is made.
 */
export function forEachClass( cls: string, fn: ( name: string ) => void ) {
	let start = 0;

	while( start < cls.length ) {
		// the name runs to the next space, or to the end
		let end = cls.indexOf( " ", start );
		if( end < 0 ) {
			end = cls.length;
		}

		// two spaces in a row: an empty name, skipped
		if( end > start ) {
			const name = cls.substring( start, end );
			fn( name );
		}

		start = end + 1;
	}
}

/**
 * text with a \ before each character that means something in a regular expression: in a
 * RegExp, the result matches text itself.
 */
export function escapeRegExp( text: string ) {
	return text.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
}

/**
 * Returns a safe string from user content: UnsafeHtml passes through untouched,
 * plain strings are escaped; an empty or null value gives "".
 */
export function safeText( v: string | UnsafeHtml ): string {
	if( !v ) {
		return "";
	}

	return v instanceof UnsafeHtml ? v.toString() : sanitizeHtml( v );
}

/**
 * Splits a dotted path into segments; a bracket holds an index (digits only).
 *   "user.name"      → [ "user", "name" ]
 *   "user.tags[2]"   → [ "user", "tags", "2" ]
 *   "items[0][1]"    → [ "items", "0", "1" ]
 */
function _parse_path( path: string ): string[] {

	const segments: string[] = [];

	for( const part of path.split( '.' ) ) {
		// "tags[2]" → "tags" then "2"; "name" → "name"
		let rest = part;

		const bracket = rest.indexOf( '[' );
		if( bracket < 0 ) {
			segments.push( rest );
			continue;
		}

		if( bracket > 0 ) {
			segments.push( rest.substring( 0, bracket ) );
		}

		// consume every [n] group
		const re = /\[(\d+)\]/g;
		let m;

		while( ( m = re.exec( rest ) ) !== null ) {
			segments.push( m[1] );
		}
	}

	return segments;
}

/**
 * Walks down 'obj' following 'segments', stopping before the last one.
 * Returns the parent object of the final segment, or undefined or null if
 * the path is broken somewhere.
 */
function _walk_to_parent( obj: any, segments: string[] ): any {

	let current = obj;

	// a missing step stops the walk
	for( let i = 0; i < segments.length - 1; i++ ) {
		if( current === null || current === undefined ) {
			return undefined;
		}

		current = current[segments[i]];
	}

	return current;
}

/**
 * Reads the value at the given path; undefined when the path is broken.
 *   getMemberValue( state, "user.tags[2]" )
 */
export function getMemberValue( obj: any, path: string ): any {

	const segments = _parse_path( path );
	const parent = _walk_to_parent( obj, segments );

	if( parent === undefined || parent === null ) {
		return undefined;
	}

	return parent[ segments[segments.length - 1] ];
}

/**
 * Writes the value at the given path; the last segment is created when missing.
 * Returns false and writes nothing when an intermediate segment is missing.
 */
export function setMemberValue( obj: any, path: string, value: any ) : boolean {

	// the object that holds the last segment
	const segments = _parse_path( path );
	const parent = _walk_to_parent( obj, segments );

	if( parent === undefined || parent === null ) {
		return false;
	}

	parent[ segments[segments.length - 1] ] = value;
	return true;
}

/**
 * Saves data as a file: the browser downloads it under filename. To call from an action of
 * the user (a click): a browser may refuse a download that no action started.
 * type: the mime type of a text or of bytes; a Blob keeps its own.
 */
export function saveFile( data: Blob | string | Uint8Array<ArrayBuffer>, filename: string, type = "application/octet-stream" ) {
	// a Blob as it is, else made from the text or the bytes
	const blob = data instanceof Blob ? data : new Blob( [ data ], { type } );
	const url = URL.createObjectURL( blob );

	// a link that downloads it, clicked once then taken off
	const link = document.createElement( "a" );
	link.href = url;
	link.download = filename;
	document.body.appendChild( link );
	link.click( );
	link.remove( );

	// the url freed once the browser has taken the data
	setTimeout( ( ) => {
		URL.revokeObjectURL( url );
	}, 1000 );
}
