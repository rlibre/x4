/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file copy-plugin.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// An esbuild plugin that copies the files of config.copy into the output folder (and again when they change, in dev).

import fs from "node:fs/promises";
import path from "node:path";
import { warning } from "./log.mjs";

/**
 * Lists the files and the folders under source, source included; a missing source gives empty
 * lists.
 * @param {string} source - a file or a folder
 * @returns {Promise<{ files: { path: string, stat: fs.Stats }[], dirs: string[], isDirectory: boolean }>}
 *   isDirectory: source is a folder
 */
async function walk(source) {
	const files = [];
	const dirs = [];

	/**
	 * Adds current to the lists: a file with its stat, a folder with all it holds.
	 */
	async function visit(current) {
		// a file: kept with its stat (size, date)
		const stat = await fs.stat(current);
		if (!stat.isDirectory()) {
			files.push({ path: current, stat });
			return;
		}

		// a folder: kept, then its content
		dirs.push(current);
		const entries = await fs.readdir(current, { withFileTypes: true });

		for (const entry of entries) {
			await visit(path.join(current, entry.name));
		}
	}

	// a missing path stops the walk without an error
	try {
		await visit(source);
	}
	catch (error) {
		if (error.code !== "ENOENT") {
			throw error;
		}
	}

	return { files, dirs, isDirectory: dirs.includes(source) };
}

/**
 * Where sourceFile is copied: the destination itself for a single file source, the same
 * relative path under it for a folder source.
 * @param {{ from: string, destRoot: string, sourceIsDirectory: boolean }} entry - a copy entry
 * @param {string} sourceFile
 * @returns {string}
 */
function destinationFor(entry, sourceFile) {
	if (!entry.sourceIsDirectory) {
		return entry.destRoot;
	}

	return path.join(entry.destRoot, path.relative(entry.from, sourceFile));
}

/**
 * An esbuild plugin that copies the files of config.copy into config.outdir after each build
 * without errors. In dev, esbuild also watches them: a change starts a build.
 * @param {object} config - the loaded x4 config
 * @param {{ dev?: boolean }} options - dev: the files are watched
 */
export function copyPlugin(config, { dev = false } = {}) {
	// the copy entries, with their absolute destination
	const entries = config.copy.map((entry) => ({
		...entry,
		destRoot: path.resolve(config.outdir, entry.to),
	}));
	let previousDestinations = new Set();						// the files written by the last copy
	let snapshot = { files: [], dirs: [], fingerprint: "0" };	// the last scan of the sources

	/**
	 * Lists the files to copy, the folders to watch, and a fingerprint that changes when a
	 * file is added, removed or modified.
	 */
	async function scan() {
		const files = [];
		const dirs = [];
		const fingerprint = [];

		for (const entry of entries) {
			const result = await walk(entry.from);
			entry.sourceIsDirectory = result.isDirectory;

			// a missing source: its parent folder is watched, in dev its creation starts a build
			if (!result.files.length && !result.isDirectory) {
				warning(`copy: not found: ${entry.from}`);
				dirs.push(path.dirname(entry.from));
			}

			dirs.push(...result.dirs);

			// a file counts in the fingerprint by its path, size and date
			for (const item of result.files) {
				files.push({ entry, ...item });
				fingerprint.push(`${item.path}\0${item.stat.size}\0${item.stat.mtimeMs}`);
			}
		}

		// sorted: the fingerprint does not depend on the order of the walk
		snapshot = {
			files,
			dirs,
			fingerprint: fingerprint.sort().join("\n"),
		};
	}

	/**
	 * Copies the files of the last scan, then deletes the copies whose source is gone since
	 * the copy before.
	 */
	async function copyFiles() {
		// every file is copied, changed or not
		const destinations = new Set();

		for (const item of snapshot.files) {
			const dest = destinationFor(item.entry, item.path);
			destinations.add(dest);
			await fs.mkdir(path.dirname(dest), { recursive: true });
			await fs.copyFile(item.path, dest);
		}

		// a copy no longer written is deleted; a failure there is ignored
		for (const stale of previousDestinations) {
			if (!destinations.has(stale)) {
				try {
					await fs.rm(stale, { force: true });
				}
				catch { /* ignored */ }
			}
		}

		previousDestinations = destinations;
	}

	return {
		name: "x4-copy",

		/**
		 * Registers the scan at the start of each build, the copy at its end; in dev, the
		 * virtual module x4:copy-state.
		 */
		setup(build) {
			// each build starts with a new scan of the sources
			build.onStart(async () => {
				await scan();
			});

			// dev: x4:copy-state exports the fingerprint, and esbuild watches the files and
			// folders it lists: a change starts a build whose output differs
			if (dev) {
				build.onResolve({ filter: /^x4:copy-state$/ }, () => ({
					path: "copy-state",
					namespace: "x4-internal",
				}));

				build.onLoad({ filter: /^copy-state$/, namespace: "x4-internal" }, async () => ({
					contents: `export default ${JSON.stringify(snapshot.fingerprint)};`,
					loader: "js",
					watchFiles: snapshot.files.map((item) => item.path),
					watchDirs: snapshot.dirs,
				}));
			}

			// a build with errors copies nothing
			build.onEnd(async (result) => {
				if (result.errors.length === 0) {
					await copyFiles();
				}
			});
		},
	};
}
