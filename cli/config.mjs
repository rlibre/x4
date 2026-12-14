/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file config.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4.config.json: its defaults, the .env files and the ${VAR} it expands, the paths it resolves.

import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { isArray, isBoolean, isPlainObject, isString, isStringArray } from "./tools.mjs";

export const DEFAULT_CONFIG_FILE = "x4.config.json";	// the config file read when none is given

// the values taken when x4.config.json leaves them out
const DEFAULTS = Object.freeze({
	entryPoints: ["src/main.ts"],
	outdir: "./bin",
	copy: [],
	external: [],
	define: {},
	dev: {
		host: "127.0.0.1",
		https: false,
		allowedHosts: [],
	},
});

// a host name: labels of letters, digits and "-", separated by dots; no "*", port or scheme
const HOST_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

/**
 * Replaces each $NAME and ${NAME} of a string by the value of that variable of env.
 * Throws when a variable is not defined. A value that is not a string is returned as is.
 * @param {object} env - the variables, process.env by default
 * @param {(text: string) => string} escape - applied to each value before it is inserted
 */
export function expandEnv(value, env = process.env, escape = (text) => text) {
	if (!isString(value)) {
		return value;
	}

	// a name starts with a letter or "_"; a "$" that no name follows stays as is
	return value.replace(
		/\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g,
		(_, braced, plain) => {
			const name = braced ?? plain;
			const result = env[name];
			if (result === undefined) {
				throw new Error(`Environment variable '${name}' is not defined`);
			}

			return escape(result);
		},
	);
}

/**
 * Escapes the value of a variable put in a define value.
 * A define value is a JavaScript expression, usually a double-quoted string literal
 * ("\"$NAME\""): a quote or a backslash in the value must not end or corrupt that literal.
 */
function escapeForDefine(text) {
	// the JSON string without its quotes: escaped as in a double-quoted literal
	return JSON.stringify(text).slice(1, -1);
}

/**
 * The absolute path of a config value, once its variables are expanded: an absolute
 * path is kept, a relative one is taken from root.
 */
export function resolvePath(root, value, env = process.env) {
	const expanded = expandEnv(value, env);
	return path.isAbsolute(expanded)
		? path.normalize(expanded)
		: path.resolve(root, expanded);
}

/**
 * The absolute path of the config file, x4.config.json in root by default.
 */
export function resolveConfigFile(root, configFile = DEFAULT_CONFIG_FILE, env = process.env) {
	return resolvePath(root, configFile, env);
}

/**
 * Reads the file given to --env, lines of NAME=value.
 * Returns its absolute path and the environment to expand the config with: the
 * variables of the file, under those already defined, which win as with `node --env-file`.
 *
 * The option is named --env, not --env-file, to stay apart from node's own option.
 */
export function loadEnvFile(root, file, env = process.env) {
	// the path of the file may itself hold variables
	const filename = resolvePath(root, file, env);

	// its variables; a missing file gets its own message
	let variables;
	try {
		variables = parseEnv(fs.readFileSync(filename, "utf8"));
	}
	catch (error) {
		if (error.code === "ENOENT") {
			throw new Error(`Env file not found: ${filename}`);
		}

		throw new Error(`Cannot read env file '${filename}': ${error.message}`);
	}

	// Inherit from the environment instead of copying it: process.env has
	// its own lookup rules (names are case-insensitive on Windows).
	// A variable of the file is added only when the environment does not define it.
	const merged = Object.create(env);

	for (const [name, value] of Object.entries(variables)) {
		if (env[name] === undefined) {
			Object.defineProperty(merged, name, { value, enumerable: true });
		}
	}

	return { filename, env: merged };
}

/**
 * The parsed content of a JSON file; throws with the file name when it cannot be read or parsed.
 */
function readJson(filename) {
	try {
		return JSON.parse(fs.readFileSync(filename, "utf8"));
	}
	catch (error) {
		throw new Error(`Cannot read config '${filename}': ${error.message}`);
	}
}

