# Three-dimensional Yee volume

[volume.js](../volume.js) advances all six field components on a cubic
Yee grid with staggered electric and magnetic material currents. Use SI,
right-handed Cartesian axes, and exp(+iωt − ik·r) for a harmonic wave.
The stored fields are E and h = Z₀H, both in V/m, with c = 299792458 m/s,
ε₀ = 8.8541878128 × 10⁻¹² F/m and Z₀ = 1/(ε₀c).

## Launch a pulse into absorbing ends

```js
import { createVolume } from "./js/volume.js";
const shape = [4, 4, 160];
const N = shape[0]*shape[1]*shape[2];
const initialE = new Float64Array(3*N);
for (let z = 0; z < shape[2]; z++) {
  initialE.fill(Math.exp(-(((z-80)/10)**2)), 16*z, 16*(z+1));
}
const grid = createVolume({
  shape, spacing: 0.02, courant: 0.5,
  boundary: ["periodic", "periodic", "cpml"], pml: 12, initialE
});
let echo = 0;
for (let j = 0; j < 600; j++) {
  grid.step();
  if (j > 180) echo = Math.max(echo, Math.abs(grid.e[16*80]));
}
const b = grid.balance();
console.log(grid.dt, echo, b.stored/b.startEnergy, b.residual/b.startEnergy);
```

Zero initial magnetic field splits the electric Gaussian into counterpropagating
pulses. The late peak at the centre is about 9.15 × 10⁻⁶ V/m.

## Placement, boundaries and sources

`createVolume` takes integer `shape: [nx, ny, nz]` and positive
`spacing` Δ in metres. In every component-major array, index
a N + x + nx (y + ny z) selects component a = 0, 1 or 2 for x, y or z
and N = nx ny nz. In grid units relative to the integer site (x,y,z),

| Field | Sample offset | Time in steps |
| --- | --- | --- |
| Eₓ, Eᵧ, E_z | (½,0,0), (0,½,0), (0,0,½) | n |
| hₓ, hᵧ, h_z | (0,½,½), (½,0,½), (½,½,0) | n−½ |

The live arrays `e` and `h` have 3N binary64 samples each. Supply optional
`initialE` and `initialH` as Float64Arrays in this convention. Initial data
and material arrays are copied. By default the fields start at zero.
`complex: true`, a nonzero Bloch phase or `initialEi` or `initialHi` enables
the imaginary arrays `ei` and `hi`, otherwise null. These two quadratures
evolve as coupled real signals. Real coefficients act on each separately.

`boundary` specifies three pairs of opposite faces in axis order.
Each axis has one of the following closures.

- `"pec"` (default) requires at least two cells. Set tangential E to zero
  at coordinate zero and at the unrepresented upper plane of coordinate
  nₐ. A normal magnetic component on the lower conductor stays fixed.
  Start it at zero for a cavity without trapped flux.
- `"periodic"` allows one or more cells. For `bloch: [φx, φy, φz]`
  in radians, F(i+nₐ) = exp(−iφₐ) F(i), with conjugate phase in reverse.
  Phases default to zero and must vanish on nonperiodic axes. Holding
  φ fixed fixes transverse wave number modulo reciprocal lattice
  vectors. A broadband pulse then spans several incidence angles.
- `"cpml"` adds a convolutional perfectly matched layer on both sides
  of the axis backed by PEC. The integer `pml` width defaults to eight
  cells per face. Require nₐ > 2 pml. Keep sources, scatterers and
  measurement planes in the interior.

An optional `pec` Uint8Array of length 3N sets additional conducting
edges wherever nonzero. The returned mask includes clamped boundary
edges. Treat it and the returned `eps` and `mu` arrays as read-only.

`step()` advances h first, then E, by `dt` seconds. For a soft electric
source add to `e[i]` and optionally `ei[i]` after the step. A kick v
in V/m at a free edge represents impressed current density
−ε₀ ε∞ v/Δt in A/m² over that step. A clamped edge is zeroed before the
next curl. Direct changes do not initialise the auxiliary histories.
Start from a divergence-compatible field if source-free evolution is
desired. The scheme propagates divergence errors and has no charge
projection.

## Materials and staggered updates

`eps` and `mu` specify positive relative high-frequency coefficients,
each a scalar or 3N Float64Array (default one). Diagonal anisotropy
uses values at the corresponding field locations. For negative
frequency-domain responses supply electric and magnetic dispersion
through separate `electric` and `magnetic` arrays of pole records.
Each record uses the [materials](materials.md) convention
`{omega0, gamma, strength, mask}`. The optional 3N Uint8Array `mask`
selects active samples, defaulting to all. Multiple poles may overlap.
Both relative responses have the form

> m(ω) = m∞ + Σ F/(ω₀² − ω² + i γ ω).

Here ω₀ ≥ 0 in rad/s, γ ≥ 0 in s⁻¹ and F > 0 in s⁻². The Drude case
uses ω₀ = 0. Each scaled polarisation p and its one-step increment j
start at zero. Put f = F Δt², w = (ω₀ Δt)², d = γ Δt/2. With field
U = E or h the auxiliary differential equation gives

> (1+d) j′ = (1−d) j + f U − w p, p′ = p + j′.

Electric j is at half times and magnetic j at integer times. At the
start of a step the state is E, pₑ, jₘ at n and h, pₘ, jₑ at n−½.
For unscaled forward and backward nearest-neighbour curls C⁺ and C⁻
and S = `courant` = c Δt/Δ, the order is

1. Advance jₑ from E. Add the current jₘ to pₘ and update
   μ∞ (h′−h) = −S C⁺ E − Σ jₘ.
