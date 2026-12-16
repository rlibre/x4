# x4: to do

Things noted for later, about the library and its command line. Nothing here is decided, unless it says so.

## Documentation of State, on the site

- Add a page about State (`makeState`, `on`, `watch`, `loadPState`) to the documentation of x4js.org, in `C:\dev\rlibre\x4-site\astro`. It is no longer experimental.

## Theme

Left from the colours that did not follow the scale `--color-primary-*` (reported on 2026-10-21, Timex):

- Popup is transparent, without border: it keeps the look it had (its variables did not exist). A plain Popup probably wants `--popup-background: var( --background-primary )` and a border: to decide.

## Dialog: the cursor of its title bar

- Change the cursor of the title bar of a Dialog (asked on 2026-10-21). Today its title bar (`.caption.caption-element`, dialog.ts) has no cursor of its own, even when the dialog can be moved by it (Popup gives it a `CMover` when `movable`); only a popup of class `popup-caption` gets `cursor: move` (popup.module.scss). To decide: `move` or `grab` / `grabbing` while dragged, and only when the dialog is movable.

## Drawer

- A Drawer: a panel that slides in from an edge of the page (left, right, top, bottom) over the content, and goes away by a click outside or Escape (asked on 2026-10-21). x4 has nothing of the kind today. Nothing is designed: a Popup or a Component of its own, a mask behind it or not, pushing the content or over it.

## Box is a `<div>` (2.3.26)

- The gallery (demo) still builds its page with `tag: "div"` (page.ts): useless, it uses x4js 2.3.28.

## MasonryBox

- To revisit: it does not seem up to date any more (2026-10-21). Found while building the gallery (read, not checked): `setItems` does not measure the new items (boxes.ts, around line 600: `resizeAllItems( )` is not called), and only the elements of the class `content`, which is not documented, are measured.

## DataStore

- A paginated DataStore: one that holds a page of the records at a time and asks for the others when they are needed (asked on 2026-10-13; nothing is designed).
- The loading from an url is to be reviewed (`url`, `autoload`, `solver`, `load`, `reload`, `DataProxy`, deprecated in 2.3.19): `load(url)` throws on a store created with `data` or without `url` (no proxy); an HTTP error is not reported (`await load()` on a 404 resolves); two `load()` that cross apply the answer that comes last, not the last asked.
- `_convertField`: a field `array` stops in a `debugger;` (the devtools stop at each `unSerialize`), and its records are not converted (`data.array( ctor )` builds a model that nothing reads). A field `bool` is not converted either: `"false"` stays a string, which is true.

## Fixes that change what existing code gets

Found by a review of the sources on 2026-10-13. Each one is a real defect, but an application may have been written around it: to do in a version that says so.

- `addDOMEvent( name, handler, prepend )`: `prepend` is not read by `addEvent` (`core_dom.ts`), the handler always goes last. Honouring it puts first the handlers of the applications that pass `true`. In x4 itself only `DropdownList` passes it (`combobox.ts`, its `mousedown`), on a node where it is the only handler unless `dom_events` has one.
- A DOM handler is called once for each ancestor that listens to the same event (`dispatchEvent`, `core_dom.ts`): every node that has a handler has its own native listener, and each of them walks again from the target to the top. Enter on a `Button` in a `Dialog` (both listen to `keydown`) clicks the button twice. Seen on 2026-10-21: the backspace of `Keyboard` erased two letters (its key listens to `pointerdown` for its autorepeat, the keyboard too); worked around in `Keyboard`, which skips an event it already handled. To walk once for an event (e.g. a mark on the event, set by the first walk) changes how many times the handlers of every application are called. Seen in Timex (2026-10-21): Enter on a button of a `Dialog` fired two `btnclick`, OK added the entry twice; worked around by a flag `busy` in the `btnclick` (`entry-dialog.ts`, `preview.ts`). Expected there: one walk for an event, e.g. a `WeakSet` of the events already walked, at the top of `dispatchEvent`. Seen again on 2026-12-02: a double click on a header of a `Gridview` sorts twice (the header cell and the grid both listen to `dblclick`); hidden by the delay of 50 ms of its sort (a named timer: the second call replaces the first). A check with a child and its parent both listening to `click`: each handler called twice. Checked again on 2026-12-15: three levels listening to a bubbling event, 9 calls instead of 3. Proposed (2026-12-15), instead of the `WeakSet`: the walk is done only by the native listener of the nearest node that listens (`ev.currentTarget` is the first node of the walk with a handler for `ev.type`), the others return; nothing kept, an event can be dispatched again, the rules of x4 unchanged. To decide: this or the `WeakSet`, and in which version (migration note).
- `ev.stopPropagation( )` in a handler does not stop this walk: only `preventDefault( )` does (`core_dom.ts`). The handlers of the ancestors are still called: a click on the arrow of a `Treeview` folder, whose handler stops the propagation, also selects the line. To test `ev.cancelBubble` in the walk would stop the handlers of the ancestors of every application that calls `stopPropagation( )`. Seen in Timex (2026-10-21): to stop Enter in a `textarea` before the `Dialog`, `preventDefault( )` is needed, which also takes off the new line; worked around by `preventDefault( )` + `stopPropagation( )`, then the new line put back with `setRangeText` (`entry-dialog.ts`, `noteKey`).
- To remove: `setWaitCursor( wait )` (core_tools.ts), asked on 2026-12-02; marked `@deprecated` in 2.3.34 (changelog, aicontext), to remove in a later version. x4 no longer calls it (Gridview, its only caller, dropped its wait cursor: set and taken off in the same task around a synchronous sort, it never showed). It writes `document.body.style.cursor` to "wait", then to "default" instead of emptying it: a cursor set by the application on `body` is lost. Public (aicontext.md, core_tools header): its removal goes in the changelog with a migration note (`document.body.style.cursor = "wait"`, then `""`), aicontext and the header of core_tools updated.
- To remove: `clsprefix` (component.ts, `protected readonly`), asked on 2026-12-02; marked `@deprecated` in 2.3.34 (changelog, aicontext), to remove in a later version. Never set nor read by x4: always `undefined`; a subclass can only read it. Its removal goes in the changelog with a migration note (a subclass that reads it: take the read off), aicontext and types/x4.d.ts updated.
- `prependContent( [a, b, c] )` puts the items in the reverse order (`c b a`): each one is inserted first, one after the other (`component.ts`). An application that gives its array reversed, to get the order it wants, would get the other one. In x4 itself the only call gives one item (`Listbox.appendItem`).

## DockingView

- What a panel shows loses its scroll position when the layout changes: its box is moved. Checked on 2026-10-22: any element moved to another parent goes back to `scrollTop` 0 (a `<div>` too), so DockingView would keep the scroll of its panels before the move and set it back after.
- Closing a tool that is beside others does not make its band narrower.
- A tool cannot be collapsed: kept where it is, reduced to its title, and opened again with a click (asked on 2026-10-12; nothing is designed).

## Stylesheet

- Deprecated in 2.3.21: the CSS variables (`setStyleVariable`, `--x` in the stylesheets) do what rules added at run time did, and nothing in x4 uses it. To remove in a later version.

## Dates

