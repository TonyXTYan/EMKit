# From a solid to electric edges and magnetic faces

[geometry.js](../geometry.js) builds a material lattice for the
[3D Maxwell solver](volume.md). Use metres in a right-handed Cartesian
frame. The grid origin is [0,0,0]. The x index changes fastest.
Geometry is static and has no field phase.

## A drilled dielectric with a metal strip

Run this module from the repository root. A hole through the substrate
leaves air. A separate perfect electric conductor (PEC) lies on top.
The same solid can select magnetic or electric material poles.

```js
import {box, cylinder, subtract, voxelise, voxelMask} from '@tonyxtyan/emkit/geometry'
import {createVolume} from '@tonyxtyan/emkit/volume'

const mm = 1e-3
const grid = {shape: [32, 24, 24], spacing: 0.25*mm}
const board = box([mm, mm, 2*mm], [7*mm, 5*mm, 3*mm])
const bore = cylinder([4*mm, 3*mm, 2.5*mm], 0.75*mm, 2*mm)
const substrate = subtract(board, bore)
const strip = box([mm, mm, 3*mm], [7*mm, 2*mm, 3.5*mm])
const sample = voxelise({...grid, objects: [
  {solid: substrate, eps: 2.1},
  {solid: strip, pec: true}
]})
const mask = voxelMask({...grid, solid: substrate})
const solver = createVolume({...sample, electric: [
  {omega0: 4e10, gamma: 1e9, strength: 8e20, mask}
]})
console.log({dt: solver.dt, metalEdges: sample.pec.reduce((a, b) => a+b, 0)})
```

## Grid and materials

`voxelise({shape, spacing, objects, background, periodic})` returns
`{shape, spacing, eps, mu, pec}`. Let [nx,ny,nz] be the positive integer
shape, h the positive spacing and N = nx ny nz. The box has sides nx h,
ny h and nz h. Arrays have 3N entries with component a = 0, 1, 2 for
x, y, z. Address a sample by aN + i + nx (j + ny k).

| Property | Storage | Physical location relative to node (i,j,k) h |
| --- | --- | --- |
| eps | Float64Array | Electric edge at h/2 along a |
| mu | Float64Array | Magnetic face at h/2 along each other axis |
| pec | Uint8Array | 1 clamps the corresponding electric edge |

Each ordered object supplies `{solid, eps, mu, pec}`. Relative
high-frequency permittivity and permeability default to 1. Use positive
scalars or positive diagonal triples. The Boolean conductor flag defaults
to false. The background takes the same coefficients without a solid.
Each covered sample takes the **last** object's complete material.
For a void, either subtract a solid before painting or paint air last.
A fully missed feature contributes no samples.

`periodic` defaults to three false flags. True wraps coordinates at both
ends of that axis during painting. Specify the matching boundary and any
Bloch phase separately when creating the solver. `voxelMask({shape,
spacing, periodic, solid, magnetic})` returns a Uint8Array on the same
grid. Use the default false for electric poles and true for magnetic
poles. Oscillator frequencies and damping in the example are angular
rates in s⁻¹ and strength is in s⁻².

## Building solids

Every solid exposes `min`, `max` and `contains(x,y,z)`. Coordinates
are Cartesian triples unless specified otherwise.

- `box(min,max)` uses half-open intervals. `sphere(center,radius)`
  includes the surface. `cylinder(center,radius,height,axis='z')`
  includes the curved boundary and uses half-open axial bounds.
- `extrude(points,z0,z1)` fills a simple XY polygon on [z0,z1). Point
  pairs are in outline order. The even-odd polygon test counts a shared
  vertex only once on a crossing.
- `union(...parts)`, `intersect(first,...others)` and
  `subtract(first,...others)` compose solids. `rotate(part,angle,axis,center)`
  applies a right-handed rotation in radians about x, y or z through
  the centre. Defaults are z and the origin.
- `solid(min,max,contains)` accepts a deterministic membership predicate
  and strictly increasing conservative bounds. Keep every included point
  within the bounds. Periodic painting visits every unwrapped lattice
  point in the bounds, so keep them tight.

