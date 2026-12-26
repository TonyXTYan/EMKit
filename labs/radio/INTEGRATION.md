# EMKit and Physics Kits V23

[IO Pages checkpoint ff3bccd](https://github.com/TonyXTYan/TonyXTYan.github.io/commit/ff3bccd72e7ffce567e19ac1de516c7258a7923f) records the V23 behaviour in PROGRESS.md. The [lock file](labs-shared.lock) pins each local copy of the V23 reference modules and fonts. The shared production package and final declaration contract are still pending. The implementation here runs as a standalone, static EMKit page.

## What the host can reuse

| File | Responsibility |
| --- | --- |
| [labs.js](web/labs.js) | Catalogue entries, stable route ids, seven stage modes, model keys and the reviewed display fields. The same declarations build the navigation, stage tabs and figure descriptions. |
| [settings.js](web/settings.js) | Pure schema, defaults, validation, text parsing, model projection and scene reconstruction. |
| [kit-adapter.js](web/kit-adapter.js) | Exposes a live view with `demo`, `params`, `set(delta)`, `fromURL(href)`, `theme`, `main.canvas`, `playing`, `took`, `using` and `on('frame', fn)`. EMKit retains ownership of the scene and undo history. |
| [menus.js](web/menus.js) | Connects the shared popover, export, reading and debug modules to the live view. Uses native EMKit file formats, with SVG offered for the angular plot only. |
| [appearance.js](web/appearance.js) | System appearance, independent canvas palette, storage migration, accessibility and layout. |
| [embed.js](web/embed.js) | Produces model-only links and portable iframe or JavaScript snippets relative to the current deployment path. |
| [ui/](web/ui/) | Unmodified prototype modules, stylesheets and fonts. File identities are recorded in [labs-shared.lock](labs-shared.lock). |

EMKit uses its own dynamic geometry editor and one shared state for the linked antenna and radar. Mount one page instance per document. For multiple independent instances, use the generated frames. The host can replace the page shell by implementing the callbacks supplied to `createKitView` in [main.js](web/main.js). Model code, numerical assumptions and scene file version 2 remain unchanged.

## Hosting

The [site builder](../tools/radio.mjs) puts shared assets in `dist/radio/` and writes an entry page for each route in `dist/lab/<id>/` and `dist/embed/<id>/`. Entries select a starting view through `data-start`. Shared settings and explicit fragments take precedence. The original `radio/#solid` form works too. The hosted menu links to NMR detective and Spin echo, which keep their own offline bundle and `labs.json` manifest. For local development serve `web/` on its own or build and serve the full site from the repository root.

## Route and settings contract

| Legacy route | Stage modes | Example parameter delta |
| --- | --- | --- |
| `#antenna` | `waves`, `3d`, `polar` | `mode=3d, antenna=array, elements=8, steering=30` |
| `#radar` | `scope`, `doppler` | `mode=doppler, radarFrequency=10, bandwidth=50` |
| `#solid` | `solid` | `mode=solid, solid=car, solidAngle=32, elevation=15` |
| `#shape` | `shape` | `mode=shape, outline=plate, outlineAngle=45` |

- `#pcb` opens the PCB catalogue over Antenna. Use `#pcb/<project>` for a design or `#pcb/butler/<1–8>` for a particular input. The catalogue is a dialog. Loading a beam uses the existing polar stage and editable source list, so no extra stage or settings keys are needed.
- The settings URL uses the shared `state=1` marker and changed `p.*` fields. Mode selects the route even when the hash is absent. For example, `?state=1&p.mode=shape&p.outline=plate&p.outlineAngle=45` starts the plate experiment. The empty delta `?state=1` explicitly selects the default arc.
- Keys and defaults are available from `demo.params`. List and sketch geometry travel as JSON strings. The parser accepts partial updates separated by commas or newlines. It validates the whole proposal before recording an undo step.
- Sharing uses the current geometry and bearings. Paths restart at the first vertex. Selection, editing tools, playback rates and clocks, appearance and camera controls stay out of model links. A full scene JSON file or the legacy `#lab?setup=…` link retains the two linked editors and path progress. Prefer scene files for long lists.
- Embeds use `embed=1`. Viewers keep the simulation controls. The embedded page skips preference storage, scene management, export chrome and Debug. Generated JavaScript constructs an iframe. Access and frame permissions still depend on the host. TeXCast is specific to QMKit.
- The page preference accepts `theme=system|light|dark|contrast`. The canvas normally follows the page. Explicit `canvas=light|dark|contrast` overrides it. EMKit's diagrams have no observational sky default.

## Model and rendering boundaries

The host reads `data-param` on model fields and `data-rendering-param` and `data-rendering-role` on display controls. Glints, the 3D radar camera and antenna wire mesh are visual. Sensor elevation, shape taper, forward hemisphere, link gain, bandwidth and dwell change the observable. The reasons are in `explicitlyKept`. Physical readings stay with Simulation. Debug reports local update cost and rendering backend. There is no selectable solver or numerical accuracy control in these labs.

## Updating the reference

Keep EMKit-specific policy in the adapters. Replace the matching source files under `web/ui` together from one reviewed revision and update the prototype version and Git object ids in the lock file. The reference contains a pilot registry for other kits. EMKit reads its own catalogue from `labs.js`. A future shared registry can consume those entries without modifying the original prototype.

From `labs/radio`, run `node tests/integration.mjs` to check the source pins, field coverage, menu placement and host boundary. Run all checks in the [README](README.md) before changing an integration pin. For browser review, open each example, change the page theme with a fixed canvas, apply valid and invalid settings, switch menus with Escape, and verify a copied link in a new session.
