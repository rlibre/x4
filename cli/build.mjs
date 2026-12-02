/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file build.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4js build: builds the project once, in debug or in production.

import fs from "node:fs/promises";
import { parseArgs } from "node:util";
import esbuild from "esbuild";
import { DEFAULT_CONFIG_FILE, expandEnv, loadConfig, loadEnvFile } from "./config.mjs";
import { createBuildOptions } from "./build-options.mjs";
import { info, success } from "./log.mjs";
import { printBuildError, printWarnings } from "./diagnostic-plugin.mjs";

/**
 * x4js build: empties the output folder, then builds the project once, in production or, with
 * --debug, in debug. A failed build prints its errors and sets the exit code to 1.
 * @param {string[]} argv - the arguments after "build"
 * @param {string} root - the project folder
 */
export async function build(argv = [], root = process.cwd()) {
	// the options: --config, --env, --debug; no other argument
	const { values, positionals } = parseArgs({
		args: argv,
		options: {
			config: { type: "string" },
			env: { type: "string" },
			debug: { type: "boolean", default: false },
		},
		allowPositionals: true,
		strict: true,
	});

	if (positionals.length) {
		throw new Error(`Unexpected argument: ${positionals[0]}`);
	}

	// the env file adds its variables to the environment, which wins on a name in both
	const envFile = values.env ? loadEnvFile(root, values.env) : undefined;
	const env = envFile?.env ?? process.env;

	// the config: a missing default file gives the default config, a missing --config file an error
	const configArg = values.config ? expandEnv(values.config) : DEFAULT_CONFIG_FILE;
	const config = loadConfig(root, configArg, env, { explicit: values.config !== undefined });
	const mode = values.debug ? "debug" : "production";

	// what is built, from what, to where
	info("mode", mode);
	info("config", config.configFile);
	if (envFile) {
		info("env file", envFile.filename);
	}

	info("outdir", config.outdir);

	// nothing left from a previous build
	await fs.rm(config.outdir, { recursive: true, force: true });
	await fs.mkdir(config.outdir, { recursive: true });

	// the build; esbuild prints nothing: its warnings and errors are printed here
	const started = performance.now();
	try {
		const result = await esbuild.build(createBuildOptions(config, mode));
		if (result.warnings.length) {
			await printWarnings(result.warnings);
		}

		success("built", `${Math.round(performance.now() - started)}ms`);
	}
	catch (error) {
		await printBuildError(error);
		process.exitCode = 1;
	}
}