- The fields of date and the Calendar follow the patterns of the language (`date_format`, `date_input_formats`), not the locale (2.3.26, `Application.setLocale`): with a French language and an en-US locale, a field shows 22/10/2026 and a grid 10/22/2026. To make them follow the locale, the input of a date too (decided on 2026-10-22: later).
- `date_diff( date1, date2, options )`: `options` is read nowhere and no doc says what it is for (to think about: days, a precision, "in 5 minutes" / "5 minutes ago"...).

## i18n

- Translations loaded on demand (asked on 2026-10-15; nothing is designed): a language, or a part of it, fetched when it is selected or first needed, instead of being in the bundle.

## ColorInput

- `-` typed in the field (asked on 2026-10-15; nothing is decided): transparent, or "no color" (`null`) in a `nullable` field? With `alpha: false`, refused as a text that cannot be read? `transparent` is already read (`Color.setValue`). To keep `-` shown when the field is left, `_format` would return it while the color is transparent.
- A format selector as in the devtools (shift+click on the swatch: hex, rgb, hsl), instead of the form of the text typed.

## Visual inconsistencies

- No style of scroll bar: to align a header on the columns of a `Treeview`, the width of the bar must be known. x4 has `getScrollbarSize( )` (core_tools, used by Header); `--scrollbar-size` is read by Gridview and Spreadsheet (`right`, `bottom`, gridview.module.scss and spreadsheet.module.scss) and defined nowhere.

## Gantt

- All the lines are in the DOM (no virtualization).
- A dependency cannot be made with the pointer.
- No scroll when a bar is dragged near the edge of the chart.
- The cells of the list are updated when the bar is let go, not while it is dragged.
- Each wheel event of the zoom redraws everything: with many tasks, the redraws could be grouped by frame (`requestAnimationFrame`).
- `dateText` (a date, with its time when it has one) is exported by `x4js/gantt` for its demo and the one of the Planner: a helper for core_tools?
- To decide: `color: null` on a task of a coloured group: today the colour of the group, as a task without colour; or the colours of the theme? (asked on 2026-10-29)

## Planner

- Its model: the planner and the month of Timex (C:\dev\rlibre\timex, src/planner.ts and src/month.ts). Timex could take it in place of its own, and its own date helpers (`addDays`, `startOfWeek`...) the ones of core_tools.
- A range of hours is selected on one day only; Timex selects the same hours on several days.
- An event cannot go from the band to the hours, or back.
- The month shows an event of several days on each of its days, not as one bar across them.
- An event with hours across two days (22:00 → 02:00), asked on 2026-11-03. Given so, it is shown in two parts, one in each day (`PlannerSegment`, first / last). The user cannot make one (read): a range is selected on one day; an event of one day, moved, stays in the hours shown of its day (`_place`, clamp); an end dragged stays in the day where the drag began (`atMinutes( drag.day, ... )`). To let the move go over midnight, and an end go into the next day.

## MenuBar

- No keyboard (Alt or F10, ←/→ between the titles, ↑/↓/Enter/Escape in the menu): the Menu has no keyboard yet, it needs it first.

## Formulas

- A small parser and evaluator of expressions, as in Excel (asked on 2026-10-29; nothing is designed).

## Gallery

