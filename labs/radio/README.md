# EMKit Labs

[Antenna](https://tonyxtyan.github.io/EMKit/lab/antenna/) · [PCB antennas](https://tonyxtyan.github.io/EMKit/lab/antenna/#pcb) · [Radar](https://tonyxtyan.github.io/EMKit/lab/radar/) · [3D targets](https://tonyxtyan.github.io/EMKit/lab/solid/) · [Sketch](https://tonyxtyan.github.io/EMKit/lab/shape/)

From `labs/radio/`, serve `web` with any static HTTP server. For example, run `python3 -m http.server 3000 --directory web` and open http://localhost:3000/. No package installation or build is required. Open http://localhost:3000/#solid for the 3D radar demo. The All labs menu also connects the array designer (`#antenna`), radar scope (`#radar`) and sketch editor (`#shape`).

## Draw a circuit board

Open **All labs → PCB antenna sandbox** or serve `web/board/` from the same
server as the rest of the radio lab. The [field solver guide](../../docs/pcb.md)
covers the live workbench, multilayer editing, automatic port sweep, time
trace and near-to-far transform. [Import copper](../../docs/pcb-import.md)
from local KiCad or Gerber files. Open `web/board/?view=far&design=patch&cycles=40` for the four-patch
radiation pattern. Edit the copper, then select **Far field** again to compare.

## Experiment

- **3D targets** starts with an airliner. Compare it with a sports car, yacht, sphere, box or cone. Pause the sweep. Drag the model to orbit the camera, then drag the orange radar marker or adjust the azimuth and elevation controls. Only moving the radar changes the measurement. Toggle Glints to see which surfaces return the most power per unit area. The polar plot shows the response relative to its maximum at this elevation. Click a bearing on the plot to inspect the corresponding range profile.
- **Build 3D target** turns the current sketch into a mesh. Adjust Height and Top width to create a prism, a taper or a flare. A simple closed outline gives a solid. Open, crossed and flat outlines make walls. Try a box and a sphere at zero elevation and watch the contrast between broadside peaks and a nearly circular response.
- **Antenna** starts with seven short vertical dipoles on an arc. Drag the numbered elements or clear the field and place up to 16 of them. Set each position in wavelengths, amplitude and phase. Snap constrains placement to quarter wavelengths. Click the azimuth cut to phase all the sources for a particular bearing. Try the ring, phase vortex, square grid and random examples. A uniform line array and two single-dipole models remain available in the inspector.
- **PCB antennas** opens eight projects from the Antenna toolbar, All labs or Scenes. Each entry links to its original design files, results and licence. The drawings illustrate the layouts. Open `#pcb/cubesat` for a KiCad example or `#pcb/butler/4` for input 4 of [Selim Süleyman Hüthüt’s Butler array](https://github.com/SelimSlymn/phased-array-5.8GHz-butler). Each of the eight inputs loads the published excitation weights into an editable model with one equivalent dipole per column at 5.8 GHz. Compare its peak with the published CST result. The other seven projects are linked references.
- **Radar** accepts up to 12 targets. Set a radial speed, give a target a circular orbit or use Path to draw a route. Paths reverse at their ends. Moving a path target by hand switches it back to radial motion, as does dragging the target in the range–Doppler map. Set a separate strength for every reflector. With two or more active custom elements, switch on Use antenna pattern and aim the array at the selected target. This sets its phases for the current bearing, so an orbiting target can move out of the beam.
- **Sketch** opens a drawing board in Radar. Choose a car, boat, passenger plane, circle, rectangle or flat plate. Clear starts a blank sketch. Draw replaces the shape with a freehand stroke or appends a corner on each tap. Edit moves corners and inserts new ones on edges. Erase removes corners. Vertex coordinates also supports keyboard entry in metres. Each shape supports up to 96 vertices within ±22 m of the origin on each axis.
- **Inspect the echo** by dragging the radar around the dial, choosing an angle on the polar plot, or playing a rotation. The orange dashed lines indicate the near and far limits of the outline. Inspect the range plot with the pointer or arrow keys. Try the rectangle at 0° and increase bandwidth from 10 MHz to 300 MHz to separate the two edges 5 m apart. Try the plate at 0° and 90° to see the return vanish edge-on.
- **Use on scope** copies the geometry and angle to the chosen target or a new one. The scope has its own 1–100 MHz bandwidth. The detail view supports 1–2,000 MHz. Return to the target with Edit outline or Edit 3D target, or switch it back to a point using Use point. The SVG angular plot uses a fixed coordinate system so it can draw while a panel is hidden or resizing. Its orange marker follows the selected direction. The shape CSV includes separate series for range bins and viewing angles. The PNG includes both plots.
- **Scenes** stores both labs together in local browser storage. Export a JSON file for a portable copy, or copy a link that encodes the parameters in the fragment. To open a file, choose Scenes, then Open JSON file. Long paths and detailed outlines can produce long links. JSON is the most reliable way to transfer those scenes. An exported scene includes the target locations, path progress, array settings, active view and playback rates. It excludes the camera, probe, wave animation clock and editing history. Radar playback pauses on load.
- **Editing** supports undo and redo for up to 60 changes during the session. Use Ctrl or Command with Z to undo and add Shift to redo. Arrow keys move a selected emitter or the probe on the focused wave field. On the focused azimuth chart, use the left and right arrows to inspect a direction, then Enter to aim. Space toggles playback outside controls. On a wide screen S hides or shows the settings, F expands the instrument and Esc restores the layout.

## Models

The antenna 3D and polar views use free-space far-field power. Custom arrays use the coherent field sum, with zero dB defined by all active elements adding in phase in the horizontal plane. Azimuth increases clockwise from +y towards +x. The surface clips below −30 dB. For a uniform line the optional forward mask removes y < 0. The wave display sums scalar radiation terms with distances capped at 0.15 wavelengths. It omits reactive fields, material losses and mutual coupling.

Radar uses range-compensated point, outline or 3D reflectors within 1 km. Speed is positive towards the receiver. A positive orbital speed moves clockwise. Paths interpolate linearly between up to 64 points in metres east and north of the receiver. Doppler uses the radial component of the instantaneous velocity. A rectangular spectrum and dwell give separable squared sinc responses. Powers add incoherently. Each relative echo power includes the target strength and, when linked, the square of the one-way antenna power pattern at that bearing. The link keeps element coordinates fixed in wavelengths. This model omits noise, clutter, aliasing and motion during each measurement.

### 3D surface response

The vehicles are original illustrative triangle meshes with some open details. The scale bar applies at the origin’s depth. The radar marker shows direction and its distance is illustrative. The receiver looks from the selected azimuth and elevation. For each two-sided facet, let μ be the cosine of the angle between its normal and the direction to the receiver. The relative power contribution is its fraction of total surface area multiplied by 0.15 μ² + 0.85 μ³². The orange overlay visualises this angular factor before area weighting. The model projects each triangle onto the range axis, accumulates its weighted area and convolves the resulting distribution with the squared sinc range response.

The angular law is an educational approximation. Relative power is area-normalised and cannot predict absolute radar cross section. The model omits material properties, shadowing, polarisation, phase interference and multiple reflections. Each target keeps its chosen aspect and moves with one velocity on the scope.

### Outline response

An outline is a thin, two-sided contour. The viewing angle increases clockwise from +y (up) towards +x (right) and points from the drawing origin to the sensor. A patch contributes its fraction of total contour length multiplied by the squared cosine between its normal and the viewing direction. Its range offset is the negative projection of its position on that direction. Negative offsets are closer to the sensor. The model integrates the squared sinc response over each straight edge. Range resolution is c/(2B). Total relative power equals one for a broadside plate. The angular plot uses this linear scale. The range plot shows power per bin down to −40 dB.

On the scope each contour moves with one bulk velocity and keeps the chosen viewing angle independent of bearing. The educational model omits material properties, shadowing, phase interference between patches and multiple reflections. It gives relative echoes only. Absolute radar cross section would require a different model.

## Sharing and integration

**View** contains appearance and display controls. In 3D radar it includes camera presets and Glints. In the 3D antenna pattern it includes the surface mesh. **Simulation** contains the model parameters and physicist readings. **Debug** at the bottom of the page shows renderer timing and backend information.

**Export** offers compact settings links, editable settings text, iframe and JavaScript snippets, PNG images, CSV data and full scene files or links. Sketch and 3D radar can also export the angular plot as SVG. Open **Settings as text & embed code** and try `mode=solid, solid=car, solidAngle=32, elevation=15`, then choose **Apply settings**. Enter a partial list to edit just those parameters. Use **Refresh text** to discard unapplied edits.

A V23 link such as [the sports car](https://tonyxtyan.github.io/EMKit/lab/solid/?state=1&p.mode=solid&p.solid=car&p.solidAngle=32&p.elevation=15) starts with defaults plus the listed parameters. Paths restart at the first vertex. Appearance, camera and editing state are excluded. For large geometries or playback progress use the scene file. The embedding host must allow frames and the viewer must have permission to access the lab.

See [INTEGRATION.md](INTEGRATION.md) for the adapter, route and settings contracts.

## Host and tests

The page shell and controls are in `web/index.html`, `web/main.js`, `web/controls.js` and `web/library.js`. The [IO Pages shared lab plan](https://github.com/TonyXTYan/TonyXTYan.github.io/tree/ff3bccd72e7ffce567e19ac1de516c7258a7923f) is at Stage 0. The workbench follows its V23 design checkpoint. The menu, display, settings and diagnostic modules, stylesheets and fonts in `web/ui` are unchanged copies from the Physics Kits UI Lab prototype. The individual source files and the QMKit baseline from the plan are pinned in `labs-shared.lock`. The font licences accompany the bundled files. The palette module and demo stylesheet are vendored unmodified in `web/kit` under [their MIT licence](web/kit/LICENSE.txt). Run `node tools/theme.mjs` to regenerate `web/theme.css` from that palette with the adapted QMKit generator. EMKit-specific layout and controls live in `web/style.css`. Teal is the provisional kit accent. The antenna dB scale and signed field colours retain their physical meanings. The board and charts use the palette for their backgrounds, traces and annotations.

Theme, contrast and motion follow the device by default. Use View to switch between Modern and Academic, set the panel position, change typography or choose a separate canvas theme. A URL such as `?layout=plain&theme=light&canvas=dark&panel=right#solid` overrides the saved choices on load. The STIX Two Text font is bundled under the [SIL Open Font License](web/fonts/STIX-OFL.txt).

Run `npm test` in the repository root with Node 22 or later. To run the radio checks individually, use these commands from `labs/radio/`.

```sh
node tests/appearance.mjs
node tests/settings.mjs
node tests/embed.mjs
node tests/integration.mjs
node tests/antenna.mjs
node tests/angular.mjs
node tests/pcb.mjs
node tests/radar.mjs
node tests/waves.mjs
node tests/response.mjs
node tests/shape.mjs
node tests/models.mjs
node tests/solids.mjs
node tests/surface.mjs
node tests/solid-view.mjs
node tests/linked.mjs
node tests/scenes.mjs
```

These cover independent field sums and sphere integration, phase and array steering, point responses and path kinematics, outline responses against independent numerical integration, 3D mesh geometry, surface echoes, camera controls, simulated pointer edits, scene round trips and input limits. The Inter typeface is distributed under the SIL Open Font License in [web/fonts/LICENSE.txt](web/fonts/LICENSE.txt).
