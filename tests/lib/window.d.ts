/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file window.d.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * What the test page (src/main.ts) puts on window, for the code of the tests run by
 * page.evaluate( ). Types only: Node and the browser never read this file.
 */

import type * as X4 from "@x4";
import type * as X4Gantt from "@x4/gantt";
import type * as X4Planner from "@x4/planner";
import type * as X4MapView from "@x4/mapview";
import type * as Fixtures from "../src/fixtures";

declare global {
	interface Window {
		x4: typeof X4;									// all of x4
		x4gantt: typeof X4Gantt;						// the Gantt, an entry of its own
		x4planner: typeof X4Planner;					// the Planner, an entry of its own
		x4mapview: typeof X4MapView;					// the MapView, an entry of its own
		fixtures: typeof Fixtures;						// the data shared by several tests
		mount( content: X4.ComponentContent ): void;	// puts the components of a test on the stage, in place of those before
	}
}

export { };
