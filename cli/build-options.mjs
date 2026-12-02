/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file build-options.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The esbuild options of a project, from its x4.config.json: entry points, loaders, plugins.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { sassPlugin } from "esbuild-sass-plugin";
import { lessPlugin } from "./less-plugin.mjs";
import { copyPlugin } from "./copy-plugin.mjs";
import { rawFilePlugin } from "./rawfile-plugin.mjs";
import { diagnosticsPlugin } from "./diagnostic-plugin.mjs";

const cliDir = path.dirname(fileURLToPath(import.meta.url));	// the folder of the x4js command line
const devClient = path.join(cliDir, "dev-client.js");			// put in the page in dev: reloads it after a build

/**
 * Today's date as YYMMDD: "261202" on 2026-12-02.
 * @returns {string}
 */
function versionId() {
	const now = new Date();

	/**
	 * value in two digits at least, with a leading 0.
	 */
	const pad = (value) => String(value).padStart(2, "0");
	return `${pad(now.getFullYear() - 2000)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

/**
 * The esbuild options of the project for a mode: minified without source maps in production,
 * with linked source maps otherwise; in dev, the page also gets the client that reloads it.
 * The esbuild options of the config are put over them.
 * @param {object} config - the loaded x4 config
 * @param {"production" | "debug" | "dev"} mode
 * @returns {object}
 */
export function createBuildOptions(config, mode) {
	const production = mode === "production";
	const dev = mode === "dev";

	// the options of x4
	const defaults = {
		absWorkingDir: config.root,
		entryPoints: config.entryPoints,
		outdir: config.outdir,
		bundle: true,
		charset: "utf8",
		keepNames: true,
		platform: "browser",
		// errors and warnings are printed by diagnostic-plugin.mjs, not by esbuild
		logLevel: "silent",
		format: "iife",
		target: "es2020",
		minify: production,
		sourcemap: production ? false : "linked",
		external: config.external,
		assetNames: "assets/[name]-[hash]",
		// an svg imported from JS / TS goes through rawFilePlugin; from CSS, it is a data url
		loader: {
			".svg": "dataurl",
			".jpg": "file",
			".jpeg": "file",
			".png": "file",
			".ttf": "file",
			".woff": "file",
			".woff2": "file",
		},
		// the define of the config, and the build constants: DEBUG_MODE, VERSION_ID (the date)
		define: {
			...config.define,
			DEBUG_MODE: production ? "false" : "true",
			VERSION_ID: versionId(),
		},
		plugins: [
			rawFilePlugin({
				filter: /\.svg$/,
				mime: "image/svg+xml",
			}),
			sassPlugin({
				type: "css",
				filter: /\.s[ac]ss$/,
			}),
			lessPlugin(config.root),
			copyPlugin(config, { dev }),

			// dev: errors and warnings printed after each build; kept the last plugin
			...(dev ? [diagnosticsPlugin()] : []),
		],
	};

	// dev: the client that reloads the page is put in the bundle
	if (dev) {
		defaults.inject = [devClient];
	}

	// the esbuild of x4.config.json comes last, for the esbuild options x4js does not model;
	// a key given there replaces the whole value of x4 (plugins, loader, define...)
	return {
		...defaults,
		...config.esbuild,
	};
}
