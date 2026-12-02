/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file less-plugin.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// An esbuild plugin for the .less files, with the less package of the project.

import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

/**
 * Loads the less package of the project, found from its folder as a require of it would.
 * Throws an error that tells how to install it when it is missing.
 * @param {string} projectRoot - the folder of the project's package.json
 * @returns {Promise<object>} the less module
 */
async function loadLess(projectRoot) {
	// the path of the package, as the project sees it
	const require = createRequire(path.join(projectRoot, "package.json"));
	let resolved;
	try {
		resolved = require.resolve("less");
	}
	catch {
		throw new Error(
			'LESS support requires the "less" package.\n' +
			'Install it with: npm install -D less',
		);
	}

	// import( ) takes a url, not a Windows path; a CommonJS package comes as default
	const module = await import(pathToFileURL(resolved).href);
	return module.default ?? module;
}

/**
 * An esbuild plugin that compiles the .less files to css, with the less package of the
 * project, loaded at the first .less file.
 * @param {string} projectRoot - the folder of the project's package.json
 */
export function lessPlugin(projectRoot) {
	let lessPromise;	// the loading of less, shared by all the files; undefined before the first one

	return {
		name: "x4-less",
		/**
		 * Registers the loading of the .less files.
		 */
		setup(build) {
			/**
			 * Reads a .less file and gives its css.
			 */
			build.onLoad({ filter: /\.less$/ }, async (args) => {
				const source = await fs.readFile(args.path, "utf8");
				// less, loaded once; not kept when it fails: less can be installed while dev runs
				lessPromise ??= loadLess(projectRoot).catch((error) => {
					lessPromise = undefined;
					throw error;
				});
				const less = await lessPromise;

				// compiled with its file name, for its relative @import
				const result = await less.render(source, {
					filename: args.path,
				});

				// the css, its paths resolved from the folder of the .less; in watch mode,
				// a change of the .less or of the imports less reports rebuilds it
				return {
					contents: result.css,
					loader: "css",
					resolveDir: path.dirname(args.path),
					watchFiles: [args.path, ...(result.imports ?? [])],
				};
			});
		},
	};
}
