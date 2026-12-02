/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file main.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The command line x4js: reads the command (create, templates, dev, build) and runs it.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { failure, info } from "./log.mjs";

const cliDir = path.dirname(fileURLToPath(import.meta.url));	// the folder of the x4js command line
const packageFile = path.join(cliDir, "..", "package.json");	// the package.json of x4js

/**
 * The version of this x4js, read in its package.json; "unknown" when it cannot be read.
 * @returns {string}
 */
function getVersion() {
	try {
		return JSON.parse(fs.readFileSync(packageFile, "utf8")).version ?? "unknown";
	}
	catch {
		return "unknown";
	}
}

/**
 * Prints the usage of x4js: its commands and their options.
 * @param {string} version
 */
function printHelp(version) {
	console.log(`x4js ${version}

Usage:
  x4js create <project> [--template <name>] [--no-install]
  x4js templates
  x4js dev [--config <file>] [--env <file>] [--host <host>] [--port <port>] [--http|--https] [--open]
  x4js build [--config <file>] [--env <file>] [--debug]

Options:
  --config <file>          Config file (default: x4.config.json)
  --env <file>             File of NAME=value lines, for $NAME in the config
  -t, --template <name>    create: template to use (default: app)
  --no-install             create: do not run npm install
  --host <host>            dev: address to listen on (default: 127.0.0.1)
  --port <port>            dev: port to listen on (default: the first free port from 8000)
  --http, --https          dev: force the protocol, whatever the config says
  --open                   dev: open the browser once the server is ready
  --debug                  build: not minified, with source maps
  -h, --help               Show help
  -v, --version            Show version`);
}

const version = getVersion();						// the version of this x4js
const [command, ...argv] = process.argv.slice(2);	// the command, then its arguments

// x4js <command> --help: the help, that gives the options of every command
const help = argv.includes("--help") || argv.includes("-h");

// the module of a command is loaded only when it runs; an error ends x4js with its
// message and the exit code 1
try {
	switch (help ? "help" : command) {
		case "create": {
			const { create } = await import("./create.mjs");
			await create(argv, { version });
			break;
		}
		case "templates": {
			const { templates } = await import("./templates.mjs");
			await templates(argv, { version });
			break;
		}
		case "dev": {
			info("x4js", version);
			const { dev } = await import("./dev.mjs");
			await dev(argv);
			break;
		}
		case "build": {
			info("x4js", version);
			const { build } = await import("./build.mjs");
			await build(argv);
			break;
		}
		case undefined:
		case "help":
		case "--help":
		case "-h": {
			printHelp(version);
			break;
		}
		case "--version":
		case "-v": {
			console.log(version);
			break;
		}
		default: {
			throw new Error(`Unknown command '${command}'. Run 'x4js --help'.`);
		}
	}
}
catch (error) {
	failure(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