2. Advance jₘ from h′. Add the new jₑ′ to pₑ and update
   ε∞ (E′−E) = S C⁻ h′ − Σ jₑ′.

Inside CPML the normal difference v of each transverse component is
replaced by v + ψ′ with ψ′ = b ψ + a v. Each differentiated component
has its own memory per axis, including at overlapping faces. Sample
fractional depth r from zero at the interface to one at the outer face,
at integer positions for electric targets and half steps for magnetic
targets. Use σ = −2 log(10⁻⁷) r³/pml, α = 0.04(1−r),
b = exp(−S(σ+α)) and a = σ(b−1)/(σ+α). This is a cubic conductivity
profile with unit stretch factor and a complex frequency shift in
inverse grid transit times. The profile target does not bound discrete
reflection. Increase the width and check convergence for the spectrum,
angles and exterior material in use.

## Time step and work

For each pole family take the largest resonance ωₑ or ωₘ and the
largest local sum of strengths divided by the local high-frequency
coefficient, Bₑ² or Bₘ². Empty pole families contribute zero.
Put G = 2√3 c/(Δ √(min ε∞ min μ∞)). The solver enforces

> 0 < Δt < dtMax = 2/√(G² + Bₑ² + Bₘ² + ωₑ² + ωₘ²).

The default Δt is 80% of this bound. Supply the same `courant` and
spacing when comparing a structure with a reference run. This sufficient
bulk bound can be conservative. Resolve the geometry, material
resonances, wavelengths and decay times separately. CPML and arbitrary
source edits require independent checks.

For the derivation group X = (E,pₑ,jₘ) and Y = (h,pₘ,jₑ), weighting
each field by the square root of its relative coefficient and each p,j
by √(w/f), 1/√f respectively. Drop the zero-weight Drude displacement.
The two increments have the form Y′−Y = −L X + g and
X′−X = Lᵀ Y′ + fₓ. Here L contains the scaled curl and pole couplings.
The squared symbol of a forward curl is bounded by twelve since each
difference has magnitude at most two. The backward curl is its adjoint
with the paired boundary phases. The coupling norms of the five nonzero
blocks of L are bounded by Δt times G, Bₘ, ωₘ, Bₑ, ωₑ. The Frobenius
norm of this small matrix of bounds gives the step restriction above.

`energy()` gives joules, equal to ε₀ Δ³/2 times
‖X‖² + ‖Y‖² − ⟨L X,Y⟩. It is positive for nonzero weighted state when
‖L‖ < 2. A complex run adds the two real quadrature energies. For phase
averaging a peak phasor divide the result by two. Substituting the
updates gives the exact work ⟨Y′+Y,g⟩ + ⟨X′+X,fₓ⟩ in the same units.
`balance()` reports `steps` and the following quantities in joules.

- `stored` and `startEnergy` are the current and initial energy.
- `absorbed` sums the passive oscillator loss d(j′+j)²/f.
- `pmlWork` is net work removed by the derivative corrections. The
  auxiliary CPML memories can temporarily return energy.
- `residual` = stored − startEnergy + absorbed + pmlWork. This includes
  work from manual field edits. Without edits it measures numerical drift.

## Reproducible checks

Run [the tests](../../tests/volume.test.mjs) with `node --test tests/volume.test.mjs`.
The observed bounds below use Node 24.22.3 binary64.

- On a 5 × 7 × 9 Bloch cell set Dₐ = 2 sin(kₐ Δ/2), choose E perpendicular
  to D, 2 sin(Ω/2) = S ‖D‖/√(ε μ) and h = S D × E/[2 μ sin(Ω/2)].
  Applying each spatial and temporal stagger explicitly gives maximum
  field error below 7 × 10⁻¹⁴ V/m at steps 1 and 211 (limit 2 × 10⁻¹²).
- A PEC square of width 0.08 m has a longitudinal electric mode
  sin(πx/L) sin(πy/L) with continuum frequency c√2/(2L). At S = 0.5
  and 8, 16, 32 intervals the relative resonance errors are below
  0.003235, 0.000805 and 0.000201. Improvement must exceed 3.9 per
  doubling and the last error must be below 0.0003.
- For both signs of the spatial axes the Gaussian example tests the
  combined return from two ends. With 8, 12, 16 CPML cells the peak
  late fields on all three axes are below 2.07 × 10⁻⁴, 9.15 × 10⁻⁶ and
  2.90 × 10⁻⁶ V/m. Each improvement must exceed threefold and the last
  peak must be below 3 × 10⁻⁶. In a six-face 18³ run the relative work
  error was below 6.80 × 10⁻¹⁵ (limit 10⁻¹²).
- On a mixed PEC and Bloch grid, 250 steps with masked Drude and Lorentz
  poles dissipated 51.1% of the starting energy. The worst relative
  work error was below 1.52 × 10⁻¹⁵ (limit 10⁻¹²).
- A driven Bloch wave at 1 GHz uses u = k_z/k₀ = 0.9 and simultaneous
  negative real ε and μ. Independently evaluate the two frequency-domain
  material laws and solve ε E − u h = 1, μ h = u E. After 100 periods at
  S = 0.45, with 32, 64, 128 and 256 steps per period, the larger complex
  E or h error is below 0.009587, 0.002402, 0.000601 and 0.000151 V/m.
  Each doubling must improve the error by more than 3.9 and the last
  error must be below 0.0002 V/m.

[Lean checks](../../lean/EMKitChecks/Volume.lean) cover local seam,
current, field-work, memory and standing-wave identities. The numerical
checks exercise the actual grid, boundaries and floating-point arithmetic.
