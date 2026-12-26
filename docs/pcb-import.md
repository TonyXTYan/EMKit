# Import copper into the PCB workbench

1. In the [PCB sandbox](pcb.md), select **Import**. Choose one
   `.kicad_pcb` file, or select up to five Gerber copper files **together**.
   Unzip the design first. Leave out drill, silkscreen, solder mask, outline
   and assembly files. The browser reads at most 8 MiB in total, locally.
2. Review the source dimensions, sheet and via counts, and any scale warning.
   **Load into workbench** replaces the geometry. Closing the dialogue
   before applying leaves your current experiment in place.
3. Inspect each copper layer in **Board** view. Check the gaps around
   the feed, narrow tracks, vias and return path against the original design.
   **Copper ground plane** starts off so it cannot cover a patterned back.
   Enabling it substitutes a full conducting sheet for that layer.
4. Set the frequency, substrate permittivity, thickness and feed position.
   The initial feed uses a central top copper cell free of a via if available.
   It has no knowledge of the intended port or netlist. Check the contact
   before interpreting a field or sweep. Save the edited simulation as
   EMKit JSON to keep the grid and these settings.

## What will fit

The board stays rectangular, 112 × 80 mm on a 56 × 40 grid. The importer
centres the combined extent of all copper layers and recognised KiCad edge
graphics. A small layout keeps its physical dimensions. If the extent exceeds
either dimension, the importer reduces **both** axes by the same factor and
reports the percentage. This changes electrical lengths. A published
resonance or radiation pattern need not carry over.

All input positions are converted to millimetres in a common frame with
+x to the right and +y upwards. KiCad's downward y is reversed. Gerber
layers must use a common origin and orientation. Supply the plotted bottom
layer as viewed from above without mirroring it by hand.

The importer samples each 2 mm cell on an 8 × 8 subgrid. Four covered
subpixels suffice for copper. Line strokes have a minimum sampled diameter
of 0.5 mm, and small solid pads and flashes retain a central 2 × 2 group of
subpixels. This favours thin connected paths but can bridge a gap or narrow
a slot. A short sliver can still disappear. The 0.25 mm sampling pitch
does not increase the field solver's resolution.

The resulting 3D board keeps the current drive frequency, waveform,
permittivity, sampling level and substrate thickness where possible.
Interior sheets are assigned in order from top to bottom and spaced as
evenly as the mesh permits. EMKit numbers the resulting inner sheets from
the bottom. Up to three are supported. Thickness increases if necessary
to provide at least one 2 mm interval between copper planes. The original
dielectric stack, losses, net names, ports and components are not simulated.

## KiCad

The importer reads the text board's saved geometry. **Refill all zones
and save** in KiCad before importing. Empty zone outlines are not copper.
Supported shapes include straight tracks, three-point arcs, circles,
rectangles, filled polygons, saved zone fills, footprint graphics, standard
pads and custom pads made from these primitives. KiCad artwork can use
`F.Cu`, `B.Cu`, numbered `InN.Cu` layers and through-pad layer wildcards.

Plated through holes and through vias become vertical conducting nodes
snapped to the nearest grid node. Several holes can merge. A via crosses
the whole stack and can connect to any copper touching that node. Inspect
clearances on every sheet. Blind and buried vias, drill diameters,
non-plated holes, lettering, keepouts and substrate cut-outs are omitted.
Unrecognised pad outlines can be approximated by rectangles. KiCad edge
graphics help locate a board but do not cut the simulated substrate.

## Gerber RS-274X

Use positive-image, absolute artwork. X2 `FileFunction,Copper` attributes
identify top, bottom and numbered inner layers. Otherwise use these names.

| Layer | Examples |
| --- | --- |
| Top | `board.gtl`, `board-F_Cu.gbr`, `top.ger` |
| Bottom | `board.gbl`, `board-B_Cu.gbr`, `bottom.ger` |
| Inner, counting down from the top | `board.g1`, `board-In2_Cu.gbr`, `inner3.gbr` |

One unlabelled file defaults to top copper with a warning. Multiple files
must have distinct identifiable layers. Gerber copper alone does not identify
plated holes. **Place the vias manually**, even if the artwork shows rings
on both faces.

The reader handles millimetres or inches, declared leading or trailing zero
suppression, circular, rectangular, obround and regular polygon apertures,
flashes with simple holes, linear sweeps, clockwise and anticlockwise arcs,
regions with even–odd contours, and local dark and clear polarity. Aperture
holes are ignored for line draws. Export flattened artwork if the file uses
aperture macros, step-and-repeat, image transformations or negative images.
Use complete files ending in `M02*`. There are bounds on nesting, commands,
path complexity and raster work in addition to the overall file size limit.

## Checks and examples

Run `node --test tests/board-import.test.mjs` from the repository root.
The [checks](../tests/board-import.test.mjs) use known cell coordinates,
rotations, layer order, through connections, arcs, polarity and malformed
inputs. They also check passage through a board save and reload into the
field solver.

For a real example, compare the
[5.8 GHz patch array in KiCad](https://github.com/burakygzgll/5.8ghz-2x2-patch-array/blob/main/pcb/5p8ghz_2x2_patch_array.kicad_pcb)
with its [front and back Gerbers](https://github.com/burakygzgll/5.8ghz-2x2-patch-array/tree/main/pcb/fab_jlcpcb/gerbers).
In the tested files both routes gave the same 352 top copper cells,
all connected by shared edges. The two bottom masks differed at 68 cells
along the outer edges. The overall plotted extent was about 68.3 mm for the
Gerbers and 68.0 mm for KiCad. Check the input at the bottom centre of the
feed line. This check concerns grid occupancy, not measured RF performance.
