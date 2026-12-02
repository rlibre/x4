/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file x4tsx.d.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2025 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Box } from './components/boxes/boxes.js';
export { }

declare global {
	namespace JSX {
		interface IntrinsicElements {
			[ name: string ]: any;
		}

		interface IntrinsicClassAttributes<T> {
			ref?: [ owner: Box<any, any>, name: string ];
		}
	}
}

