/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dev-client.js
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// Put in the page by x4js dev: reloads it when the project was built again.

import copyState from "x4:copy-state";

// a page under a name of .localhost is served through a webview that relays it (Wails on
// Windows): such a relay holds each answer until its end, and an event stream never ends.
// A name under .localhost is the machine itself: the stream is opened on localhost, at the
// port of the page
const isRelayed = location.hostname.endsWith(".localhost");
const streamUrl = isRelayed ? `${location.protocol}//localhost:${location.port}/esbuild` : "/esbuild";

const events = new EventSource(streamUrl);	// the live-reload events of the esbuild server

// Keep the copy-state module in the bundle so changes to copied files also
// produce a changed JS output and therefore a live-reload event.
Object.defineProperty(events, "__x4CopyState", { value: copyState });

// after a build that changed the output: the files added, removed or updated, as URL paths
events.addEventListener("change", (event) => {
	const change = JSON.parse(event.data);
	const changed = [...change.added, ...change.removed, ...change.updated];

	// only stylesheets updated: each link to one is swapped for a fresh copy, without
	// reloading the page; the old link goes once the new one is loaded, so nothing blinks
	if (
		change.added.length === 0 &&
		change.removed.length === 0 &&
		change.updated.length > 0 &&
		change.updated.every((file) => file.endsWith(".css"))
	) {
		const pending = new Set(change.updated);
		const links = document.querySelectorAll('link[rel="stylesheet"]');

		for (const link of links) {
			const current = new URL(link.href);
			if (!pending.has(current.pathname)) {
				continue;
			}

			// a new query string, so the browser does not take it from its cache
			const next = link.cloneNode();
			const url = new URL(link.href);
			url.searchParams.set("x4", Date.now().toString());
			next.href = url.href;
			next.onload = () => link.remove();
			link.after(next);
			pending.delete(current.pathname);
		}

		// all were linked in the page: done
		if (pending.size === 0) {
			return;
		}
	}

	// anything else, or a stylesheet the page does not link: the whole page is reloaded
	if (changed.length) {
		location.reload();
	}
});
