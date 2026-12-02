/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file log.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The messages of the command line: info, success, warning, failure, in colour on a terminal.

import { styleText } from "node:util";

/**
 * True when text written to stream may be coloured: never with NO_COLOR, always with
 * FORCE_COLOR (unless "0"), else only on a terminal.
 */
function useColor(stream = process.stdout) {
	if (process.env.NO_COLOR !== undefined) {
		return false;
	}

	if (process.env.FORCE_COLOR !== undefined) {
		return process.env.FORCE_COLOR !== "0";
	}

	return !!stream.isTTY;
}

/**
 * The value as a string, in the colour style (a styleText format) when stream takes colours.
 */
function paint(style, value, stream = process.stdout) {
	const text = String(value);
	return useColor(stream) ? styleText(style, text) : text;
}

/**
 * One function per colour: the value given, as a string, coloured when the output takes
 * colours (stderr for red, stdout for the others).
 */
export const color = {
	cyan: (value) => paint("cyan", value),
	green: (value) => paint("green", value),
	yellow: (value) => paint("yellow", value),
	red: (value) => paint("red", value, process.stderr),
	gray: (value) => paint("gray", value),
	white: (value) => paint("white", value),
};

/**
 * Prints a line on stdout: label in cyan, in a column of 11 characters, then value;
 * the label alone when value is empty.
 */
export function info(label, value = "") {
	const left = color.cyan(String(label).padEnd(11));
	console.log(value === "" ? left.trimEnd() : `${left}${value}`);
}

/**
 * Prints a line on stdout: label in green, in a column of 11 characters, then value;
 * the label alone when value is empty.
 */
export function success(label, value = "") {
	const left = color.green(String(label).padEnd(11));
	console.log(value === "" ? left.trimEnd() : `${left}${value}`);
}

/**
 * Prints message in yellow on stderr.
 */
export function warning(message) {
	console.warn(color.yellow(message));
}

/**
 * Prints message in red on stderr.
 */
export function failure(message) {
	console.error(color.red(message));
}
