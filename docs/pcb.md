# Full-wave PCB sandbox

Open **All labs → PCB antenna sandbox**. For local use run `npm run labs` in
the repository root, serve `dist/` over HTTP and visit `/lab/pcb/`. The
embedded page uses `/embed/pcb/`. An optional `?design=patch` selects a
starting layout. Other choices are `array`, `cubesat`, `meander`, `vivaldi`,
`loop`, `dipole` and `empty`. These are illustrative geometry exercises,
including simplified examples inspired by the PCB catalogue. The solver
does not read the external fabrication files.

## First experiment

1. Select **Patch pair** and **Pulse**. Watch the feed and probe traces.
   The pulse stops after ten carrier cycles. Use Play to repeat it.
2. Select **Probe** and tap near a copper edge. Press Restart, then compare
   the first arrival with the response at another probe position.
3. Try **Section** for an x–z cut at the probe’s y coordinate. Drag **3D field**
   to rotate the board. Its two intersecting planes show the signed vertical
   electric field E_z. The vertical cut in this view stops at the copper surface.
4. Place the feed on the conductor and use **Trace** or **Erase** to change
   the path. The physical model restarts on release. Changing the probe or
   sampling height starts a fresh trace of the existing run. Ctrl or Command
   with Z undoes an edit. Add Shift to redo it.
5. Export the board as JSON or copy a link to reproduce the layout, drive,
   material and probe. Both start from zero fields. The CSV has the latest
   512 samples with time in seconds, drive in volts and E_z in V/m. The graph
   scales the two series independently. Use the numerical data to compare
   amplitudes. The PNG captures the field canvas.

## Far field

Open `/lab/pcb/?view=far&design=patch&cycles=40`, or choose **3D full wave**
and **Far field**. Start with **Four patches**, click a lobe, then move the
feed towards a corner of one patch and calculate the pattern again. Another
experiment is to remove the ground plane and compare radiation above and
below the board.

- Drag to orbit. Click the surface, drag the marker on the polar plot or
  use the angle sliders to sample a direction. Arrow keys work on the
  focused surface. **Find peak** returns to the largest sampled power.
- Azimuth runs clockwise in plan view from +y towards +x. Elevation is
  zero in the board plane and +90° along +z. **Azimuth cut** starts in
  the board plane. Change elevation to move that cut. **Elevation cut**
  follows a vertical great circle through the selected azimuth and its
  opposite. The white line follows the cut. A dashed marker is on the
  far side of the surface.
- The outer polar ring is the maximum across the entire sphere. Colour
  and radius show relative power from −30 to 0 dB. A small cut can
  disappear below this floor. Read the numerical value or export CSV
  to inspect deep nulls. Peak D and directional directivity are in dBi
  relative to the spherical average. The axial ratio describes the
  polarisation ellipse. Circular gives 0 dB and linear tends to infinity.
- **Export** saves the 3D view as PNG or the full 5° grid as CSV. Linear
  power is normalised to one at the peak. An exact zero has blank logarithmic
  values. Axial ratio is omitted at or below 10⁻¹⁰ relative power. A shared
  link includes the board, view and run length. It recomputes the fields.

The calculation pauses the live solver and starts a separate 3D run from
rest on the CPU using Wasm SIMD or JavaScript. Returning to a local view
resumes the original run unless you edited its inputs. Changes to copper,
feed, dielectric, ground, frequency or waveform require a new solve.
Moving the probe leaves the radiation pattern unchanged. The infinite 2D
line source cannot define this 3D pattern.

Choose 10, 20 (default) or 40 cycles. Compare the longer runs before
interpreting a peak. For example, on the four-patch preset the sampled
peak moved from 60° to 80° elevation between 10 and 20 cycles. Sharp
resonances can take longer than 40 cycles to settle.

## Physical model