Roundoff ties at aligned boundaries use a tolerance of 16 binary64
machine epsilons scaled to the coordinate or radius calculation.
Voxelisation samples points directly. Thin conductors or narrow slots
can disappear, and a staircase can change connectivity. Inspect the
actual mask and refine h with fixed physical dimensions.

## Import a closed STL surface

`stl(data,{scale,offset})` accepts ASCII text, an ArrayBuffer or a byte
view such as the result of Node's `readFile`. STL carries no reliable
length unit. Set `scale: 0.001` for millimetres. The default scale is 1.
The optional metre offset is added after scaling. Paint its return value
as any other solid.

Binary input uses a little-endian facet count and 50 bytes per facet.
An exact length check handles binary headers beginning with “solid”.
Use a single solid block for ASCII. The reader welds identical vertices
and rejects duplicate or degenerate facets and edges lacking exactly two
incident triangles. Normals and vertex winding do not set the interior.
A spatial tree selects candidate triangles for each x scan line. The
projected edge rule assigns a shared diagonal once. Crossing parity
handles disconnected bodies and nested cavities.

Supply non-self-intersecting, watertight surfaces. The importer does
not repair near-matching seams, detect all nonmanifold vertices or
certify surface validity. An odd crossing count throws. Separate
overlapping parts into separate solids and combine by union.

## PCB stacks

`pcb({origin, size, pixels, layers, vias})` returns ordered objects for
`voxelise`. Use positive board dimensions [width,height] and an optional
lower corner (default origin). Layers run bottom to top with positive
`thickness` and material properties. Each covers the whole board unless
it has one of these patterns.

- `mask` is a binary x-contiguous Uint8Array with shape `pixels` [nx,ny],
  stretching across the full board. A zero leaves the underlying
  background untouched.
- `polygons` is an array of board-local XY outlines. Their union is
  clipped to the board rectangle.

Through vias use local `center` pairs and an outer `radius`. The optional
`drill` radius removes the inner material throughout the stack. This
models finite metal thickness. Specify at least several grid spacings
across every feature of interest.

`boardVolume({board, shape, spacing, pixels, offset})` directly converts
a decoded [PCB workbench](../../labs/radio/web/board/board.js) volume
board. Defaults match its 88 × 72 × 40 grid, 2 mm spacing, 56 × 40
pixels and integer offset [16,16,16]. Here copper is an ideal sheet.
Each pixel clamps its four tangential perimeter edges. The top, reverse,
ground and internal masks use the workbench's layer order. A via clamps
the vertical edges at its node. Tangential dielectric interface values
average the adjacent area fractions. The result includes integer z
`faces`. Source, probe, waveform and boundary configuration remain
separate from the material arrays.

## Checks

Run `node --test tests/geometry.test.mjs`. In Node 24.22.3 binary64
[tests](../../tests/geometry.test.mjs), both ASCII and binary meshes
matched all edge and face masks of two disjoint boxes. An oblique
tetrahedron agreed with its plane inequality at all 8,925 points.
For the modified clipped-patch board, all 760,320 electric coefficients
matched the existing workbench after binary32 rounding. Maximum unrounded
difference was below 1.27 × 10⁻⁸ against a 3 × 10⁻⁸ limit.

For a sphere of radius 0.4 m in a unit cube, average the three electric
sample counts and multiply by h³. Relative errors against 4πR³/3 were
0.594%, 1.025% and 0.129% on 12³, 24³ and 48³ grids. The finest error
must be below 1%. Refinement need not improve the estimate monotonically.

[Lean checks](../../lean/EMKitChecks/Geometry.lean) cover indexing, edge
and face offsets and PCB perimeter addresses. PhyslibElectromagnetism's
`Volume.Geometry` proves midpoint edge voltage for affine fields,
midpoint normal flux for bilinear fields and the energy interpretation
of averaging permittivity for a common tangential field. These statements
leave geometric and field convergence to separate checks.
