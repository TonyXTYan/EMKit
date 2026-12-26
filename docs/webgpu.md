# WebGPU in the antenna and board labs

The [wave display](../labs/radio/web/waves.js) works on the CPU while the
browser requests a WebGPU device and compiles the shaders. On a secure origin
such as HTTPS or localhost, a successful request switches the picture to
[WebGPU](../labs/radio/web/wave-gpu.js). If the browser lacks support, refuses
the request or loses its device, the CPU can draw the same view immediately.
No WebGPU installation is needed to use the lab. The probe and reported
antenna measurements always use their original JavaScript calculations.

## A horizontal cut through the waves

Distances are in wavelengths. The view has +x to the right and +y upwards.
At a pixel centre, a source at distance `r` contributes
`w (cos θ, sin θ) / max(r, 0.15)` with `θ = 2π (r + delay)`. Here `w` is its
fraction of the total active amplitude. The delay is in cycles, so a positive
phase advance of 90° gives a delay of −0.25. This scalar radiation term
omits mutual coupling, reactive fields and material losses. The denominator
cap avoids a singular display at a source. It does not move the wavefronts.

When an emitter or the sampling grid changes, a compute shader sums these
pairs for up to 16 active sources. It rounds the phase to the nearest
1/32,768 turn as the CPU display does. For a sum of length `A`, the display
compresses its magnitude to `1 − exp(−k A)`, with `k = 19` for free placement
and `12` otherwise. A zero sum gives zero. Both components stay on the
device. Each animation frame projects the pair onto `(cos φ, sin φ)` for the
current time phase φ in radians and picks the nearest of 2,049 colours.
The page copies the resulting canvas and draws annotations on top. There is
no field readback in the animation loop.

## The 3D circuit board

The [board worker](../labs/radio/web/board/worker.js) also tries WebGPU
for 3D runs. A failed start leaves the CPU solver available. If the device
is lost during a run, there is no current CPU copy of the full field.
The worker restarts on the CPU and signals the chart to clear its history.
The two-dimensional model runs on the CPU throughout.

The [GPU solver](../labs/radio/web/board/gpu.js) takes its initial fields,
permittivity coefficients, damping and source voltage from the
[reference solver](../labs/radio/web/board/fdtd.js). On the 88 × 72 × 40
Yee lattice each 2 mm cell has three electric edge components in V/m and
three magnetic face components scaled by the free-space impedance. Axes x
and y lie in the board, and +z runs from the underside towards the top
copper. The time step is `0.55 × 0.002 m / c`, about 3.67 ps. The Courant
number 0.55 is below the cubic free-space limit `1/√3`.

Two separate dispatches per step update the magnetic field from the negative
forward curl of E and then E from the backward curl of the new magnetic
field. This ordering preserves the half-step staggering across workgroups.
The electric pass imposes the source voltage divided by the gap length on
the +z feed edges, then records the probe. A zero tangential coefficient
keeps initially zero electric edges on the ideal conductor at zero.
Graded damping near the outer boundary can still reflect waves.

The worker submits up to 16 steps together. Only the requested xy and xz
planes of the z component of E and the voltage and probe trace for each step
return to the CPU.
A paused view can request new slices with zero steps. The two planes together
contain 9,856 values, compared with 1,520,640 electric and magnetic components
in the full lattice.

## Reproduce both comparisons

The optional check needs Node 22 or later, Playwright and Chromium. With
Playwright available to Node, run the following from the repository root.
Set `CHROMIUM_PATH` to use a system Chromium. Omit `--swiftshader` to try the
browser's default WebGPU adapter. The software option is for testing only.

```sh
node labs/tools/wave-gpu-check.mjs --swiftshader
```

The [check](../labs/tools/wave-gpu-check.mjs) reads the rendered image only
in the test. A diagnostic palette encodes the exact index in two channels
and a theme marker in the third. It checks a sample at a source, opposing
emitters, an asymmetric arrangement, a 16-element line, phase changes,
resizing, theme changes and device loss. Seven frames require five compute
passes. The other two reuse the cached field.

The check also draws a complete 570 × 400 pixel canvas for an eight-element
array steered to 40°. Across the mirrored field and its annotations, the
largest difference between the WebGPU and JavaScript images was 2 in one
8-bit colour channel (limit 4). Destroying the WebGPU device switched the
display to the CPU. The resulting image matched the first frame byte for byte.

In Chromium 156.0.8078.79 with SwiftShader, across 63,341 samples, the largest
absolute difference from the CPU display was one palette step (limit two).
Against JavaScript's double-precision direct trigonometric calculation with
the same contrast, the maximum absolute difference on the signed −1 to +1
scale was 0.000785 (limit 0.002), at column 49, row 53 of the 91 × 67
asymmetric view at φ = 3. The root mean square difference was 0.000278
(limit 0.0004). Absolute errors remain meaningful at a field null. These
are observations for the tested views and single-precision shaders. They
do not bound the errors of all devices or measure hardware speed.

For the board, the same script compares single-precision shader results
with the JavaScript solver, which rounds its stored fields to single precision
after double-precision arithmetic. The grounded patch pair starts from zero.
The tapered slot has four cells through the substrate and no ground plane.
It uses a Gaussian burst and starts from a CPU snapshot after 44 steps.
The four-patch example adds patterned back and inner copper plus a via
at the original feed node, forcing the drive to move to a free node.
Each test then advances 88 steps on both backends, comparing 88,704 plane
values and 88 probe readings.
The voltages match after rounding to single precision.

| Board | Peak absolute difference (V/m) | RMS difference (V/m) | Largest probe difference (V/m) |
| --- | ---: | ---: | ---: |
| Patch pair | 1.53 × 10⁻⁵ | 2.82 × 10⁻⁷ | 8.11 × 10⁻⁶ |
| Tapered slot | 3.44 × 10⁻⁵ | 3.41 × 10⁻⁷ | 2.39 × 10⁻⁶ |
| Four patches, multilayer | 1.15 × 10⁻⁵ | 1.95 × 10⁻⁷ | 4.30 × 10⁻⁶ |
| Test limit | 0.001 | 0.00005 | 0.001 |

The largest differences occurred at xy sample 1,980 on step 88, xz
sample 1,627 on step 132 and xz sample 1,718 on step 72 respectively, counting samples from zero with x
varying fastest. A separate worker check advances four steps on the clipped
patch, then moves the slice while paused and checks the feed field stays
unchanged. These comparisons check agreement between implementations over
the stated time windows. They do not establish convergence of the mesh or
accuracy against a fabricated board.