The [solver](../labs/radio/web/board/fdtd.js) advances the curl equations on a
uniform staggered Yee grid. See [Yee (1966)](https://doi.org/10.1109/TAP.1966.1138693).
The x axis points right in plan view, y towards the top and z out of the board.
E lives on edges at integer time steps. The normalised magnetic field G = Z₀H
lives on faces half a time step later. With forward and backward differences
taken in grid cells, the lossless update is

- Gⁿ⁺½ = Gⁿ⁻½ − S curl⁺ Eⁿ
- Eⁿ⁺¹ = Eⁿ + (S/εᵣ) curl⁻ Gⁿ⁺½

The free-space Courant number S = c Δt/Δx = 0.55 is below 1/√3.
At Δx = 2 mm the step is about 3.67 ps. **Steps per frame** changes playback
speed only. The 88 × 72 × 40 grid represents air around a 112 × 80 mm board.
The outer ten grid layers apply equal graded attenuation to E and G, with
zero fields on the outer edge. This sponge permits some reflections.

- **3D full wave** evolves all six components. A nonmagnetic lossless
  substrate fills one to four cells in thickness. Edge permittivities
  average neighbouring cell values. Zero-thickness perfect conductors
  constrain the tangential E on copper edges. A prescribed vertical source
  sets E_z so its integral along +z from the bottom of the substrate to the
  foil equals the displayed voltage. A disconnected feed still imposes a
  local field. The horizontal slice samples the centres of vertical edges,
  starting 1 mm above the foil.
- **2D TMz** evolves E_z, H_x and H_y on an 88 × 72 grid invariant along z.
  Each occupied site constrains E_z to zero. The drive moves to the nearest
  open site and sets E_z to the voltage divided by one cell length. This is
  a line source in an extruded structure. There is no lower ground sheet.
- The sine drive rises over two cycles. The pulse multiplies a sinusoid by
  exp(−((ft−2.5)/0.85)²). Both use a nominal 1 V amplitude. Frequencies
  span 0.5–6 GHz and relative permittivity spans 1–6. Nonfinite values,
  invalid indices and malformed board files are rejected. A zero reading
  can result from the initial condition, a conductor or cancellation.

### Near-to-far transform

The [surface sampler](../labs/radio/web/board/far.js) uses a closed
rectangular surface in air at x = 12 and 76, y = 12 and 60, z = 12 and
28 in grid units. Tangential E and G = Z₀H are interpolated to each face
centre. With exp(+iωt) time dependence, accumulate complex coefficients
using exp(−iωt) at the actual sample times nΔt for E and (n−½)Δt for G.
The sine run applies a Hann window to the last 40% of the simulation.
The pulse run integrates the entire record at the carrier frequency.

For outward normal **n** and observation direction **u**, form surface
sums **J** of **n** × **G** and **N** of **n** × **E**. Weight each
face element by exp(+ik **u**·**r**), with **r** relative to the box
centre and k = 2πf/c. Surface equivalence gives electric current **J**/Z₀
and magnetic current −**N** in these units. Apart from common factors
the radiated transverse field is

> **F** = **J** − **u**(**u**·**J**) + **u** × **N**.

Power is proportional to P = |**F**|². Normalise by the largest sample for
the display and by the spherical mean for directivity. The mean uses each
latitude band's exact solid angle, including the two half-width polar caps.
For transverse components A and B let s = 2|Im(A B*)|/P. The ratio of the
ellipse axes is (1 + √(1 − s²))/s. Linear polarisation has s = 0.
The source phase, equal cell area and common propagation factor cancel
in these ratios. A nonfinite or vanishing pattern has no usable reference.

## Interpretation and checks

Use this for qualitative wave propagation on a coarse mesh. At 6 GHz and
εᵣ = 6 the wavelength in the material is only about ten cells. Thin traces,
sharp corners, the ideal feed and the nearby absorbing rim limit accuracy.
The model omits finite metal thickness, losses, dispersion of materials,
connectors and a calibrated port. The pattern describes relative radiation
under this source. The calculations cannot establish return loss, absolute gain,
radiation efficiency or safe power levels.

See the [plane-wave, reflection and conductor tests](board-checks.md),
[near-to-far checks and settling study](board-far-checks.md),
[Lean and symbolic checks](radio-verification.md), [Rust and Wasm SIMD
benchmarks](wasm.md) and [WebGPU comparisons](webgpu.md). The live 3D worker
tries WebGPU first and uses Wasm SIMD or scalar JavaScript when unavailable.
A lost GPU device rewinds the simulation on the CPU. If the browser blocks
module workers the solver runs on the page. The original antenna radiation
patterns and radar targets keep their separate idealised models.
