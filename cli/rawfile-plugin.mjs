/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file rawfile-plugin.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// An esbuild plugin that gives a file imported from JS / TS (a .svg...) as a data url.

import fs from "node:fs/promises";
import path from "node:path";

/**
 * An esbuild plugin: a file whose path matches filter, imported from JS / TS, gives its
 * content as a base64 data url, its default export.
 * @param {object} options
 * @param {RegExp} options.filter - the paths of the files to take
 * @param {string} options.mime - the type written in the data url ("image/svg+xml")
 */
export function rawFilePlugin({ filter, mime }) {
	const namespace = "x4-raw-file";	// namespace of the files taken; also marks the plugin's own build.resolve

	return {
		name: "x4-raw-file",

		/**
		 * Registers the resolution of the imports and the loading of the files.
		 */
		setup(build) {
			/**
			 * Gives the full path of an imported file, in the plugin's namespace, or the
			 * errors of esbuild when a package is not found; nothing for the other imports.
			 */
			build.onResolve({ filter }, async (args) => {
				// only the imports of JS / TS (not a require, nor a url( ) of a css).
				// pluginData: the call of build.resolve below, which esbuild resolves itself
				if (
					(args.kind !== "import-statement" &&
					args.kind !== "dynamic-import") ||
					args.pluginData === namespace
				) {
					return;
				}

				// a package: esbuild finds it in node_modules. Its file is read here
				// too, in base64: an svg taken back from a data url in text, and
				// inserted as it is, would keep its "%23"
				if (!args.path.startsWith(".") && !path.isAbsolute(args.path)) {
					const found = await build.resolve(args.path, {
						kind: args.kind,
						resolveDir: args.resolveDir,
						importer: args.importer,
						pluginData: namespace,
					});

					if (found.errors.length) {
						return { errors: found.errors };
					}

					return { path: found.path, namespace };
				}

				// a relative or absolute path: from the folder of the importer
				return {
					path: path.resolve(args.resolveDir, args.path),
					namespace,
				};
			});

			/**
			 * Loads a file of the plugin's namespace as a JS module that exports its data url.
			 */
			build.onLoad(
				{ filter: /.*/, namespace },
				async (args) => {
					const data = await fs.readFile(args.path);

					const value =
						`data:${mime};base64,${data.toString("base64")}`;

					return {
						contents:
							`export default ${JSON.stringify(value)};`,
						loader: "js",
					};
				}
			);
		},
	};
}