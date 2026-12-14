/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dev.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4js dev: builds, serves and builds again the project while its files change.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import esbuild from "esbuild";
import { DEFAULT_CONFIG_FILE, expandEnv, loadConfig, loadEnvFile, resolveConfigFile, resolveTls } from "./config.mjs";
import { createBuildOptions } from "./build-options.mjs";
import { freeLoopbackPort, startDevProxy } from "./dev-proxy.mjs";
import { info, success, failure, warning } from "./log.mjs";

/**
 * Opens url in the default browser of the system, without waiting for it.
 */
function openBrowser(url) {
	// the opener of each system; on Windows, "start" takes its first quoted argument as a title
	let command;
	let args;

	if (process.platform === "win32") {
		command = "cmd";
		args = ["/c", "start", "", url];
	}
	else if (process.platform === "darwin") {
		command = "open";
		args = [url];
	}
	else {
		command = "xdg-open";
		args = [url];
	}

	// detached and unreferenced: this process never waits for the opener
	const child = spawn(command, args, {
		detached: true,
		stdio: "ignore",
	});

	// no browser could be started (xdg-open missing...): the server goes on
	child.on("error", (error) => warning(`cannot open the browser: ${error.message}`));
	child.unref();
}

/**
 * True when the server uses https: --http or --https when given, else dev.https of the config.
 * Throws when both options are given.
 * @param {object} values - the parsed command line options
 */
function protocolConfig(config, values) {
	if (values.http && values.https) {
		throw new Error("--http and --https are mutually exclusive");
	}

	// the config, unless an option says otherwise
	let https = config.dev.https;
	if (values.http) {
		https = false;
	}

	if (values.https) {
		https = true;
	}

	return https;
}

/**
 * The URL to show and open for the server: a wildcard address becomes the loopback one,
 * an IPv6 address is put between brackets.
 * @param {boolean} https - true: an https URL
 */
function serverUrl(host, port, https) {
	let displayHost = host;
	if (host === "0.0.0.0") {
		displayHost = "127.0.0.1";
	}
	else if (host === "::") {
		displayHost = "[::1]";
	}
	else if (host.includes(":") && !host.startsWith("[")) {
		displayHost = `[${host}]`;
	}

	return `${https ? "https" : "http"}://${displayHost}:${port}`;
}

/**
 * Runs `x4js dev` in root: builds the project, serves its outdir, builds again on each
 * change, and restarts when the config file changes. Stops on SIGINT or SIGTERM.
 * @param {string[]} argv - the options that follow `dev` on the command line
 * @returns {Promise<{ stop: () => Promise<void> }>} once the server is up; stop() closes it
 */
