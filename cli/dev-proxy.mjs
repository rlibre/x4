/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dev-proxy.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// x4js dev with dev.allowedHosts: a server in front of the esbuild one. It accepts in the Host
// header localhost, an IP address or a name of the list, and relays the rest of the request to
// esbuild as a stream.
//
// esbuild refuses any Host that is not localhost or one of its addresses, against DNS rebinding,
// and has no option to accept more names: the relay checks the Host itself, then gives esbuild
// one it accepts.

import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { warning } from "./log.mjs";

const LOOPBACK = "127.0.0.1";		// the address esbuild listens on behind the relay
const FIRST_DEFAULT_PORT = 8000;	// without a port, the first one tried, as esbuild does
const LAST_DEFAULT_PORT = 8009;		// the last one tried before a port given by the system

/**
 * The host of a Host header, in lowercase and without its port; an IPv6 address without its
 * brackets. "" when the header is missing.
 */
function hostName(hostHeader) {
	if (!hostHeader) {
		return "";
	}

	// an IPv6 address is between brackets, its port after them
	const lower = hostHeader.toLowerCase();
	if (lower.startsWith("[")) {
		const end = lower.indexOf("]");
		return end < 0 ? lower : lower.slice(1, end);
	}

	// a name or an IPv4 address: its port after the colon
	const colon = lower.indexOf(":");
	return colon < 0 ? lower : lower.slice(0, colon);
}

/**
 * True when the server answers to that host: localhost, an IP address, or a name of the list.
 * An IP address cannot be rebound, a name can: only the names of the list are added.
 * @param {string} name - the host of the request, from hostName()
 * @param {string[]} allowedHosts - the names of dev.allowedHosts, in lowercase
 */
function isAllowedHost(name, allowedHosts) {
	const isLocalhost = name === "localhost";
	const isAddress = net.isIP(name) !== 0;
	return isLocalhost || isAddress || allowedHosts.includes(name);
}

/**
 * The Origin header when its host is a name of the list, else "": a page under such a name
 * may read the answers of the server from another of its names (its live-reload stream on
 * localhost). An origin that cannot be read ("null"...) is not one.
 * @param {string} originHeader - the Origin header of the request, undefined when missing
 * @param {string[]} allowedHosts - the names of dev.allowedHosts, in lowercase
 */
function allowedOrigin(originHeader, allowedHosts) {
	if (!originHeader) {
		return "";
	}

	// URL.canParse first: new URL throws on a value that is not a URL
	if (!URL.canParse(originHeader)) {
		return "";
	}

	const name = new URL(originHeader).hostname;
	return allowedHosts.includes(name) ? originHeader : "";
}

/**
 * Answers a 403 to a request for a host the server does not answer to, as esbuild does, and
 * tells it in the terminal, once per host.
 * @param {Set<string>} refused - the hosts already told
 */
function refuse(res, name, refused) {
	if (!refused.has(name)) {
		refused.add(name);
		warning(`dev: the host "${name}" is not allowed; if it is yours, add it to dev.allowedHosts`);
	}

	res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
	res.end(`403 - Forbidden: The host "${name}" is not allowed (x4js dev: see dev.allowedHosts)`);
}

/**
 * Relays a request to esbuild, its Host checked first, and its answer back as it comes.
 * @param {number} targetPort - the port of esbuild, on the loopback
 * @param {string[]} allowedHosts - the names of dev.allowedHosts, in lowercase
 * @param {Set<string>} refused - the hosts already refused
 */
