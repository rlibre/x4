/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file templates.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4js templates: lists the templates of x4js create.

import { parseArgs } from "node:util";
import { fetchTemplates } from "./templates-source.mjs";
import { color } from "./log.mjs";

/**
 * The command x4js templates: prints the templates of the repository, sorted by name, each
 * with its description.
 * @param {string[]} argv - the arguments after the command; none is accepted
 * @param {object} options
 * @param {string} options.version - the version of x4js, given in the User-Agent
 */
export async function templates(argv = [], { version = "unknown" } = {}) {
	// takes no argument: one given is an error
	parseArgs({ args: argv, options: {}, strict: true });

	// the names in a column, 3 spaces wider than the longest
	const manifest = await fetchTemplates(version);
	const names = Object.keys(manifest).sort();
	const width = names.reduce((max, name) => Math.max(max, name.length), 0) + 3;

	// a title, then one line per template
	console.log(color.cyan("Available templates"));
	console.log();

	for (const name of names) {
		console.log(`  ${color.green(name.padEnd(width))}${manifest[name]}`);
	}
}
