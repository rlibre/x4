/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file diagnostic-plugin.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The warnings and the errors of esbuild, printed; the plugin that prints them after each build.

import * as esbuild from "esbuild";
import { styleText } from "node:util";

/**
 * True when stderr is a terminal and NO_COLOR is not set.
 */
function useColors() {
	return process.stderr.isTTY && !process.env.NO_COLOR;
}

/**
 * The messages of esbuild, formatted by esbuild as texts to print on stderr.
 * @param {object[]} messages - esbuild messages; null or empty gives []
 * @param {"error"|"warning"} kind
 * @returns {Promise<string[]>} one text per message
 */
async function format(messages, kind) {
	if (!messages?.length) {
		return [];
	}

	// 100 columns when stderr is not a terminal
	return esbuild.formatMessages(messages, {
		kind,
		color: useColors(),
		terminalWidth: process.stderr.columns || 100,
	});
}

/**
 * Prints the warnings of esbuild on stderr; nothing when there is none.
 * @param {object[]} messages - esbuild messages, null allowed
 */
export async function printWarnings(messages) {
	const lines = await format(messages, "warning");

	for (const line of lines) {
		process.stderr.write(line);
	}
}

/**
 * Prints "build failed" then the errors of esbuild on stderr; nothing when there is none.
 * @param {object[]} messages - esbuild messages, null allowed
 */
export async function printErrors(messages) {
	if (!messages?.length) {
		return;
	}

	// the title, then each error
	console.error(styleText("red", "\nbuild failed\n"));

	const lines = await format(messages, "error");

	for (const line of lines) {
		process.stderr.write(line);
	}
}

/**
 * Prints an error thrown by a build on stderr: the errors and warnings it carries when it
 * comes from esbuild, its message in red otherwise.
 * @param {unknown} error - what the build threw
 */
export async function printBuildError(error) {
	// a failure of esbuild: its errors, then its warnings
	if (error?.errors?.length) {
		await printErrors(error.errors);

		if (error.warnings?.length) {
			await printWarnings(error.warnings);
		}

		return;
	}

	// an error of x4 or of Node, not of esbuild: its message only
	console.error(
		styleText(
			"red",
			error instanceof Error ? error.message : String(error)
		)
	);
}

/**
 * An esbuild plugin that prints, at the end of each build, its errors, or its warnings when
 * it has no error.
 */
export function diagnosticsPlugin() {
	return {
		name: "x4-diagnostics",

		/**
		 * Registers the printing at the end of each build.
		 */
		setup(build) {
			build.onEnd(async (result) => {
				// errors: only them, the warnings are not printed
				if (result.errors.length) {
					await printErrors(result.errors);
					return;
				}

				if (result.warnings.length) {
					await printWarnings(result.warnings);
				}
			});
		},
	};
}