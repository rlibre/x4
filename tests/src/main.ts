/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file main.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The page of the tests (specs/*.test.ts): an application whose main view is an empty stage.
 * Each test builds its own components from window.x4 (and window.x4gantt, x4planner, x4mapview,
 * the components that have an entry of their own) and puts them on the stage by
 * window.mount( ); the data shared by several tests is in window.fixtures.
 */

import * as x4 from "@x4";
import * as x4gantt from "@x4/gantt";
import * as x4planner from "@x4/planner";
import * as x4mapview from "@x4/mapview";
import * as fixtures from "./fixtures";

// the place of the components of a test: mount( ) replaces those of the test before. The height
// of the window, as an application gives its main view: the body has only the height of its
// content, a component in flex would get none, and a centered popup centers on the body
const stage = new x4.VBox( { id: "stage", style: { height: "100vh" } } );

/**
 * The application of the page: its main view is the stage.
 */
class TestApp extends x4.Application {

	/**
	 * Shows the stage as the main view.
	 */
	constructor( ) {
		super( { } );
		this.setMainView( stage );
	}
}

new TestApp( );

// what the tests reach from page.evaluate( ), typed in lib/window.d.ts
window.x4 = x4;
window.x4gantt = x4gantt;
window.x4planner = x4planner;
window.x4mapview = x4mapview;
window.fixtures = fixtures;
window.mount = ( content: x4.ComponentContent ) => {
	stage.setContent( content );
};