/**
 * Checks the copy entries of the config: an array of { from, to } strings, each `to`
 * a path inside outdir. Throws on the first wrong entry.
 */
function validateCopy(copy, env) {
	if (!isArray(copy)) {
		throw new Error("copy must be an array");
	}

	for (const item of copy) {
		const isEntry = isPlainObject(item) && isString(item.from) && isString(item.to);
		if (!isEntry) {
			throw new Error("Each copy entry must contain string 'from' and 'to' fields");
		}

		// checked once expanded: a $NAME could hold "..".
		// A root: "D:assets" is not absolute, but goes to the folder of D:
		const to = expandEnv(item.to, env);
		if (path.isAbsolute(to) || path.parse(to).root) {
			throw new Error(`copy destination must be relative to outdir: '${item.to}'`);
		}

		// nor may it climb out of outdir
		const normalized = path.normalize(to);
		if (normalized === ".." || normalized.startsWith(`..${path.sep}`)) {
			throw new Error(`copy destination escapes outdir: '${item.to}'`);
		}
	}
}

/**
 * Checks dev.allowedHosts: an array of exact host names, each under ".localhost".
 * Throws on the first wrong entry.
 */
function validateAllowedHosts(allowedHosts) {
	if (!isArray(allowedHosts)) {
		throw new Error("dev.allowedHosts must be an array of host names");
	}

	for (const name of allowedHosts) {
		// exact names only: a wildcard, a port, a scheme or an IPv6 address is not one
		const isHostName = isString(name) && HOST_NAME.test(name);
		if (!isHostName) {
			throw new Error(`dev.allowedHosts: ${JSON.stringify(name)} is not a host name (exact names only, no wildcard or port)`);
		}

		// browsers send a name under .localhost to the machine itself; any other name is
		// resolved by DNS, which lets a page of another site reach the server (DNS rebinding)
		const isUnderLocalhost = name.toLowerCase().endsWith(".localhost");
		if (!isUnderLocalhost) {
			throw new Error(`dev.allowedHosts: "${name}" must be a name under ".localhost" (localhost and IP addresses are always allowed; other names are resolved by DNS and open the server to DNS rebinding)`);
		}
	}
}

/**
 * Reads and checks the config of the project in root, and returns it complete: defaults
 * filled in, variables expanded, paths absolute. Throws on the first wrong value.
 * @param {object} env - the variables to expand $NAME with
 * @param {boolean} options.explicit - true: the config file was named by the user, so it must exist;
 * false: a missing file gives the defaults
 */
