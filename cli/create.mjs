/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file create.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4js create: makes a new project from a template.

import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { fetchTemplates, fetchTemplateFiles, downloadTemplateFile } from "./templates-source.mjs";
import { info, success } from "./log.mjs";

/**
 * The major.minor of an x4js version: "2.3.33" gives "2.3".
 * Throws when version does not start with two numbers ("unknown" included).
 * @param {string} version
 * @returns {string}
 */
function x4Minor(version) {
	const match = /^(\d+)\.(\d+)/.exec(version);
	if (!match) {
		throw new Error(`Invalid x4js version '${version}'`);
	}

	return `${match[1]}.${match[2]}`;
}

/**
 * Throws when name is not usable as an npm package name: lowercase letters, digits, '.', '_'
 * and '-', starting with a letter or a digit.
 * @param {string} name
 */
function validatePackageName(name) {
	if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
		throw new Error(`Invalid project name '${name}'. Use lowercase letters, digits, '.', '_' or '-'.`);
	}
}

/**
 * Makes sure target is an empty folder, created when missing; throws when it holds anything.
 * @param {string} target - absolute path of the folder
 * @returns {Promise<boolean>} true when the folder was created here, false when it existed
 */
async function ensureEmptyTarget(target) {
	// an existing folder must be empty
	try {
		const entries = await fs.readdir(target);
		if (entries.length) {
			throw new Error(`Target directory is not empty: ${target}`);
		}

		return false;
	}
	catch (error) {
		// a missing folder is created; any other error (not empty included) goes up
		if (error.code === "ENOENT") {
			await fs.mkdir(target, { recursive: true });
			return true;
		}

		throw error;
	}
}

/**
 * Sets the name of the project in the package.json of the template, and its x4js dependency to
 * the major.minor of version.
 * @param {string} target - the project folder
 * @param {string} projectName
 * @param {string} version - the version of this x4js
 */
async function patchPackage(target, projectName, version) {
	// the package.json of the template
	const filename = path.join(target, "package.json");
	let pkg;
	try {
		pkg = JSON.parse(await fs.readFile(filename, "utf8"));
	}
	catch (error) {
		throw new Error(`Template package.json is missing or invalid: ${error.message}`);
	}

	pkg.name = projectName;
	const minor = x4Minor(version);

	// x4js stays where the template puts it, else it goes in dependencies
	if (pkg.dependencies?.x4js !== undefined) {
		pkg.dependencies.x4js = minor;
	}
	else if (pkg.devDependencies?.x4js !== undefined) {
		pkg.devDependencies.x4js = minor;
	}
	else {
		pkg.dependencies ??= {};
		pkg.dependencies.x4js = minor;
	}

	// written back as npm writes it: 2 spaces, a final new line
	await fs.writeFile(filename, `${JSON.stringify(pkg, null, 2)}\n`);
}

/**
 * Runs `npm install` in target, its output on this terminal; rejects when npm cannot start or
 * ends with an error.
 * @param {string} target - the project folder
 */
async function npmInstall(target) {
	// on Windows, npm is a .cmd script: it is run through cmd.exe
	let command;
	let args;

	if (process.platform === "win32") {
		command = process.env.ComSpec || "cmd.exe";
		args = ["/d", "/s", "/c", "npm install"];
	}
	else {
		command = "npm";
		args = ["install"];
	}

	// waits for its end: an exit code other than 0, or a signal, is a failure
	await new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd: target,
			stdio: "inherit",
		});

		child.on("error", reject);

		child.on("exit", (code, signal) => {
			if (code === 0) {
				resolve();
				return;
			}

			reject(
				new Error(
					`npm install failed${
                        signal ? ` (${signal})` : ` (exit ${code})`
                    }`
				)
			);
		});
	});
}

/**
 * x4js create: makes the project <project> from a template, in a new or empty folder, then
 * runs npm install in it (unless --no-install).
 * @param {string[]} argv - the arguments after "create"
 * @param {{ version?: string, cwd?: string }} options - version: the version of this x4js;
 *   cwd: the folder a relative project path starts from
 */
export async function create(argv = [], { version = "unknown", cwd = process.cwd() } = {}) {
	// the arguments: one project path, --template, --no-install
	const { values, positionals } = parseArgs({
		args: argv,
		options: {
			template: { type: "string", short: "t", default: "app" },
			"no-install": { type: "boolean", default: false },
		},
		allowPositionals: true,
		strict: true,
	});

	if (positionals.length !== 1) {
		throw new Error("Usage: x4js create <project> [--template <name>] [--no-install]");
	}

	// the name of the folder is the name of the package
	const target = path.resolve(cwd, positionals[0]);
	const projectName = path.basename(target);
	validatePackageName(projectName);

	// the template must exist before anything is written
	const manifest = await fetchTemplates(version);
	if (!(values.template in manifest)) {
		throw new Error(`Unknown template '${values.template}'. Run 'x4js templates' to list templates.`);
	}

	// the folder, empty; projectReady: the project is kept even when what follows fails
	const targetCreated = await ensureEmptyTarget(target);
	let projectReady = false;
	info("create", target);
	info("template", values.template);

	try {
		// the list of the files of the template
		const files = await fetchTemplateFiles(values.template, version);

		// each file downloaded and written under target, at its path in the template;
		// a \ is a separator on Windows: "..\x" would go out of the target
		// allSettled: every write is over before the cleanup of the catch
		const results = await Promise.allSettled(files.map(async (file) => {
			if (!file.path || file.path.includes("\\") || file.path.split("/").includes("..")) {
				throw new Error(`Unsafe template path '${file.path}'`);
			}

			const destination = path.join(target, ...file.path.split("/"));
			await fs.mkdir(path.dirname(destination), { recursive: true });
			const data = await downloadTemplateFile(file.url, version);
			await fs.writeFile(destination, data);
		}));

		// the first failed file fails the creation
		const failed = results.find((result) => result.status === "rejected");
		if (failed) {
			throw failed.reason;
		}

		// the package gets its name and its x4js version: the project is made
		await patchPackage(target, projectName, version);
		projectReady = true;

		// then its packages are installed
		if (!values["no-install"]) {
			info("install", "npm");
			await npmInstall(target);
		}

		success("created", target);
	}
	catch (error) {
		// a folder that existed before `x4js create` is never removed;
		// once package.json is patched, the project is made and kept,
		// even when `npm install` fails
		if (targetCreated && !projectReady) {
			await fs.rm(target, { recursive: true, force: true });
		}

		throw error;
	}
}

export { x4Minor };