- The presentation page (demo/src/home.ts): maybe, later, two or three components shown live (Planner, Gantt, Chart).
- The translations of the gallery (demo/src/texts.ts, demo/src/descriptions.ts): a file per language, loaded on demand when the language is chosen (asked on 2026-10-29). Today all the languages are in the bundle.
- The page "getting started" of x4js.org (https://x4js.org/doc/en/getting-started/, the link of the presentation page): to check that what it says is still true. The sources of the site: C:\dev\rlibre\x4-site.
- The templates of `x4js create` (the folder templates of the repository, and C:\dev\rlibre\x4-templates): to check, that they still build and follow the x4 of today.

## Seen while writing Timex: to decide

Noted on 2026-10-21.

- **`this.refs` exists only on `Box`**: `Component` has none, and `this.refs.x = ...` throws a `TypeError` at run time (now said in aicontext). In an async event handler the error goes unnoticed: in Timex, the button OK of the input dialog seemed to do nothing. To decide: initialize `refs` in `Component`.

## Found while building the gallery

Reported by the agent that built the gallery, in demo (2026-10-21): read, not checked.

- **Form**: its fields are stretched horizontally.
- **Button**: the style of a disabled button with the class `outline` (in a disabled Box).
- **Box**: `.x4box` has `align-self: stretch`.
- **Keyboard**: its `focusin` listeners are never removed; its id is fixed (`v-keyboard`).
- **Calendar**: under 314px wide, Sunday is cut.
- **ColorPicker**: no prop `change`.
- **PropertyGrid**: it ignores the width and the height it is given (x4test puts it in a VBox of a fixed height).
- **`selectionChange`**: a `Treeview` gives items, a `Gridview` may give `null`.
- **Canvas**: no `position: relative`.
- **Tabs**: its padding has no effect.
- **BtnGroup**: `reverse` is not used; its icons are white when `packed`.
- **Breadcrumbs**: the hover is on `#text`; a `margin-bottom` of 2em; `BreadcrumbElement` is not exported.
- **TextEdit**: the icons of its gadgets cannot be seen.
- **Types not exported**: `ComboboxProps`, `VideoProps`, `HeaderProps`.
- **aicontext**: missing `MessageBox.show`, `PromptBox.show`, `PropertyGrid.enableGroup` and `loadProperties`, `Dialog.show`.

## Image

- To revisit: old code, to check that it is still right (asked on 2026-10-26). Seen while using it in Carousel (read, not checked):
  - `lazy` is written as `loading="true"` / `"false"`: the browser knows `"lazy"` and `"eager"` only, so `lazy: true` does nothing.
  - `src` is required, and `setImage( "" )` (or `clear( )`) puts a transparent gif of 1 pixel, not an empty image: no way to tell "no image" from an image.
  - `new Image( { ... } )` infers its props from the literal object (its class is generic on `P`): it cannot be put in an array of `Component` without `new Image<ImageProps>( ... )`.
  - `candrop`: the item of its context menu that clears the image is named `_tr.global.cut` ("Couper"), and the menu is there even with nothing to clear.

## Timeline as the steps of a wizard

- The steps of an `AssistBox` (1 ✓ — 2 ● — 3 ○) are a horizontal `Timeline` (`vertical: false`): `done` fills the mark, the line to the next step is in the accent when it is done and dashed after a step not done, `click` gives the item (back to a step: `assist.select`). Decided on 2026-10-26: no component of its own. The link to the `AssistBox` is code of the application (`pageChange` → `setItems`, `click` → `select`).
- Missing in `Timeline` for that: the step in progress, `current?: boolean` on `TimelineItem` (the mark outlined in the accent; today an item is done or not), and maybe the number of the step in the mark when it has no `icon` (today the mark is empty). To try first in the sandbox: an `AssistBox` with a horizontal `Timeline`, nothing changed, to see what is really missing.

## A list of tags that can be edited

- Asked on 2026-11-03 (for ubom, which has its own TagsField): `Tag` shows a tag only, `AutoComplete` suggests; nothing combines them. Wanted: each tag a `Tag` with a small cross, a click on it removes it; after the tags a field that suggests the tags of the application containing the text typed (case ignored, the tags present left out); Enter or Space adds the text typed as a tag, a suggestion chosen too; Backspace in the empty field removes the last tag; `change` at each tag added or removed, with the list. Its API to propose.
- The way of ubom: the tags in the zone of the field of an `AutoComplete`, by `inputGadgets` (any component, in `#edit` after the input; `order: -1` puts it before): one field, one line under it, no height to compute.

## Showing a PDF

- Asked on 2026-11-03: a component that shows a PDF (x4 makes one, `core_pdf`, but cannot show it). Two ways to discuss: the viewer of the browser in an iframe (simple; seen blocked by Adblock Plus in the gallery, as a blob address) or pdf.js (a dependency).

## Tabs that can be closed

- Asked on 2026-11-06: an option `closable` that gives a tab a small cross, and an event when a tab is closed. Today a tab is only removed by the code (`removeTab( name )`). To decide: the option on `Tabs` (all its tabs) or on each `TabItem`; the event before the tab goes (`preventDefault( )` keeps it, to ask to save first) or after; which tab is shown then.

## Persistence of the columns of a grid

- Asked on 2026-12-02. Gridview and Spreadsheet copy the columns given (`props.columns`) and give them back by `getColumns( )`, as copies (widths dragged or computed for the flex ones, flex; titles for Gridview). Nothing more: no event when the user sizes a column, no way to give saved widths back to a grid already built, the sort of the moment not readable in TypeScript (`sens` is not in `GridColumn`). To decide: what is kept (widths, flex, order, sort, hidden columns?), an event to know when to save, the API to restore; the same for both (shared code, block 6).

## Multiple selection in Spreadsheet

- Asked on 2026-12-02. The selection of a Spreadsheet is already a set of cells (`#selection: Set<number>`, by `mkid( row, col )`), but a click, the keys and the edition take one cell: three `//TODO: multiselection` in its pointer handlers (spreadsheet.ts:519, :535, :561). To decide: a prop `multisel` as Gridview's; what is selected (cells, a rectangle by Shift + click, whole rows or columns by their header?); Ctrl + click, Shift + arrows, Ctrl + A; what `getSelection( )` and `selectionChange` give then; copy and delete on several cells.

## The tests of x4 in a folder of their own, kept

- Asked on 2026-12-02. The 75 tests of x4 (Playwright, `projets/x4test/test/*.mjs`) and their page live in `projets/`, which git ignores (`.gitignore:8`): they have no history and are not with x4. To decide: a folder of the repository for them (with their page and what it builds), kept in git, and how they are run (before a release?). `tst/` at the root is ignored too (`.gitignore:6`; it holds `monaco/` and `states/`). With it: their move to TypeScript (see local_tests/todo.md).
- Seen on 2026-12-15, the cleanup before: 128 scripts in `test/` (`popuplook.mjs` not in package.json); `test/shots/` (8.7 MB, 202 screenshots made by the tests) and `test/linkedin/` (1.3 MB, images of posts, not tests) are not to be kept; `src/components/` holds components in progress (gantt, planner, workflow, menubar, markdown, monaco), not tests; `src/main.ts` is one page of 1705 lines for every test.
- Done on 2026-12-16 (step A): `projets/x4test` is now `local_tests/`, its `../../` made `../`, `test/linkedin/` moved to `projets/linkedin/`, `local_tests/` in .gitignore (and `tst/` taken out). Done on 2026-12-16 (step B): the skeleton of `tests/` (page `src/main.ts`, `lib/page.ts` with `usePage( { setup, viewport } )`, `lib/window.d.ts`) and the first tests, `specs/state`, `router`, `listener` (10 tests, 1.4 s); Playwright pinned to 1.64.0, the version whose Chromium is installed. Done on 2026-12-16 (step C): every test of `local_tests/test/` ported to `tests/specs/` (the last 104 scripts by six agents, a group of components each), 75 files, 485 tests, 484 pass and 1 todo (Rating `props.change`), 27 s for `npm test`. Not ported, kept in local_tests: the 5 screenshot scripts (colresize, gantt, menushortcut, planner, popuplook), markdown and workflow (components in progress), gallery (the demo). The 119 old scripts that were ported were deleted from `local_tests/test/` on 2026-12-16 (asked), with their commands of its package.json: 8 scripts left there. The page: `#stage` is 100vh high (a component in flex gets the height of the window, a centered popup is in the window); `window.x4gantt`, `x4planner`, `x4mapview`; `src/fixtures.ts` holds the models, the persons, `makePersonGrid( props )` and `makePersonColumns( )`. `usePage( { setup, viewport, hasTouch, timezoneId } )`. Tests that measure time use the clock of Playwright (`page.clock`: button-autorepeat, gantt), not fixed waits: a fixed wait of 50 ms of margin failed under the load of the whole suite. Dropped checks: values the types forbid (`Input.setValue( 12 )`, a Chart serie `{ } as any`), the screenshots, what only the old page did (its labels and buttons). Still missing: the `mountPoint: "#app"` case of mount.mjs (it needs a page whose application is made with a mountPoint). `@types/node` ^26 in tests/ (agreed on 2026-12-16), and `"types": [ "node" ]` in its tsconfig: only these types are read, not the @types of the folders above the project.
- Decided on 2026-12-16: `projets/x4test` becomes `local_tests/` at the root, ignored by git, run as it is (the hand-test page, the components in progress workflow and markdown, the screenshot scripts stay there). A new clean `tests/` in git, each test written again with the old one as its model, a block at a time; the old ones keep running until replaced. In `tests/`: `node:test` + `node:assert` (no new dependency besides Playwright), tests in TypeScript (`*.test.ts`, run by Node 26 as they are; not type-checked by Node), one shared module (browser, page, page errors), a minimal page that exposes x4 (`window.x4`) and a place to mount: each test builds its own components; screenshots in `tests/shots/`, ignored. First the tests of the fixes of 2026-12-15. `test/linkedin/` goes to `projets/linkedin/`. A changelog entry when `tests/` comes in.
- Tests to add with the fixes of 2026-12-15 (scripts of the checks in C:\temp\x4audit\): `state.mjs` (reference kept after reverse / shift / replace, object at two places, frozen, NaN, delete of an inherited or non-configurable member), `router.mjs` (a RegExp route with `g`), a DOM test (three levels listening to a bubbling event: one call each), `setMemberValue` (`__proto__`, malformed paths; to expose in `window.x4test`).

## Bringing x4 to its coding rules (aicoding.md)

Audit of 2026-12-02 (src/ and cli/, 165 files; counts by searches, about ±10 %, details in C:\temp\x4-audit\). The plan, a block at a time, each one checked (tsc, x4test build, the tests of the components touched). No public or protected name changes: only what applications cannot see.

The format, the braces, the private names, the comments (block 4) and the indentation in tabs are done (2026-12-02), all but core_pdf.ts (block 8); the scripts and their checks are in C:\temp\x4-format\, the review diffs in C:\temp\x4-format\review\. The bugs seen while commenting are in the section below. What is left:

- The `m_` members that are not private, part of the API: `m_model`, `m_fields`, `m_records`, `m_proxy`, `m_rec_index` of DataStore; `m_index`, `m_store`, `m_model`, `m_sort`, `m_filter`, `m_props` of DataView; `m_props` of DataProxy (core_data); `m_style` of ComputedStyle (core_styles). To rename in a version that says so, with their migration.

4. Done on 2026-12-02, except core_pdf.ts (with block 8). Comments, file by file, the largest first (planner done on 2026-12-02, its tone approved; then gridview, spreadsheet, colorpicker, mapview, video, core_tools, cli): a `/** */` on the ~800 functions without one (149 empty blocks), the `//` comments of the 396 members, the pseudo-code in the bodies; the code left commented out removed (gridview.ts:631, core_pdf.ts:1565, core_data.ts:412, checkbox.ts:110, spreadsheet.ts:876 and :931, textedit.ts:46); the 17 lines of comments not in English; the 3 comments that name their caller (core_shortcuts.ts:28, core_events.ts:58, header.ts:22).
5. Readability: the 17 long conditions named (dockingview, input, core_pdf, carousel), the bit tricks commented (core_colors, core_pdf; spreadsheet done on 2026-12-02: `mkid` read back by `rowOf` / `colOf` only), the 24 nested ternaries as `if` (core_pdf, chart, planner, core_shortcuts); the `//<yes: dirty hack` of core_dom.ts explained.
6. Duplicates: `hasTime` (gantt, planner) in core_tools; the clamps of dockingview by `clamp`; `new Intl.RelativeTimeFormat` of timeline.ts by a format of core_tools. Gridview and Spreadsheet share ~284 lines (wheel, fixed columns, headers...): a shared part to design first, apart. With it, `GridColumn.width` optional for a flex column (asked on 2026-12-02): `#updateFlexs` writes over the value given, the caller writes a width that is not read.
7. Colours of the components: the 47 raw colours (colorpicker, chart, keyboard, carousel, colorinput) and the 4 `color-mix` through variables; the 49 variables missing from `@cssvar` (messages, carousel, chart, gridview, spreadsheet); the 112 rules that read a global variable directly (dialog, listbox, menu, btngroup, treeview) through a variable of the component. New variables only: the existing ones keep their names.
8. core_pdf.ts, written in another style (no semicolons, several statements a line, multiple declarations): the whole file, after the blocks above.

## Bugs found while commenting (block 4): to check, then fix

Seen by reading the code, not reproduced yet. Each one: reproduce in x4test, then propose the fix. [checked] = seen in the code by the main session.

DataStore, DataView, DataModel (core_data.ts):

- `DataModel._convertField`: `bool` is not converted (TODO in the code); `array` is not either (a warning in the console for each value).
- `DataView.forEach`: the second argument of the callback is the position in the store, not the row of the view (intended?).
- `DataModel.addField` on an instance of a subclass: the metas are kept on the class, the fields added go to every instance of that class.
- `_getMetas`: with a subclass without decorators between (`C extends DataModel`, `D extends C` decorated), `pctor[metaFields]` is `undefined` and `pmetas.fields` throws a TypeError. Its `create` parameter is never read.
- `_getMetas`: a "direct DataModel" is found by `ctor.name=="DataModel"`: it depends on `keepNames` (set by cli/build-options.mjs); another bundler that minifies breaks it.
- `DataStore.append` does not check that the id is new: a duplicate spoils the binary search of `indexOfId`.

Chart (chart.ts):

- Click, stacked: a missing value sends `value: undefined` while the tooltip shows 0 (`value( s, p.i ) ?? 0`).
- `chartFormatUnit`: the unit is chosen before the rounding: 999.995 gives "1,000", not "1k".
- `#render`: the legend of a pie lists every value of the first serie, those ≤ 0 or missing too, which have no slice.
- `#drawXY`, stacked: a value of 0 draws a bar of no height that still gets a colour and a tooltip.

DockingView (dockingview.ts):

- `#makeSizer`: a click on a sizer without a move still calls `#changed`: a `layoutChange`.
- `#dropTool`: a band of the layout whose tools are all hidden has no box: the preview shows a band of the size of the tool, but `dockBand` ignores `size` (root not null): the band comes back at its old size, not the one previewed.
- `#makeShareSizer`: when the two neighbours sum less than 2×MIN_SIZE, the second gets less than MIN_SIZE, even 0 or negative below MIN_SIZE.
- `#mayDock` computes `#kinds( )` at each call, in the loops of `#dropTool` and `#edgeOf` at each pointer move (cost, not a bug).
- docklayout `dockMove`: a cut across a band that makes a new split around a stack not as wide as the band sets `dest.size = band.size`: the band grows by `width` but the gain is shared among the children of its root by their shares; the tool does not get exactly `width`.
- docklayout `dockMove`, parent already cut the same way with `wider`: `fresh.size = width` beside sizes that may be unknown shares (0): `sharesOf` gives the unknown ones the mean of the known ones (no effect when the view measured the sizes before).
- docklayout `normalize`: a split merged into its parent of the same direction brings its children with sizes that are shares of the inner split: comparable with their siblings only when they are measured pixels.
- docklayout `sanitize`: `sizeOf` also reads `x` and `y` of the floats and turns any value ≤ 0 into 0: a float saved at a negative position comes back at 0 (intended?).

Calendar, PropertyGrid, Knob:

- Calendar: the "today" button and `#goto` change the selected date without `change` (only a click on a day fires it): intended?
- Calendar `#choose( 'year' )`: without minDate / maxDate, the years go from 1900 to 2037 only.
- Calendar `#update`: `first` is set and never read; the import `Point` is no longer used.
- Calendar: the css variables `--calendard-day-background-hover` and `--calendard-day-color-hover` are misspelt ("calendard"), in the scss and in `@cssvar` alike.
- PropertyGrid `setPropValue`: `this.#groups` is undefined when `setItems` never got groups (`flatMap` throws); a null item in a group makes `x.name` throw (`setItems` skips null items); a property of type 'button' calls `setValue` on a Button, which has none.
- PropertyGrid `makePropertyRow`: `item.value = value` replaces a function value by its result: a new `setItems` with the same groups no longer calls the function.
- PropertyGrid `makeGroupHeader`: folding hides the "row" lines after the header: when the next group has no header (title null), its lines are folded too.
- PropertyGrid: `PropertyGroup.title` is typed `string` while null means "no header line".
- PropertyGrid: the import `./progrid.module.scss` is misspelt (it is the real name of the file).
- Knob `#on_key`: Home calls `#set( this.#min( ) )` without `#fix` (End goes through `#fix`).

Boxes, Input:

- StackBox: its generics `P` and `E` are not used (it extends `Box<StackBoxProps,StackeBoxEvents>`).
- StackBox constructor without `props.items`: `_items` is undefined, `_items.length` / `findIndex` throw.
- StackBox `addItem` does not keep the `title`; `removeItem` does not adjust `_cur` (removing a page before the current one, or the current one, leaves it on the wrong page).
- StackBox `getPage` returns the building function for a page never selected (aicontext says so: `Component | ContentBuilder`).
- MasonryBox `resizeAllItems`: `queryAll( ".item" )` also takes the `.item` nested in the contents.
- `InputEvents` extends `ComponentEvent` (an event) instead of `ComponentEvents` (the table of events).
- Input `#on_focus` / `#on_change`: `ev.preventDefault( )` has no effect (focus, blur, input cannot be cancelled).
- Input `setRawValue` (radio): a value that matches no radio leaves the old one checked.

Translations, colours, JSX (core_i18n.ts, core_colors.ts, core_react.ts):

- `_patch`: an object missing from the target is copied one level deep (`{ ...src }`): its sub-objects stay the caller's, a later addTranslation on the same key changes the object of the application. A value neither text nor array (number, boolean, null) becomes `{}`.
- `_findBaseTrans`: a base language never created makes `languages[base]` undefined and the access throws a TypeError.
- `_tr` proxy (`_mk_proxy`): a read of `then` is taken for a missing text and logs `I18N error: unable to find _tr.then`; any promise mechanism reads `then` on what it gets: `await selectLanguage( "en" )`, or `return selectLanguage( ... )` from an async function (selectLanguage returns `_tr`). Seen by the port of the tests on 2026-12-16 (locale.test.ts works around it); to check, then fix (e.g. `then` left out as the symbols are).
- `createLanguage`: before any addTranslation, `translations` is a plain object, not a proxy: selected, `_tr.global` is undefined and `getCurrentLocale` throws on `_tr.global.locale`.
- `browserColor`: a colour the canvas normalises to "#010203" (`rgb(1 2 3)` in the space syntax) is taken as refused: null, invalid red.
- `Color.toHexString`: the alpha is truncated (`|0`), not rounded: 0.5 gives "7f" (the round trip of hex alphas is exact).
- `x4_react.create_element`: its only visible overload types `tag` as `string`: `x4_react.create_element( VBox, {...} )` does not compile in TypeScript (JSX is not affected).

Small components (monaco, tickline, progress, filedrop, timeline):

- MonacoEditor `_start`: `#initCount` is incremented after the `await`: two editors made before the first load ends load monaco.js, set MonacoEnvironment and add monaco.css twice.
- MonacoEditor constructor: `#initCbs` is never emptied: each new editor runs all the pending addTypelib again.
- MonacoEditor `setTheme`, `getText`, `setText` throw when called before Monaco is loaded or the editor made.
- TickLine `update`: the svg gets `attrs: { viewport: ... }`: not an svg attribute (viewBox is), and its values do not match the coordinates drawn: no effect.
- TickLine `update`: the 0 axis is drawn whenever min != 0: with min > 0 it lands below the area.
- TickLine `setValues` without options resets min and max to 0 and 100, whatever the props held.
- Progress `setValue`: the width is not clamped to min..max; max == min divides by zero.
- FileDrop (drop callback): a drop ignores `accept` and `multiple`: every dropped file is fired.
- Timeline `relativeTime`: the dates are written once in setItems and do not follow the time (the `new Intl.RelativeTimeFormat` is block 6).
- breadcrumb.ts imports parseRoute, Router, Component and Icon without using them; breadcrumb.ts and viewport.ts import from '../components' (the barrel).

Icon, BtnGroup, Shortcuts, Form, Tooltips, Image:

- Icon `setIcon`: a `var:` naming an undefined variable gives `""`: an `<img src="">` is added and the class `empty` removed (already noted in Icons above).
- Icon `setIcon`: a `.svg` load in flight is not cancelled: when setIcon is called again before it ends, the late answer clears the new icon and puts the old svg.
- Shortcuts `sequenceOf`: only non-latin keys go through the `Key[A-Z]` codes: Shift+digit gives `"!"`..., so "Shift+Mod+1" probably never matches (not tested).
- Form `setValidator`: the focusout listener calls `validate( )` and drops its result: the intent of the old comment (disable OK while the values are invalid) is not done.
- Tooltips `showTT`: its parameter `pt` is never read (the place comes from `mouse_pos`); `rc` is in window coordinates (getBoundingClientRect) and `mouse_pos` in page coordinates (pageX/Y): wrong when the document is scrolled (not tested).
- Image: the drop takes any `image/*` and ignores `props.accept` (only the file dialog gets it); the context menu item is labelled `_tr.global.cut` but fires `clear`.

Application, Router, Carousel:

- Application `#setupKeyboard`: Enter calls `focusNext`, which moves the focus only with a tab handler or at the first / last element of the box: elsewhere Enter in a field does not go to the next one.
- Application `setupSocketMessaging`: no reconnection; each call adds a `global` listener never removed; messages fired before the socket opens are dropped silently.
- Router constructor: the `popstate` listener is never removed (no dispose): several routers all react. Proposed (2026-12-15): a private `AbortController` given as `signal` to `addEventListener`, and a public method that aborts it (to decide: `dispose( )` or `cleanUp( )` as in CoreElement); a component that owns a router gives it to `addCleanup`.
- Router `#find`: a route given as a RegExp with the flag `g` or `y` keeps its `lastIndex` between two `exec`: `/^\/item\/(\d+)/g` matches `/item/1`, not `/item/2`, then `/item/3` again. `parseRoute` keeps the RegExp of the caller, whose `lastIndex` is changed. Checked on 2026-12-15. Proposed: `parseRoute` keeps a copy of the RegExp, `#find` sets `lastIndex = 0` before `exec` (g and y keep their meaning). Also: breadcrumb.ts imports `parseRoute` and `Router` and uses neither.
- Carousel `#on_key`: the keydown is on the whole carousel: arrows, Home, End typed in an input inside a slide also change slide (and are prevented: the caret does not move).
- Carousel `#go` / `select`: they start the autoplay interval even before the carousel is in the page.

Popup, Treeview, Gauge:

- Popup `displayAt`: the clamp to the window compares `getBoundingRect( )` (viewport) with `innerWidth/innerHeight`, then writes `left` / `top` relative to the body: on a scrolled page the offset added by `displayNear` is lost.
- Popup `CMover`: `delta` is `e.pageX - rc.left` with `rc` in viewport coordinates: on a scrolled page the dragged popup jumps by the scroll; the global zoom is not taken into account (unlike `displayAt`); `const rc` in `mouseMove` is unused.
- Popup `displayCenter`: each call adds an Application "resize" listener while the popup stays (two `show( )`: two); it centres on `document.body.offsetWidth/Height`, not the window.
- Popup: `popup_list` is filled and emptied but never read.
- Treeview `navigate`: `if( newSel )` makes an item of id 0 (or "") unreachable from the keyboard; `clearSelection`: no `selectionChange` when the selected id is 0 or "".
- Treeview `navigate`: a selected item inside a folder folded by the mouse is not in `#flattenOpenItems( )`: `cur` is -1, Up, Down and Left do nothing.
- Treeview `selectItem` does not open the folders around the item: the selected line can stay hidden.
- Treeview `#selectItem` fires `selectionChange` when the same item is selected again (each click on it).
- Treeview `CTreeViewItem` writes `item.open = false` into the caller's data when `open` is undefined.
- treeview.module.scss: `--treeitem-backgound-active` and `--treeitem-color-active` are declared but the rule reads `--accent-background-active` / `--accent-color-active` directly; "backgound" misspelt (block 7).
- Gauge `#update`: max == min divides by zero (NaN / Infinity rotation); the clamp of `#pos` is written twice.

State, Button, Tabs, Slider, drag and drop:

- State: a proxy keeps the path it was made for. `const item = s.items[0]; s.items.reverse( ); item.name = "C"` fires `items[0].name` (it is at 1); after `shift( )` the removed object still fires `items[0].name`; `const u = s.user; s.user = {...}; u.name = "x"` fires `user.name` for an object no longer in the state. One proxy per object and path: `s.a === s.a` is false once the same object was read at `b` (`{ a: o, b: o }`). Checked on 2026-12-15. Proposed (to decide): one proxy per raw object, not per path; each object keeps a link (raw parent, key), replaced only when it is no longer valid; the path is computed when firing, by walking the links up to the root, the index of an array element by `indexOf`; a broken link: no event. Reads unchanged, a write costs the depth plus an `indexOf` per array; identity kept, cycles and an object at two places handled by the "valid link kept" rule (the first place notifies).
- State set trap: the result of `Reflect.set` is not read: on a non-writable member no change but an event; on a frozen object a TypeError of the proxy (the trap returns true). The get trap of a frozen object with an object member throws (it must return the raw value). `===`: `s.v = NaN` fires each time. deleteProperty: `prop in target` walks the prototype: `delete s.o.toString` fires `o.toString`; a non-configurable member throws. Checked on 2026-12-15. Proposed: fire only when `Reflect.set` returns true; `Object.is` instead of `===`; delete with `Object.hasOwn` and `Reflect.deleteProperty`, returning its result; frozen objects not wrapped (`_is_proxyable`), given raw as in plain JS.
- State `watch`: when an ancestor of the watched path is deleted or replaced by an object without the member, `getMemberValue` reads through the proxy and its get trap logs a spurious `console.error( "state error, unable to find ..." )`.
- Button with `autorepeat` has no DOM `click` listener: `button.click( )` and the Enter key fire nothing; its `menu` prop is never opened.
- Tabs constructor without `default`: the StackBox shows the first page but no tab is selected, `getCurTab( )` stays undefined.
- Tabs `removeTab` of the selected tab selects no other tab; `#current` keeps the removed name.
- Tabs / `CTabList.setItems`: `props.items?.map` suggests items may be missing, but `setItems( undefined )` throws; `TablistProps.vertical` is never read.
- Slider `#on_mousemove`: `offsetX/Y` are measured on the whole box, padding included, while the thumb sits on the inner track: the value under the pointer is off near the ends.
- Slider `#on_key`: no `preventDefault`: ArrowUp / ArrowDown also scroll the page. `#on_mousedown`: a click without a move does not set the value.
- Slider `#update`, vertical: the bar height is the inverted percentage (no visible effect: `.bar` has no background).
- DragManager `registerDropTarget` (dragover): no stopPropagation: with nested targets the parent's handler runs after the child's, the target swaps between them with repeated enter / leave.
- DragManager `registerDraggableElement` (drag): Firefox gives clientX/Y = 0 on `drag` events: the ghost would jump to the top left (from memory, not checked).

Events, Header, Sizer, Select, TextArea, Section:

- EventSource `fire`: an event object fired twice keeps `propagationStopped` and `defaultPrevented` from the first time.
- Header constructor writes `name` into the caller's item objects.
- Sizer `#onMouseMove`: `let horz` is never read; `nr.top = pt.y,` ends with a comma operator; `left` / `top` are written in viewport coordinates (right only for an element fixed or at the origin).
- Sizer: `pointerup` fires "stop" even without a pointerdown on it (`#ref` null); any mouse button starts a resize.
- Select `#on_focus`: `preventDefault` on focus / blur has no effect.
- TextArea constructor always makes a Label, empty without `props.label`; SimpleTextArea `if( props.value )` skips `""` (no effect).
- Section constructor: `super( { ...props, content: undefined } )` changes the props given to super (aiguide §3: pass them whole); works.
- select.ts header: a stray `|_|.2` in the drawing; textarea.ts and select.ts copyright 2025.

ColorInput, Dialog, Stylesheet, canvas:

- ColorInput `#show` with `alpha: false` calls `setAlpha( 1 )` on the instance it gets: `setColor( aColor )` passes the caller's `Color`, which is changed. `getColor` returns the internal instance (changing it does not update the display).
- Dialog: `setAria( "aria-describedby", <title text> )`: aria-describedby takes element ids, not text (aria-label or aria-labelledby meant).
- Dialog `DialogEvents.close` is declared but never fired (Popup fires "closed").
- Stylesheet `setRule` (object form): rules named `name--1..N`; a later call with fewer selectors leaves the old `name--K` (K > N).
- ComputedStyle `parse` uses `parseInt`: "12.5px" gives 12.
- canvas_ex `smoothLine`: `move` honoured only with exactly 2 points; `smoothLineEx` with fewer than 2 points reads `points[-2]` (NaN points).
- canvas_ex `setFontSize`: `/\d+px/` on "12.5px" gives "12.13px"; units other than px unchanged.
- canvas_ex `line` calls `beginPath( )`: the path being built is lost (save / restore does not keep it).
- canvas_ex `createPainter`: `cp.roundRect` hides the native `CanvasRenderingContext2D.roundRect` (other signature, does not close the path).

Bargraph, Menu, Combobox:

- Menu: Escape does not close it (no Escape handling in menu.ts nor popup.ts); aicontext does not promise it, the old calendar test assumed it (the month menu of Calendar). Seen on 2026-12-16 by the port of the tests: intended or not, to decide.
- Bargraph `#readColors`: `parseFloat( --bargraph-off-mix ) || 15` turns a value of `0%` into 15%.
- Bargraph `#count`: when max < min nothing is ever lit (`at( )` returns 0), while `#step` uses `Math.abs( max - min )`.
- Menu `CMenuItem`: `itm.click( new Event( "click" ) )` gives the handler a synthetic event (no target, coordinates nor modifier keys).
- Menu constructor: a string title becomes a `CMenuItem` with click handlers: clicking a title closes all the menus, hovering it closes the sub-menus after the delay.
- Menu constructor: only the separators at the ends are trimmed; consecutive separators in the middle stay.
- Combobox: a click on the button calls `#on_click` twice (the button's handler, then the combobox's `click` by bubbling); `showDropDown` has no `isOpen` guard (AutoComplete has one): the list is placed twice.
- Combobox `selectItem( index )`: the parameter is an id; `list.select( index )` notifies: the Listbox fires a `selectionChange` nobody listens to, and the combobox fires none (`#choose` calls `select( sel, false )`).
- Combobox `#choose`: an unknown id with `notify` still fires `selectionChange` with `[sel]`, `empty: false` (no path does it today).

Listbox (listbox.ts):

- `#selectItem`, single mode: when the clicked item is part of a multiple selection, nothing changes: a click without Ctrl on an item of [1,2] leaves [1,2] instead of [1].
- `navigate` on an empty list: Home or ArrowDown selects the Label of the empty message (id undefined): it gets `selected` and `selectionChange` goes with `[undefined]`.
- `navigate`: any `kbNav` other than first, last, next (pgdn, pgup, left, right) acts as prev.
- `getFirstSel`: `first ? ... : null` gives null for a selected item of id 0 or "" (`navigate` takes care of the id 0).
- `updateItem`: the index is found with `id` (`==`), the line with `item.id` (`===`); `#multisel` is not updated: when `item.id` differs from `id`, the old line is not replaced and the selection keeps the old id.
- `#findItemIndex` compares with `==` while `#itemWithID`, `getItem` and `select` use `===`.
- `filter`: `RegExp.test` keeps a state with the g or y flags (`lastIndex`): the next items may be filtered wrong; on an empty list, a filter also hides the empty message.
- `setItems` / `appendItem`: `#items` is the array given to `setItems`, not a copy: `appendItem` changes the caller's array.
- `renderItem` calls `this.defaultRenderer` unbound: a subclass that overrides it and uses `this` would throw.
- `select( [], false )` calls `#clearSelection`, which does not reset `#lastsel` (`clearSelection` does).

Keyboard (keyboard.ts):

- Constructor: the `focusin` / `focusout` listeners on `document` are never removed: a keyboard taken off the page stays alive and still takes the focus.
- Constructor: the id `'v-keyboard'` is forced: two keyboards would have the same id.
- `#scrollIntoView`: reads only the inline `overflow-y`, not the computed style (a container that scrolls by a css class is missed); an element not under `body` makes `parent` null and the loop throws.
- `#getCaret`: its `else` reads `this.input.value` without testing `this.input` (the `if` tests it); `#fireKey` reads `this.input` without a test too.
- `#updateVis`: `type=='check'` never matches (the type is `"checkbox"`); no effect, `#handleFocus` already leaves checkboxes and radios out.
- The autorepeat of backspace: the first automatic click of `Button` (500 ms) has no `repeat` and the keyboard ignores it: the first repeat comes at about 700 ms.
- A key `{1}` would type the character of code 1 (no layout uses it).

SVG (core_svg.ts):

- `SvgItem.addDOMEvent`: its `prepend` goes to `addEvent`, which never reads it (see Component).
- `SvgGradient`: `#stops` is set and never read nor filled (dead).
- `SvgGradient.addStop`: `color` and `offset` go into `insertAdjacentHTML` without escaping.
- `SvgIcon` (constructor): a base64 data url (`data:image/svg+xml;base64,...`) is not recognised: it is parsed as raw svg, the parse error only logged.
- `SvgGroup.rect`: a negative width is not corrected, unlike the height (only a `console.assert`).
- `SvgItem` is not exported while it is in public signatures (`SvgGroup.append`, `appendItems`, `SvgComponent.addItems`).
- `SvgItem` (constructor): the svg namespace is written out instead of the module constant `SVG_NS`.

core_dom, CoreElement, messages:

- core_dom `observeMutation`: a node added to the document and a child added to it in the same records are both in `added`: `notify( parent )` goes down to the child, then `notify( child )` runs too: the child gets `created` twice. The same for `removed` and `cleanUp` when a parent and its child are removed in the same records.
- core_dom `observeSize`: `offsetParent` is null for an element in `position: fixed` too: such an element never gets `resized`.
- core_dom `addEvent`: `sizeObserver.observe( node )` has no `unobserve`: the nodes removed stay observed.
- CoreElement `#_startTimer`: the `WeakRef` probably does not keep the element collectable: the `tick` of a timeout captures `callback` (and, through the shared V8 context, the interval's probably too).
- CoreElement `cleanUp` empties its list: a component removed then put back in the document has lost its timers and cleanup functions (a Popup opened again, for instance).
- `MessageBoxProps` (`message`, `click`) is exported and never used (MessageBox takes DialogProps).
- ProgressionBox constructor: two elements have the id `title` (the caption Label of the Dialog and the SimpleText of the body).
- ProgressionBox `done`: the errors / warnings branch does not stop the `close` interval: when `done( )` already started the countdown, an error then a second `done( )` still close the box after 5 s.
- ProgressionBox `setText` empties the lines and sections but keeps the error / warning counts and the class `error` (intended?).
- MessageBox `#create`: without a title, a question gets the title `_tr.global.error`.

core_tools.ts:

- `parseIntlDate`: hours, minutes and seconds are not validated (10:75 gives 11:15, no error unless the day changes).
- `formatIntlDate`: a `}` with no `{` before it sets `esc` to -1 (truthy): the rest of the format is written as it is.
- `formatIntlDate`: with `utc = true`, `w` / `W` call `date_calc_weeknum( date )`, which reads the date in local time.
- `date_diff`: its `options` parameter is never read; `Math.round( sec )` can show "60 seconds" between 59.5 and 60 s.
- `date_sql_utc`: `new Date( "YYYY-MM-DD HH:MM:SS GMT" )` is not a standard format: works in V8, may give Invalid Date in Safari and old Firefox.
- `Rect`: `new Rect( )` leaves left, top, width, height undefined (not 0): `right` and `bottom` are NaN.
- `getFocusableElements`: `offsetParent == null` also leaves out the elements in `position: fixed`, which are visible.
- `FOCUSABLE`: `[href]`, `input`, `select`, `textarea` do not exclude `tabindex="-1"` (only `button` and `[tabindex]` do).
- `setMemberValue`: when the intermediate value is a primitive (`setMemberValue( { a: 5 }, "a.b", 1 )`), the assignment throws a TypeError (strict mode) instead of returning false.
- `_parse_path`: a bracket that is not a number (`a[b]`) is dropped without a word: `[ "a" ]`. With `setMemberValue( o, "items[x]", 5 )` the array itself is replaced (`o.items = 5`); `"a[0]b"` loses `b`. Checked on 2026-12-15.
- `setMemberValue`: no segment is refused: `setMemberValue( {}, "__proto__.polluted", 1 )` writes `Object.prototype.polluted` (`constructor.prototype.x` too). x4 does not call it; risk for an application that builds the path from outside data. Checked on 2026-12-15. Proposed, with the two items above: one strict parser (each segment a name followed by `[digits]` groups), `__proto__`, `constructor`, `prototype` refused; a refused or broken path (a primitive on the way included): get gives undefined, set false and writes nothing. Reads still follow the prototype (getters, `length`).
- `getGlobalZoom`, `getScrollbarSize`: read once and kept; a later change of the zoom is not seen.
- `setWaitCursor( false )` sets `cursor: default` on the body instead of giving back the cursor before.
- `pascalCase` gives kebab case (`the-thing`): its name is wrong; renaming it is an API change.

cli/:

- templates-source.mjs, `fetchTemplateFiles`: the `truncated` flag of the GitHub trees API is not checked: on a large repository, files would be missing without a word.
- templates-source.mjs, `checkedFetch`: when the rate limit of the GitHub API without authentication is reached (60/h), only a generic "403 ..." is shown: the user does not know why.
- diagnostic-plugin.mjs, `onEnd`: when there are errors, the warnings are not printed (`printBuildError` prints both): to decide.
- rawfile-plugin.mjs, `onResolve`: a `require( "./x.svg" )` or a css `url( )` escapes the plugin and goes through the `".svg": "dataurl"` loader of build-options.mjs, without the base64 that keeps the "%23".
- rawfile-plugin.mjs, `onResolve`: when `build.resolve` fails, only its `errors` are returned, its `warnings` are lost (minor).
- build-options.mjs, `createBuildOptions`: the `esbuild` key of x4.config.json is merged shallowly: giving `plugins` drops the plugins of x4 (sass, less, copy, svg, diagnostics); giving `loader` or `define` drops the whole value of x4, DEBUG_MODE and VERSION_ID included.
- create.mjs, `create` / `x4Minor`: when package.json cannot be read, the version is "unknown" and `x4Minor` throws in `patchPackage`, only after every template file was downloaded.
- create.mjs, `create`: when the target folder existed and was empty, a failure leaves the files already written in it (only a folder made by the command is removed).
- copy-plugin.mjs, `walk`: an ENOENT anywhere in the tree (a file deleted during the walk) stops the whole walk without an error: partial lists.
- copy-plugin.mjs, `walk`: `fs.stat` follows symbolic links: a loop of links in a copy source recurses forever.
- copy-plugin.mjs, `copyFiles`: `previousDestinations` starts empty in each process: copies left by an earlier dev run are not removed (dev does not empty outdir); folders left empty are never removed.
- build.mjs, `build`: `expandEnv( values.config )` reads process.env only: a `$NAME` in `--config` cannot come from the `--env` file.
- log.mjs, `paint`: `useColor( stream )` checks the stream given, but `styleText` also checks `process.stdout` by default: the red of stderr shows only when stdout is a terminal too; the yellow of `warning()` (stderr) is decided by stdout.
- log.mjs, `info` / `success`: with colours, `left.trimEnd( )` cannot remove the padding (the spaces are inside the colour codes): trailing spaces when the value is empty (cosmetic).
- dev.mjs, `dev`: the `--config` value is expanded by `expandEnv`, then again by `resolveConfigFile`, then by `loadConfig`: a value that holds `$NAME` is expanded twice, or throws.
- dev.mjs, `reload`: the https test `values.https || ( !values.http && loaded.config.dev.https )` repeats what `protocolConfig` returns (its return is ignored the line above): duplication.
- dev.mjs, `reload`: when the restart fails after the old server was disposed, no server runs until the config file changes again (a change of a source does not bring it back).
- dev.mjs, `dev`: the `--env` file is not watched: a change is taken only at the next change of the config file (maybe intended).
- dev-client.js, change listener: a stylesheet linked twice: only the first link is refreshed (its path leaves `pending` after the first).
- config.mjs, `expandEnv`: no way to write a literal `$` followed by a letter: a define value `window.$foo` throws "Environment variable 'foo' is not defined".

## Small components: a review of 2.3.37 (2026-12-15), to check, then fix

From a static review given on 2026-12-15 (commit `eacacb21`), not checked yet: check each one against the current code before any fix.

- Rating constructor: `props.change` may not be registered (`mapPropEvents( props, "change" )` missing) while `change` is fired; check that adding it makes no double listener. Confirmed on 2026-12-16 by the port of the tests: a callback given in props is never called (a click, real or dispatched); `tests/specs/rating.test.ts` has it as a todo test.
- Rating values: the value can differ from the stars shown (`setSteps( 5 ); setValue( 42 )`); to check: negative, above the steps, fractional, NaN, Infinity, an invalid number of steps (an infinite one: endless loop?), steps reduced after a value. One rule for the value, the display, the events and the value given to Form; read what the doc says (clamp or reject) before choosing.
- Button autorepeat (with the item "Button with `autorepeat`" above, and "The autorepeat of backspace" under Keyboard): no `pointercancel` / `lostpointercapture`: the timers may go on; to check: no extra click on a cancel, secondary mouse buttons ignored, disabled or removed from the document while repeating, the keyboard. Keep the delays, the repeat count and the short press.
- `Component.setAttribute`: `false` removes the attribute: right for the boolean attributes of HTML (`disabled`, `checked`, `required`), wrong for the enumerated ones (`draggable`, `spellcheck`, `contenteditable`: `"false"` is a value) and ARIA (`aria-expanded`, `aria-checked` must say `"false"`). Seen by the review: `Image` stays draggable with `draggable: false`, `Input` `spellcheck: false` may not turn it off. To list: every call of `setAttribute`, `setAttributes`, `setAria`; many components may count on the removal: a fix in one place only if it breaks nothing, else at the calls.
- Switch: its doc says a Form reads and writes it as a boolean, but with `props.value` the inner Input may give that value or null. To check the contract between the native value of an HTML form, the value of an x4 Form and the checked state; and whether to give it the API of Checkbox (`getCheck`, `setCheck`, `toggle`, `change`), without breaking anything.
- Radio `checkValue` and Input `#checkedRadio`: CSS selectors built from the name and the value with no escape (quotes, backslashes...). To check: `CSS.escape` or the like, only `input[type=radio]`, the groups of two forms kept apart; look for other selectors built the same way.
- Input `queryInterface( "form-element" )`, radio (with the item "Input `setRawValue` (radio)" above): the setter checks the matching radio but does not uncheck the others: `form.setValues( { gender: "M" } )` then `{ gender: null }` may keep "M". To check: an existing value, a missing one, null, undefined, numeric and text ids; clearing if it is the contract of Form, with the comparison x4 already uses.
- Slider (with the three Slider items above): arrows not prevented and going up to the parents (with the walk of `dispatchEvent`); click on the track without a move; secondary mouse buttons; lost pointer capture; coordinates when the event comes from a child of the slider. No `change` when the value does not change (at the ends, or when the step rounds to the same value). Keep vertical and horizontal, and the step handled by the native range input.
- Notification `display`: `display( 5 )` then `display( 0 )` may close it after 5 s (the first timer is not cleared). To check too: several `display( )`, `close( )` called twice, closed before the next `requestAnimationFrame`, the static list of shown notifications.
- Progress (with the item "Progress `setValue`" above): `(value-min) / (max-min) * 100` with `min === max`; also `min > max` and a value that is not finite. Maybe the guard of Slider; no clamp (its absence is documented).

## Icons

- The `.svg` files of the built-in icons keep the names of before (`chevron-left-sharp-light.svg`…): to rename.
- Found on 2026-11-19: `treeview.module.scss` selects `.x-icon`, which matches nothing (the class is `x4icon`); an Icon `var:` of a variable not set gives an `<img src="">`.

## Props not exported

- Asked on 2026-11-12: export the props interfaces that are not. They are declared without `export`, so `import { CheckboxProps } from "x4js"` does not compile, while aicontext describes several of them (`CheckboxProps`, `RadioProps`…). Found: in src/components `MasonryProps` (boxes), `BreadcrumbsProps`, `BtnGroupProps`, `CalendarProps`, `CheckboxProps`, `DropdownProps` and `ComboboxProps` (combobox), `FileDialogProps` and `FileDropProps` (filedrop), `HeaderProps`, `KeyboardProps`, `LinkProps`, `MonacoEditorProps` (entry point `x4js/monaco`), `NotificationProps`, `PanelProps`, `ProgressProps`, `RadioProps`, `SliderProps`, `SwitchProps`, `TablistProps` and `TabsProps` (tabs), `TextEditProps`, `VideoProps`; in src/core `AppProps`, `DataStoreProps`, `DataViewProps`.
- input.ts has two internal interfaces named as the props of Checkbox and Radio, `CheckboxProps` and `RadioProps` (members of `InputProps`). In types/x4.d.ts, where a `declare module` exports everything, `export *` sees each name twice (error TS2308). Proposed on 2026-11-12: rename them `CheckboxInputProps`, `RadioInputProps`, and the line `InputProps` of aicontext.
