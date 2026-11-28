# Local figma-use contract (Codex Figma plugin 21.0.0 local subset)

Read this guide before writing Plugin API code. This implements the documented helper contract in the real Figma editor, not the private cloud executor. See `docs/figma-use-17-alignment.md` for exact differences. Use `figma_status` to verify companion featureVersion >= 7 for corrected comparison, >= 6 for other quality/recovery tools and options, >= 5 for semantic/workflow tools, >= 4 for earlier capability/motion reads, or >= 3 for legacy core scripts. Read `components-variables` as well for ANY component creation, `figjam-slides` for those editors, and [local workflows](local-workflows.md) for structured authoring, baselines, project reuse and media.

## Invocation and output

Local `sessionId` is optional: missing/stale task IDs bootstrap within the current Work and workspace; known foreign IDs are rejected. `create_session({fileKey,description})` remains available. Always use the intended fileKey; task metadata never bypasses document binding. A private file uses `local:<connectionId>`.

Write a plain asynchronous JavaScript body: top-level `await` and `return`; NO extra IIFE. Console output is not tool output. Return all affected node, variable, collection, style and component IDs plus relevant counts/names/bounds. IDs persist; JavaScript variables do not. Do not call closePlugin or replace the companion UI/message handler. Scripts have no host filesystem APIs.

Local calls start on the CURRENT EDITOR page and preserve its selection and viewport unless the script changes them. Read `get_selection` to discover the user-selected reference, then retain explicit node and page IDs; human interaction can change the selection between calls. Switch with `await figma.setCurrentPageAsync(page)` at most once per call only when the intended target requires it. Do not switch to the first page by default. The sync setter throws. `await page.loadAsync()` loads a non-active page for inspection. The local editor has one shared currentPage: keep calls sequential rather than copying the cloud parallel-page workflow.

## Query and QueryResult

`node.query(selector)` searches descendants, excluding the root itself. `node.matches(selector)` tests a single node. There is no global `figma.query()`.

Supported selectors:

- Types case-insensitive: `frame`, `TEXT`, `COMPONENT_SET`; `*` matches any type.
- Exact attributes: `[name="Card"]`, `[visible=true]`, `[opacity=0.5]`.
- String attributes: `[name*=Card]`, `[name^=Header]`, `[name$=Nav]`.
- Paths: `[fills.0.type=SOLID]`, `[fills.*.type=SOLID]`.
- Instances: `[mainComponent=12:34]`, `[mainComponent.name=Button]`.
- Relationships: `FRAME TEXT`, `FRAME > TEXT`, `TEXT + RECTANGLE`, `TEXT ~ FRAME`.
- Pseudo classes: `:first-child`, `:last-child`, `:nth-child(2)`, `:not(TEXT)`, `:is(FRAME,RECTANGLE)`, `:where(TEXT,ELLIPSE)`.
- IDs: `#12:34`, `12:34`, `#I12:34;56:78`, bare GUID; comma union deduplicates matches in traversal order.

QueryResult supports `length`, `first()` / `last()` (null if empty), `toArray()`, `each(fn)` (chainable), `map(fn)`, `filter(fn)` (QueryResult), `values(['id','name'])`, `set(props)` (chainable), `query(selector)` (deduplicated descendant queries), and `for...of`. Local numeric indexing remains available for older scripts. Unsupported selector syntax throws instead of silently broadening the search.

Dynamic-page instance matching uses public `getMainComponentAsync()` results. After `instance.setProperties()` changes a variant, call `await instance.getMainComponentAsync()` before matching its main component again. For another page, await `page.loadAsync()` first. Never use the native synchronous `instance.mainComponent` getter in scripts.

```js
const page=await figma.getNodeByIdAsync('12:34');
await figma.setCurrentPageAsync(page);
const card=page.query('FRAME[name="Account card"]').first();
if(!card)throw new Error('Expected account card is absent');
return card.query('TEXT[visible=true]').values(['id','characters']);
```

## Mutation and layout

`node.set(props)` applies layoutMode FIRST, width/height through `resize()` SECOND, and remaining properties LAST. This preserves requested HUG/FILL sizing after resize. Returns the node. `figma.createAutoLayout(direction?, props?)` creates an auto-layout frame with both axes hugging content. Default direction HORIZONTAL; props may be the first argument.

```js
const row=figma.createAutoLayout({name:'Actions',itemSpacing:12});
row.set({width:320,layoutMode:'HORIZONTAL',layoutSizingHorizontal:'FIXED'});
const label=figma.createText();row.appendChild(label);
await figma.loadFontAsync({family:'Inter',style:'Regular'});
label.fontName={family:'Inter',style:'Regular'};
label.set({characters:'Continue',fontSize:16});
const placement=figma.currentPage.findPlacement({width:320,height:64});
if(placement)row.set({x:placement.x,y:placement.y});
return {createdNodeIds:[row.id,label.id],width:row.width};
```

Append before FILL; HUG applies only in compatible auto-layout contexts. `layoutSizing*`: FIXED/HUG/FILL; `*AxisSizingMode`: FIXED/AUTO. Resize before setting sizing. For wrapping text, give an explicit width and `textAutoResize='HEIGHT'`. Narrow type-specific properties first; optional chaining does not guard unsupported Figma getters. Description belongs on COMPONENT / COMPONENT_SET. A variant's component property definitions belong to its parent set.

