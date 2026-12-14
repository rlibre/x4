/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file templates-source.mjs
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The templates of x4js create: listed and downloaded from the repository rlibre/x4-templates.

import { isArray, isPlainObject, isString } from "./tools.mjs";

const OWNER = "rlibre";			// the GitHub account of the repository
const REPO = "x4-templates";	// the repository of the templates
const REF = "main";				// the branch read

/**
 * The headers of the requests to GitHub.
 * @param {string} version - the version of x4js, given in the User-Agent
 */
function headers(version = "unknown") {
	return {
		"Accept": "application/vnd.github+json",
		"User-Agent": `x4js/${version}`,
		"X-GitHub-Api-Version": "2022-11-28",
	};
}

/**
 * Fetches url; throws when the status of the response is not a success.
 * @returns {Promise<Response>}
 */
async function checkedFetch(url, options) {
	const response = await fetch(url, options);
	if (!response.ok) {
		throw new Error(`Template repository request failed (${response.status} ${response.statusText})`);
	}

	return response;
}

/**
 * The templates listed in templates.json, at the root of the repository; throws when the
 * file is not valid.
 * @param {string} version - the version of x4js, given in the User-Agent
 * @returns {Promise<Record<string, string>>} the description of each template, by name
 */
export async function fetchTemplates(version = "unknown") {
	// the file, read raw
	const url = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${REF}/templates.json`;
	const response = await checkedFetch(url, { headers: headers(version) });
	const manifest = await response.json();

	// an object of names, each with a text
	if (!isPlainObject(manifest)) {
		throw new Error("Invalid templates.json");
	}

	for (const [name, description] of Object.entries(manifest)) {
		if (!name || !isString(description)) {
			throw new Error("Invalid templates.json entry");
		}
	}

	return manifest;
}

/**
 * The files of a template: those of its folder in the repository, found in the whole tree of
 * the branch; throws when it has none.
 * @param {string} name - the template, the name of its folder
 * @param {string} version - the version of x4js, given in the User-Agent
 * @returns {Promise<{ path: string, url: string }[]>} each file: its path in the template
 *     folder, its raw url
 */
export async function fetchTemplateFiles(name, version = "unknown") {
	// all the files of the branch, in one request
	const treeUrl = `https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${REF}?recursive=1`;
	const response = await checkedFetch(treeUrl, { headers: headers(version) });
	const tree = await response.json();

	if (!isArray(tree.tree)) {
		throw new Error("Invalid template repository tree");
	}

	// the files under the folder of the template; each part of the path encoded in the url
	const prefix = `${name}/`;
	const files = tree.tree
		.filter((item) => item.type === "blob" && item.path.startsWith(prefix))
		.map((item) => ({
			path: item.path.slice(prefix.length),
			url: `https://raw.githubusercontent.com/${OWNER}/${REPO}/${REF}/${item.path.split("/").map(encodeURIComponent).join("/")}`,
		}));

	if (!files.length) {
		throw new Error(`Template '${name}' contains no files`);
	}

	return files;
}

/**
 * The content of a file of a template.
 * @param {string} url - its raw url, as fetchTemplateFiles gives it
 * @param {string} version - the version of x4js, given in the User-Agent
 * @returns {Promise<Buffer>}
 */
export async function downloadTemplateFile(url, version = "unknown") {
	const response = await checkedFetch(url, { headers: headers(version) });
	return Buffer.from(await response.arrayBuffer());
}