export function loadConfig(root = process.cwd(), configFile = DEFAULT_CONFIG_FILE, env = process.env, { explicit = false } = {}) {
	root = path.resolve(root);
	const filename = resolveConfigFile(root, configFile, env);

	// the file, or an empty config; it must hold an object
	let cfg = {};
	if (fs.existsSync(filename)) {
		cfg = readJson(filename);
	}
	else if (explicit) {
		throw new Error(`Config file not found: ${filename}`);
	}

	if (!isPlainObject(cfg)) {
		throw new Error("x4 config must be an object");
	}

	// the build part: each value, or its default, checked
	const entryPoints = cfg.entryPoints ?? DEFAULTS.entryPoints;
	if (!isStringArray(entryPoints) || !entryPoints.length) {
		throw new Error("entryPoints must be a non-empty array of strings");
	}

	const copy = cfg.copy ?? DEFAULTS.copy;
	validateCopy(copy, env);

	const external = cfg.external ?? DEFAULTS.external;
	if (!isStringArray(external)) {
		throw new Error("external must be an array of strings");
	}

	const define = cfg.define ?? DEFAULTS.define;
	if (!isPlainObject(define)) {
		throw new Error("define must be an object");
	}

	if (!isStringArray(Object.values(define))) {
		throw new Error("define values must be strings containing esbuild define expressions");
	}

	// the dev server part; its port stays undefined when not given, tls is checked only when present
	const devCfg = cfg.dev ?? {};
	if (!isPlainObject(devCfg)) {
		throw new Error("dev must be an object");
	}

	const host = devCfg.host ?? DEFAULTS.dev.host;
	if (!isString(host) || !host) {
		throw new Error("dev.host must be a non-empty string");
	}

	const port = devCfg.port;
	if (port !== undefined && (!Number.isInteger(port) || port < 0 || port > 65535)) {
		throw new Error("dev.port must be an integer between 0 and 65535");
	}

	const https = devCfg.https ?? DEFAULTS.dev.https;
	if (!isBoolean(https)) {
		throw new Error("dev.https must be a boolean");
	}

	if (devCfg.tls !== undefined) {
		if (!isPlainObject(devCfg.tls)) {
			throw new Error("dev.tls must be an object");
		}

		if (!isString(devCfg.tls.cert) || !isString(devCfg.tls.key)) {
			throw new Error("dev.tls requires string 'cert' and 'key' fields");
		}
	}

	// the Host header compares without case: the names are kept in lowercase
	const allowedHosts = devCfg.allowedHosts ?? DEFAULTS.dev.allowedHosts;
	validateAllowedHosts(allowedHosts);
	const normalizedHosts = allowedHosts.map((name) => name.toLowerCase());

	// the output folder, never a filesystem root
	const outdirRaw = cfg.outdir ?? DEFAULTS.outdir;
	if (!isString(outdirRaw)) {
		throw new Error("outdir must be a string");
	}

	const outdir = resolvePath(root, outdirRaw, env);
	if (outdir === path.parse(outdir).root) {
		throw new Error("outdir cannot be a filesystem root");
	}

	// the output folder is emptied before each build: it must not be the project, nor a folder that holds it
	const fromOutdir = path.relative(outdir, root);
	if (fromOutdir !== ".." && !fromOutdir.startsWith(`..${path.sep}`) && !path.isAbsolute(fromOutdir)) {
		throw new Error(`outdir cannot be the project root, nor a folder that contains it: '${outdir}'`);
	}

	// raw esbuild options, taken as they are
	let esbuildOptions = {};
	if (cfg.esbuild !== undefined) {
		if (!isPlainObject(cfg.esbuild)) {
			throw new Error("esbuild must be an object");
		}

		esbuildOptions = { ...cfg.esbuild };
	}

	// the paths resolved, the define values expanded with their variables escaped
	return {
		root,
		configFile: filename,
		entryPoints: entryPoints.map((entry) => resolvePath(root, entry, env)),
		outdir,
		copy: copy.map((item) => ({
			from: resolvePath(root, item.from, env),
			to: path.normalize(expandEnv(item.to, env)),
		})),
		external: [...external],
		define: Object.fromEntries(
			Object.entries(define).map(([name, value]) => [name, expandEnv(value, env, escapeForDefine)]),
		),
		dev: {
			host,
			port,
			https,
			tls: devCfg.tls ? { ...devCfg.tls } : undefined,
			allowedHosts: normalizedHosts,
		},
		esbuild: esbuildOptions,
	};
}

/**
 * The absolute paths of the certificate and of the private key of dev.tls, named as
 * esbuild's serve options ({ certfile, keyfile }). Throws when dev.tls is missing or a
 * file does not exist.
 */
export function resolveTls(config, env = process.env) {
	const tls = config.dev.tls;
	if (!tls) {
		throw new Error("HTTPS is enabled but dev.tls.cert/key are not configured");
	}

	// the paths are taken from the project root
	const certfile = resolvePath(config.root, tls.cert, env);
	const keyfile = resolvePath(config.root, tls.key, env);

	// both files must exist
	if (!fs.existsSync(certfile)) {
		throw new Error(`TLS certificate not found: ${certfile}`);
	}

	if (!fs.existsSync(keyfile)) {
		throw new Error(`TLS private key not found: ${keyfile}`);
	}

	return { certfile, keyfile };
}
