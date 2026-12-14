/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file tools.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// Small helpers of the command line: the type checks of the values read from JSON.

/**
 * True when value is a string, empty or not.
 */
export function isString(value) {
	return typeof value === "string";
}

/**
 * True when value is a number other than NaN and the infinities.
 */
export function isNumber(value) {
	return typeof value === "number" && Number.isFinite(value);
}

/**
 * True when value is true or false.
 */
export function isBoolean(value) {
	return typeof value === "boolean";
}

/**
 * True when value is an array.
 */
export function isArray(value) {
	return Array.isArray(value);
}

/**
 * True when value is an array whose items are all strings; an empty array is one.
 */
export function isStringArray(value) {
	return isArray(value) && value.every(isString);
}

/**
 * True when value is an object of keys and values, as JSON writes one: not null, not an array.
 */
export function isPlainObject(value) {
	return typeof value === "object" && value !== null && !isArray(value);
}
