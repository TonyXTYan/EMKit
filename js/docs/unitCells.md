# Split rings, wires and perforated films

[unitCells.js](../unitCells.js) draws periodic samples directly on the
[3D Yee lattice](volume.md). Use SI lengths and a right-handed frame.
The sample normal is +z. The x and y pitch are fixed by the simulation
shape and spacing. The generators construct PEC masks and dielectric
coefficients without imposing a fitted resonance or effective index.

## Inspect a cell before exciting it

Run this ES module from the repository root. The 3.2 mm square period
contains a split ring in the xz plane. The open side faces +z. For a
wave travelling along +z with electric field along x, the magnetic field
along y threads the loop. The electric field can also couple to the gap.

```js
import {splitRing, wire, fishnet} from '@tonyxtyan/emkit/unitCells'
import {createVolume} from '@tonyxtyan/emkit/volume'

const grid = {shape: [32, 32, 80], spacing: 1e-4}
const ring = splitRing({
  ...grid, outerRadius: 1e-3, width: 3e-4, gap: 4e-4, thickness: 2e-4
})
const rod = wire({...grid, radius: 2e-4})
const films = fishnet({
  ...grid, thickness: 2e-4, separation: 4e-4, eps: 2.25,
  aperture: [2e-3, 1.2e-3]
})
for (const {faces, pecEdges, featureCells} of [ring, rod, films]) {
  console.log({faces, pecEdges, featureCells})
}
const domain = createVolume({
  ...ring, boundary: ['periodic', 'periodic', 'cpml'], pml: 8
})
console.log(domain.dt)
```

| Design | Enclosing z planes | Blocked x, y, z edges | Smallest feature in cells |
| --- | --- | --- | ---: |
| Ring | 30, 50 | 292, 312, 292 | 2 |
| Wire | 38, 42 | 416, 384, 384 | 4 |
| Fishnet | 36, 44 | 3136, 3136, 3136 | 2 |

## Geometry controls

Every generator accepts `shape` [nx,ny,nz], `spacing` h, and an optional
physical `center` [x,y,z] within the grid. Default is the grid centre.
Features wrap through lateral boundaries and must stay within the z
extent. Set the solver's periodic boundaries explicitly. The material
itself repeats without phase. A Bloch phase applies to the fields.

- `splitRing` subtracts a concentric cylinder of radius outerRadius − width
  and a straight slot from a cylindrical plate of axial `thickness`.
  The `normal` defaults to y. The opening lies along the positive
  `gapAxis`, default z or, for a z-normal plate, x. The `gap` is the
  transverse slot width. It must be less than the inner diameter.
  An adjacent ring may not touch the plate.
- `wire` spans the whole period along `axis` x or y, default x. Its
  circular section has the specified `radius`. The centre coordinate
  along the wire is immaterial. Compare fields parallel and perpendicular
  to the wire to distinguish directional responses.
- `fishnet` places two PEC films of individual `thickness` around a
  continuous dielectric spacer of thickness `separation` with positive
  relative permittivity `eps`. Each film has the same rectangular hole
  of dimensions `aperture` [wx,wy] in x and y. Only the metal is
  perforated. The spacer fills the entire period.

Each result includes `shape`, `spacing`, `eps`, `mu` and `pec` for
`createVolume`, plus the following geometry information.

- `faces` gives integer lower and upper reference planes enclosing the
  sample, rounded outwards. The corresponding physical positions are
  faces[j] h. Leave air for the excitation and probes before each
  absorbing layer. A curved surface can touch a reference plane.
- `objects` gives the original ordered solids for
  [voxelise](geometry.md). For a composite, concatenate the object
  arrays and pass `periodic: [true,true,false]` when painting again.
  Later objects replace earlier material at overlaps. Place isolated
  components far enough apart to avoid unintended PEC contacts.
- `pecEdges` counts each component's constrained samples. The array
  order is x, y, z. `featureCells` is the smallest nominal thickness,
  width, aperture, gap or inter-cell clearance divided by h, as
  applicable. A completely missed conductor throws.

Two cells across a feature permit a coarse geometry check. Even a
nonempty mask may have a closed slot or a disconnected film. Inspect
the edges and compare progressively finer meshes at fixed physical
size. PEC omits conductor loss and skin depth. A single cell repeated
indefinitely does not model finite-array edges. A resonance alone
cannot identify a negative-index band.

## Reference planes for a centred fishnet

The geometric `faces` remain [36,44] in the example. The two metal films
span [36,38) and [42,44) in cell units. Tangential electric fields lie
on integer z planes, so Ex and Ey see metal on planes 36, 37, 42 and 43.
Their sampled centre is **39.5**, half a cell below the geometric centre
40. Ez lies on half-integer planes and its sampled centre is 40.

For normal incidence with tangential E, using the geometric planes can
produce different left and right complex reflection coefficients even
for a centred design. Moving a reflection reference plane through air
changes the round-trip phase. To compare the two sides of these aligned
films, pass `faces: films.faces.map(z => z - 0.5)` to
[`runCell`](../ports.js) alongside `volume: films`. This keeps the slab
thickness fixed and centres the reference planes on the tangential
samples. Keep the probe planes at integer grid positions and leave room
for the shifted reference planes in the air regions.

Apply this correction only after inspecting the sampled layers. Oblique
incidence, curved metal, nonaligned dimensions and normal electric
components can have different offsets. A reference shift cannot repair
an unresolved film or aperture. Compare both reflection phase and power
as h decreases at fixed physical dimensions.

## Quantitative checks

Run `node --test tests/unitCells.test.mjs`. The
[tests](../../tests/unitCells.test.mjs) check current paths at the
periodic seam, the ring opening and opposite bridge, axis permutation,
a shifted aperture and a nonzero magnetic initial condition in the 3D
solver. All constrained electric edges remained exactly zero after three
steps. For the aligned films in the example, each component has
2 × 2 × (32² − 20 × 12) = 3136 metal samples and 4 × 32² = 4096
dielectric samples.

A wire of radius R spanning nx samples has continuum cross-section
πR². Estimate it as pecEdges[j] h²/nx for each component. With R = 3 mm,
Node 24.22.3 binary64 calculations gave these maximum relative errors
over the three components.

| Cells per radius | 3 | 6 | 12 | 24 |
| --- | ---: | ---: | ---: | ---: |
| Relative error | 8.04% | 4.51% | 2.52% | 0.915% |

The finest area error must be below 1%. This is a geometry test.
Scattering convergence depends on the excited modes and material model.

[Lean checks](../../lean/EMKitChecks/UnitCells.lean) cover periodic
indices, aligned aperture counts and the opposite bridge. In
PhyslibElectromagnetism, `Volume.UnitCells` proves the wire volume
fraction and fishnet volume partition. For an ideal thin ring of radius R
with a missing arc of half-angle α and a straight return chord, uniform
current I gives a y-directed dipole moment
I R² (π − α + sin α cos α) in A m². This continuous reference assumes
a prescribed return path across the gap. In the field solver the gap
remains open and the induced fields determine its displacement current.