Load current fonts before changing existing text, using `getStyledTextSegments(['fontName'])` or `getRangeAllFontNames`. Confirm exact styles with list_fonts; Inter `Semi Bold` is not `SemiBold`. For FONT_FAMILY variables load every relevant mode's font before binding/value changes/mode switching. Await every promise. Colors use 0–1 RGB; alpha belongs to paint opacity. Clone/change/reassign fills, strokes and effects; do not mutate returned arrays in place.

## Output helpers

- `await node.screenshot({scale?,contentsOnly?})`: inline PNG with name and dimensions/position. Default scale min(0.5, 1024 / longest edge); explicit scale bypasses that cap (local safety maximum 4). Up to four screenshots per operation, 8 MiB per image. Existing `quality` presets remain a local extension. The separate get_screenshot tool retains its legacy defaults.
- `figma.io.write('report.json', JSON.stringify(result))` or `figma.io.write('image.png', await node.exportAsync({format:'PNG'}))`: write string / Uint8Array outputs to the response. Host saves them under workspace `.figma/assets` and returns actual paths. Paths are logical names, never arbitrary host write paths; 20 files / 12 MiB combined.
- `node.tree({maxDepth?,maxChildren?,fields?})`: readable indented tree with property paths. Default depth 3, 50 children per node, 1500 visited nodes maximum. Formatting is a local implementation, not an official byte-for-byte tree serialization.
- `page.findPlacement({width,height})`: current page only. Uses native support if present, otherwise places to the right of existing content with an 80px gap; does not reproduce the private cloud placement optimizer.
- `node.placeholder=true/false`: tracks progress in the companion UI. No canvas shimmer is provided by the public API. Clear it in finally; remaining flags are cleared when the call exits, including failure. This state is per-call, not persistent canvas content.
- `dsh.color('#C4B5FD')`: retained local RGB convenience.

## Recovery

Read `safeToRetryWithoutCanvasRead` on a failed result. true means this call did not write, including restricted read-only failures; correct it without a new canvas read, while honoring earlier `blockingOperation` or `recovery.needsInspection`. For an unknown or partial write, follow `suggestedAction` / `reconcile`: retrieve retained operation results first when indicated, then inspect only affected resources if still required. Complete scoped metadata may use `responseMode:"recovery"` for a compact inventory; inspect relevant omitted properties and variable/component state separately. Check `recovery.cleared`. The executor is nontransactional; never blindly replay creation. If drawing succeeded but verification failed, retry only verification.

The public native API remains available where Figma exposes it. Cloud-only APIs, cloud file creation, cloud design-system search, Code Connect publication and server recording are not silently emulated. Official backends retain their own discovered schemas.


## Bounded reads (17 baseline)

Broad inventories return ID, name, type and counts. Read `componentPropertyDefinitions`, `componentProperties` and `valuesByMode` only for resolved target IDs, never across an unbounded collection. Split file-wide inventories by entity. Measure the UTF-8 byte size of the serialized return when it may be large; array length alone is insufficient. Narrow the requested fields or split into complete batches, preserving all required IDs. Do not silently slice data and claim completeness. `get_motion_context` explicitly reports omitted fields and continuation; use a known node and named tracks when a single field is large.

Advanced native APIs pass through the facade; the bridge cannot enable private server APIs. Read the capability snapshot and the dedicated motion/text-motion/custom-animation-styles/specs guide first. Keep library construction separate from composed screen work; shared components and token bindings should remain native objects, not flattened geometry.

## Code Layers

`CODE_INSTANCE` is an opaque Code Layer, not a FigJam Code Block or an editable DOM import. Metadata, semantic context and `tree()` label it `opaque:true`: only exposed external properties are read; internal source and children are unavailable, not empty or failed reads. Screenshot/export is conditional on the target's native export API and permissions. Do not retry internal-code reads. When the connected editor reports no `createCodeLayer` API, direct creation calls fail preflight before any script runs. An exposed constructor is not proof of a validated creation contract. Official tools remain separate and require their actual advertised capabilities.

## Local quality helpers (featureVersion 6)

`figma.icon(name,{size:24,color:"#000000",strokeWidth:2})` creates an editable Feather vector. Supported names: search, home, menu, x, check, plus, minus, chevron-up/down/left/right, arrow-left/right, settings, user, calendar, clock, play, pause, heart, bell, more-horizontal, file, folder, trash-2, copy, download. Colors are six-digit hex. No network or font files are needed.

Use `resolve_fonts({specs:[{family:"SF Mono",style:"Regular"},{semantic:"sans",style:"Medium"}]})` once per design batch. Use returned exact families/styles in `loadFontAsync`. Inspect explicit family/style fallbacks; glyph coverage is not established. `forceRefresh` refreshes the brief availability cache.

`use_figma({readOnly:true,code})` uses a bounded interpreter, not arbitrary JavaScript execution. Supports simple local variables, async native getters, property reads, arrays/map/filter/find, plain return objects, templates and bounded loops. No canvas setters, node factories, globals, dynamic code, destructuring or arbitrary native methods. Prefer `children.filter(...)` over native `findAll` callbacks. Unsupported syntax fails before dispatch. A read-only failure cannot create a new write barrier and cannot clear an earlier uncertain write.

For dashed strokes use `node.dashPattern = [2, 2]`, not `strokeDashes`. Literal unsupported bundled icons and proven-node invalid properties are checked in the existing parse; do not add a capability-probe round before ordinary drawing.