export async function dev(argv = [], root = process.cwd()) {
	// the options; no positional argument, a --port of digits only
	const { values, positionals } = parseArgs({
		args: argv,
		options: {
			config: { type: "string" },
			env: { type: "string" },
			host: { type: "string" },
			port: { type: "string" },
			http: { type: "boolean", default: false },
			https: { type: "boolean", default: false },
			open: { type: "boolean", default: false },
		},
		allowPositionals: true,
		strict: true,
	});

	if (positionals.length) {
		throw new Error(`Unexpected argument: ${positionals[0]}`);
	}

	if (values.port !== undefined && !/^\d+$/.test(values.port)) {
		throw new Error("--port must be an integer");
	}

	// the config file, named on the command line or the default one
	const configArg = values.config ? expandEnv(values.config) : DEFAULT_CONFIG_FILE;
	const explicitConfig = values.config !== undefined;
	const watchedConfigFile = resolveConfigFile(root, configArg);

	let context;							// the esbuild context that builds and serves; undefined between two starts
	let proxy;								// the relay in front of esbuild, with dev.allowedHosts; else undefined
	let configWatcher;						// the fs watcher of the folder of the config file
	let stopping = false;					// true once stop() was called
	let restartTimer;						// the pending reload, while config changes come in
	let restartChain = Promise.resolve();	// the reloads run so far, one after the other
	let browserOpened = false;				// true once the browser was opened: --open acts once

	/**
	 * Reads the env file (--env) and the config.
	 * Read again on each (re)start, so an edited env file is taken into
	 * account when the config is reloaded.
	 */
	function load() {
		const envFile = values.env ? loadEnvFile(root, values.env) : undefined;
		const env = envFile?.env ?? process.env;
		const config = loadConfig(root, configArg, env, { explicit: explicitConfig });
		return { config, env, envFile };
	}

	/**
	 * Builds, watches and serves the project with the config given by load().
	 * Throws when the server cannot start; the new context is then disposed.
	 */
	async function start({ config, env, envFile }) {
		// host and port: the command line wins over the config; no port lets esbuild choose
		const host = values.host ?? config.dev.host;
		const port = values.port === undefined ? config.dev.port : Number(values.port);
		if (port !== undefined && (port < 0 || port > 65535)) {
			throw new Error("--port must be between 0 and 65535");
		}

		// over https, the certificate and key of dev.tls
		const useHttps = protocolConfig(config, values);
		let tls;
		if (useHttps) {
			tls = resolveTls(config, env);
		}

		// the outdir is served: by esbuild on host and port, or, with dev.allowedHosts, by esbuild
		// in http on a port of the loopback, behind the relay that listens on host and port
		const useProxy = config.dev.allowedHosts.length > 0;
		const serveOptions = {
			servedir: config.outdir,
		};

		if (useProxy) {
			serveOptions.host = "127.0.0.1";
			serveOptions.port = await freeLoopbackPort();
		}
		else {
			serveOptions.host = host;
			if (port !== undefined) {
				serveOptions.port = port;
			}

			if (tls) {
				Object.assign(serveOptions, tls);
			}
		}

		// a new context, kept only once it watches and serves, with its relay if any
		const next = await esbuild.context(createBuildOptions(config, "dev"));
		try {
			await next.watch();
			const result = await next.serve(serveOptions);

			// the host asked when esbuild listens on it, else the first one it gives
			let actualHost = result.hosts.includes(host) ? host : (result.hosts[0] ?? host);
			let actualPort = result.port;

			// the relay is the server the page sees
			if (useProxy) {
				proxy = await startDevProxy({
					host,
					port,
					tls,
					allowedHosts: config.dev.allowedHosts,
					targetPort: result.port,
				});
				actualHost = host;
				actualPort = proxy.port;
			}

			context = next;

			// what serves, told in the terminal
			const url = serverUrl(actualHost, actualPort, useHttps);
			info("mode", "dev");
			info("config", config.configFile);
			if (envFile) {
				info("env file", envFile.filename);
			}

			info("outdir", config.outdir);
			success("server", url);
			if (useProxy) {
				info("hosts", config.dev.allowedHosts.join(", "));
			}

			// --open opens the browser on the first start only, not on a reload
			if (values.open && !browserOpened) {
				browserOpened = true;
				openBrowser(url);
			}
		}
		catch (error) {
			// a context that does not serve is not kept
			await next.dispose();
			throw error;
		}
	}

	/**
	 * Closes the relay, if any, then the esbuild context; nothing serves until the next start.
	 */
	async function closeServer() {
		const previousProxy = proxy;
		const previousContext = context;
		proxy = undefined;
		context = undefined;

		// the relay first: its open streams end before esbuild goes
		if (previousProxy) {
			await previousProxy.close();
		}

		if (previousContext) {
			await previousContext.dispose();
		}
	}

	/**
	 * Restarts the server with the config read again. A wrong config is reported and
	 * the running server is kept; a failed restart is reported, and no server runs until
	 * the config changes again.
	 */
	async function reload() {
		// the new config and its certificate are checked before the running server is stopped
		let loaded;
		try {
			loaded = load();
			protocolConfig(loaded.config, values);
			if (values.https || (!values.http && loaded.config.dev.https)) {
				resolveTls(loaded.config, loaded.env);
			}
		}
		catch (error) {
			failure(`config: ${error.message}`);
			return;
		}

		// the running server stops first: the new one may take the same port
		await closeServer();

		// then starts again; a failure is only reported
		try {
			await start(loaded);
			success("config", "reloaded");
		}
		catch (error) {
			failure(`restart: ${error.message}`);
		}
	}

	/**
	 * Reloads 150 ms after the last change of the config file: an editor that saves in
	 * several writes gives one reload. Reloads never overlap, and one that fails does not
	 * stop the next.
	 */
	function scheduleReload() {
		clearTimeout(restartTimer);
		restartTimer = setTimeout(() => {
			restartChain = restartChain.then(reload, reload);
		}, 150);
	}

	// the first start: an error here is thrown, nothing is watched
	await start(load());

	// the folder is watched, not the file: the file may not exist, or be replaced when
	// saved; a change without a file name may be the config, so it reloads too
	const watchDir = path.dirname(watchedConfigFile);
	const watchName = path.basename(watchedConfigFile);
	configWatcher = fs.watch(watchDir, { persistent: true }, (_event, filename) => {
		if (filename === null || filename.toString() === watchName) {
			scheduleReload();
		}
	});

	/**
	 * Stops watching the config and closes the server; a second call does nothing.
	 */
	async function stop() {
		if (stopping) {
			return;
		}

		// no new reload, then the one running ends before the server is closed
		stopping = true;
		clearTimeout(restartTimer);
		configWatcher?.close();
		await restartChain.catch(() => {});
		await closeServer();
	}

	// Ctrl+C or a kill closes the server before the process ends
	process.once("SIGINT", async () => {
		await stop();
		process.exit(0);
	});
	process.once("SIGTERM", async () => {
		await stop();
		process.exit(0);
	});

	return { stop };
}