function relay(req, res, targetPort, allowedHosts, refused) {
	// a host the server does not answer to gets a 403, as from esbuild
	const name = hostName(req.headers.host);
	if (!isAllowedHost(name, allowedHosts)) {
		refuse(res, name, refused);
		return;
	}

	// the Host checked above is replaced by the address of esbuild, which it accepts
	const headers = {
		...req.headers,
		host: `${LOOPBACK}:${targetPort}`,
	};

	const upstream = http.request({
		host: LOOPBACK,
		port: targetPort,
		method: req.method,
		path: req.url,
		headers,
	});

	// a page under a name of the list may read the answer from another origin
	const origin = allowedOrigin(req.headers.origin, allowedHosts);

	// the answer goes back as it comes, without buffering: the events of /esbuild too
	upstream.on("response", (upstreamRes) => {
		const responseHeaders = { ...upstreamRes.headers };
		if (origin) {
			responseHeaders["access-control-allow-origin"] = origin;
		}

		res.writeHead(upstreamRes.statusCode, responseHeaders);
		upstreamRes.pipe(res);
	});

	// esbuild unreachable: a 502; an answer already started is cut
	upstream.on("error", (error) => {
		if (res.headersSent) {
			res.destroy();
			return;
		}

		res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
		res.end(`502 - Bad Gateway: ${error.message}`);
	});

	// the client gone before the end (a page closed or reloaded): the request to esbuild ends too
	res.on("close", () => {
		if (!res.writableFinished) {
			upstream.destroy();
		}
	});

	req.pipe(upstream);
}

/**
 * Listens on host and port; rejects with the error of the server (EADDRINUSE...).
 */
function listenOn(server, host, port) {
	return new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(port, host, () => {
			server.off("error", reject);
			resolve();
		});
	});
}

/**
 * Listens on host and port; without a port, as esbuild does: the first free one from 8000 to
 * 8009, else one the system gives.
 */
async function listen(server, host, port) {
	if (port !== undefined) {
		await listenOn(server, host, port);
		return;
	}

	// a port taken is passed; node lets listen() be called again after an error
	for (let candidate = FIRST_DEFAULT_PORT; candidate <= LAST_DEFAULT_PORT; candidate++) {
		try {
			await listenOn(server, host, candidate);
			return;
		}
		catch (error) {
			if (error.code !== "EADDRINUSE") {
				throw error;
			}
		}
	}

	await listenOn(server, host, 0);
}

/**
 * A free port of the loopback, given by the system, for esbuild behind the relay.
 * esbuild has no option for a port of the system: its port 0 tries 8000 to 8009 first, and
 * would take the port the relay looks for. The port is free when read; another process taking
 * it in the moment before esbuild listens makes the start fail, as a port in use does.
 * @returns {Promise<number>}
 */
export async function freeLoopbackPort() {
	const probe = net.createServer();
	await listenOn(probe, LOOPBACK, 0);
	const port = probe.address().port;
	await new Promise((resolve) => probe.close(resolve));
	return port;
}

/**
 * Starts the relay on host and port, in front of esbuild on targetPort of the loopback.
 * @param {object} options
 * @param {string} options.host - the address to listen on
 * @param {number} [options.port] - the port; undefined: as esbuild chooses one
 * @param {{ certfile: string, keyfile: string }} [options.tls] - given: the relay serves https
 * @param {string[]} options.allowedHosts - the names of dev.allowedHosts, in lowercase
 * @param {number} options.targetPort - the port esbuild serves on, on the loopback
 * @returns {Promise<{ port: number, close: () => Promise<void> }>} once it listens
 */
export async function startDevProxy({ host, port, tls, allowedHosts, targetPort }) {
	// each request is relayed; a host refused is told once
	const refused = new Set();
	const handler = (req, res) => relay(req, res, targetPort, allowedHosts, refused);

	// over https, the relay holds the certificate: esbuild stays in http, on the loopback
	let server;
	if (tls) {
		const credentials = {
			cert: fs.readFileSync(tls.certfile),
			key: fs.readFileSync(tls.keyfile),
		};
		server = https.createServer(credentials, handler);
	}
	else {
		server = http.createServer(handler);
	}

	await listen(server, host, port);

	/**
	 * Stops listening and closes every connection, the open streams of /esbuild too.
	 */
	function close() {
		return new Promise((resolve) => {
			server.close(() => resolve());
			server.closeAllConnections();
		});
	}

	return {
		port: server.address().port,
		close,
	};
}
