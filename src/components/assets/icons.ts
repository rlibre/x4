/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file icons.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The icons of the components of x4, as svg text.

const x4icons = {
	check: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 7" fill="none" aria-hidden="true"><path fill="currentColor" d="M0.82 2.89L3.59 5.46L9.17 0.14L9.86 0.87L3.61 6.84L0.14 3.63Z"/></svg>`,
	empty: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path opacity=".4" d="M1.5 13.5L4 6.5L15 6.5L12.5 13.5Z"/><path d="M1 14L1 2L6.21 2L7.71 3.5L14 3.5L14 7L13 7L13 4.5L7.29 4.5L5.79 3L2 3L2 14ZM0.79 14L3.65 6L15.71 6L12.85 14ZM12.15 13L14.29 7L4.35 7L2.21 13Z"/></svg>`,
	radio: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 5 5" aria-hidden="true"><circle class="fa-primary" cx="2.5" cy="2.5" r="2.5" ></circle><circle class="fa-secondary" cx="2.5" cy="2.5" r="1.25"></circle></svg>`,
	chevron: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 4.79L8 10.29L13.5 4.79L14.21 5.5L8 11.71L1.79 5.5Z"/></svg>`,
	updown: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none"><path class="fa-primary" fill="currentColor" d="M4.29 6L8 2.29L11.71 6L11 6.71L8 3.71L5 6.71ZM5 9.29L8 12.29L11 9.29L11.71 10L8 13.71L4.29 10Z"/></svg>`,
	star: {
		solid: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0.7L10.03 5.91L15.61 6.23L11.28 9.77L12.7 15.17L8 12.15L3.3 15.17L4.72 9.77L0.39 6.23L5.97 5.91Z"/></svg>`,
	},
	question: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path class="fa-secondary" opacity=".4" d="M4.5 1.5L11.5 1.5L11.89 1.53L12.28 1.6L12.65 1.73L13 1.9L13.33 2.12L13.62 2.38L13.88 2.67L14.1 3L14.27 3.35L14.4 3.72L14.47 4.11L14.5 4.5L14.5 8.5L14.47 8.89L14.4 9.28L14.27 9.65L14.1 10L13.88 10.33L13.62 10.62L13.33 10.88L13 11.1L12.65 11.27L12.28 11.4L11.89 11.47L11.5 11.5L7.5 11.5L4.5 14.5L4.5 11.5L4.11 11.47L3.72 11.4L3.35 11.27L3 11.1L2.67 10.88L2.38 10.62L2.12 10.33L1.9 10L1.73 9.65L1.6 9.28L1.53 8.89L1.5 8.5L1.5 4.5L1.53 4.11L1.6 3.72L1.73 3.35L1.9 3L2.12 2.67L2.38 2.38L2.67 2.12L3 1.9L3.35 1.73L3.72 1.6L4.11 1.53Z"/><path class="fa-primary" d="M4.48 1L11.52 1L11.96 1.03L12.41 1.12L12.84 1.27L13.25 1.47L13.63 1.72L13.98 2.02L14.28 2.37L14.53 2.75L14.73 3.16L14.88 3.59L14.97 4.04L15 4.48L15 8.52L14.97 8.96L14.88 9.41L14.73 9.84L14.53 10.25L14.28 10.63L13.98 10.98L13.63 11.28L13.25 11.53L12.84 11.73L12.41 11.88L11.96 11.97L11.52 12L7.71 12L4 15.71L4 11.97L4.04 11.97L3.59 11.88L3.16 11.73L2.75 11.53L2.37 11.28L2.02 10.98L1.72 10.63L1.47 10.25L1.27 9.84L1.12 9.41L1.03 8.96L1 8.52L1 4.48L1.03 4.04L1.12 3.59L1.27 3.16L1.47 2.75L1.72 2.37L2.02 2.02L2.37 1.72L2.75 1.47L3.16 1.27L3.59 1.12L4.04 1.03ZM4.17 2.02L3.85 2.09L3.54 2.19L3.25 2.34L2.98 2.52L2.73 2.73L2.52 2.98L2.34 3.25L2.19 3.54L2.09 3.85L2.02 4.17L2 4.52L2 8.48L2.02 8.83L2.09 9.15L2.19 9.46L2.34 9.75L2.52 10.02L2.73 10.27L2.98 10.48L3.25 10.66L3.54 10.81L3.85 10.91L4.17 10.98L5 11.03L5 13.29L7.29 11L11.48 11L11.83 10.98L12.15 10.91L12.46 10.81L12.75 10.66L13.02 10.48L13.27 10.27L13.48 10.02L13.66 9.75L13.81 9.46L13.91 9.15L13.98 8.83L14 8.48L14 4.52L13.98 4.17L13.91 3.85L13.81 3.54L13.66 3.25L13.48 2.98L13.27 2.73L13.02 2.52L12.75 2.34L12.46 2.19L12.15 2.09L11.83 2.02L11.48 2L4.52 2ZM6 4.9A2 2 0 1 1 9 6.63L8.5 7.1V8h-1V6.8l1-1.03A1 1 0 1 0 7 4.9zM7.35 9.1A0.65 0.65 0 1 1 8.65 9.1A0.65 0.65 0 1 1 7.35 9.1Z"/></svg>`,
	checked: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M1 8A7 7 0 1 1 15 8A7 7 0 1 1 1 8Z"/><g class="mark" fill="#fff"><path d="M5 7.79L7 9.79L11 5.79L11.71 6.5L7 11.21L4.29 8.5Z"/></g></svg>`,
	danger: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M1 8A7 7 0 1 1 15 8A7 7 0 1 1 1 8Z"/><g class="mark" fill="#fff"><path d="M7.5 4h1v4.5h-1z"/><path d="M7.35 11A0.65 0.65 0 1 1 8.65 11A0.65 0.65 0 1 1 7.35 11Z"/></g></svg>`,
	loading: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path opacity=".4" d="M1.5 8A6.5 6.5 0 1 1 14.5 8A6.5 6.5 0 1 1 1.5 8ZM2.5 8A5.5 5.5 0 1 0 13.5 8A5.5 5.5 0 1 0 2.5 8Z"/><path d="M8 1.5A6.5 6.5 0 0 1 14.5 8H13.5A5.5 5.5 0 0 0 8 2.5Z"/></svg>`,
	close_box: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 2.79L13.21 12.5L12.5 13.21L2.79 3.5ZM13.21 3.5L3.5 13.21L2.79 12.5L12.5 2.79Z"/></svg>`,
	// a triangle pointing to the right
	caret: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 3.5L11.5 8L5.5 12.5Z"/></svg>`,
	// a triangle, a "!" in white on it (class mark)
	warning: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1L15 14.5L1 14.5Z"/><g class="mark" fill="#fff"><path d="M7.5 5.5h1v4.5h-1z"/><path d="M7.35 12.2A0.65 0.65 0 1 1 8.65 12.2A0.65 0.65 0 1 1 7.35 12.2Z"/></g></svg>`,
};

export default x4icons;