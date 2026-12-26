# Multilayer board model

The 3D board spans 112 × 80 mm. Its 56 × 40 cells are 2 mm wide. One
to four substrate cells along z give 2–8 mm of thickness, with **up to
five copper planes**. A drawing viewed from above keeps +x to the right
and +y upwards, including when editing the back. No artwork is mirrored.

| Sheet or connection | Location | Appearance |
|---|---|---|
| Top | Upper face of the substrate | Gold |
| Back | Lower face, unless a full ground covers it | Blue |
| Inner 1, 2, 3 | 2, 4, 6 mm above the back, strictly below the top | Violet, mint, coral |
| Via | Vertical grid line from back to top | Dark centre with a gold rim |

The plan emphasises the active sheet and dims the other traces. Orbit shows
the buried traces through the board at their physical heights. The vertical
section passes through the probe's y coordinate. Move the probe to the same
row as a via to inspect its connection. The field overlay follows the
selected sampling height above the **top**, independent of the artwork
being edited.

A via snaps to a grid node. To join two traces, place the via at a corner
of a painted square on each sheet, or inside a larger patch. It connects
every sheet touching that node, including intermediate copper and any full
ground. Leave the four adjoining squares clear on a patterned sheet for
isolation. A full ground covers all bottom nodes and overrides the drawn
back mask. The design retains that mask when switching the ground on.

Reducing the thickness drops interior masks that no longer fit, starting
at the top. The remaining inner sheets stay at their original heights.
The top mask follows the new upper face and vias span the new thickness.
The 2D TMz model uses the top mask alone and retains the other masks for
switching back to 3D.

## Solver and file format

Each conducting square enforces zero tangential electric field on its
four Yee edges. A via sets the update coefficient to zero on each vertical
edge of its column inside the dielectric. These fields start at zero and
remain zero. A 3D feed placed on a via moves to the closest unblocked
node, searching rows in increasing y and then increasing x to break ties.
The marker shows the actual source. The feed is an impressed gap across
the entire substrate. Check for intermediate copper touching the feed
when interpreting a port measurement.

Copper is ideal and has zero thickness. The via symbol is a visual aid.
The simulation does not model hole diameter, plated wall thickness,
antipads smaller than a grid cell, copper loss or manufacturing clearances.
This model uses a single substrate permittivity throughout the stack.

The [board module](../labs/radio/web/board/board.js) stores binary masks
as 2,240-byte arrays in row order. Entry x + 56y addresses the square
starting at (x, y), or that node for a via. The positive outer perimeter
is available for conductor edges but has no separate via entries.
Version 1 files retain the original top-only format. Version 2 adds
optional `back`, `inner` and `vias` masks alongside `metal`. The inner array
starts with the lowest interior sheet and can contain up to `layers − 1`
masks. Each mask packs eight entries per byte, least significant bit
first, then uses Base64. A fresh decode allocates independent buffers.

## Checks

Run `node --test tests/board-stack.test.mjs`. The [tests](../tests/board-stack.test.mjs)
construct the edges independently from square corners and count adjacent
dielectric cells around every Yee edge. On Node 24.22.3 all 70,110
coefficient comparisons with and without a full ground matched exactly
after binary32 rounding. A magnetic impulse at a via produced zero
vertical electric field there and the expected nonzero update one cell
away, in JavaScript and WebAssembly SIMD. The tests also cover blocked
feeds, versioned links, malformed masks, resizing and 2D equivalence.
These comparisons do not exercise the GPU.
