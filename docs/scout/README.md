# What could EMKit add?

Surveyed 26 December 2026. **A promising first lab is a movable Gaussian box.** It would let a learner
change a field or move a boundary, read the signed flux through each face, and compare the sum with
the enclosed charge. The companion [Lean survey](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/21db1136c16c12fb051caf7710f765369ea9be86/scout/README.md)
identifies exactly which parts of this calculation are already formalised. This is a proposal.
Since the survey, [EMKit](../../README.md) has added JavaScript calculations from QMKit and GRKit.
The [first interactive lab](../labs.md) asks players to identify substances by proton NMR.

## What to keep and what to investigate

| Topic | Existing work | Useful next question |
| --- | --- | --- |
| Electrostatics and flux | Physlib proves the [differential laws][maxwell] and supplies a [box divergence theorem][box]. Its [point charge][point] is distributional. FieldLab shows movable charges. | Can a probe distinguish a smooth charge density, an empty box with a nonzero field and a point singularity? |
| Currents and induction | Physlib covers the [infinite wire][wire] and [steady junctions][junction]. [An upstream proposal][coil] treats a loop on its axis. Magpylib supplies off-axis fields. | Compare a direct integral with an analytic field away from the wire. A time-varying current also needs a stated approximation or a retarded model. |
| Charges in fields | QMKit evolves matter with a prescribed vector potential. Newer upstream Lean work has [Lorentz-force identities][particle]. PlasmaPy has Boris integrators. | Can a single signed-rotation example check the force, the orbit and the phase drift separately? Self-consistent particle and field evolution is a larger problem. |
| Moving observers and sources | SRKit gives boosts, units and retarded events. GRKit checks electromagnetic stress in charged metrics. | A uniformly moving point charge could compare transformed fields with a retarded solution. Acceleration and radiation need further inputs. |
| Waves, interfaces and polarisation | QMKit already treats polarisation, dispersion in crystals and nonlinear conversion. [Upstream Fresnel proofs][fresnel] and tmm give reference values. | Which sign does a detector actually see when the reflected basis changes? Use tangential E and signed energy flow. Pass a complex amplitude when subsequent interference needs its phase. |
| Scattering, modes and antennas | [Quantum optics][radiation] uses an abstract radiation model. Meep, MPB, MFEM and boundary-element tools solve distinct field problems. | Pick one analytic comparison before trying a grid. A cavity frequency, an outgoing far field and a transient pulse call for different checks. |
| Circuits and transmission lines | CircuitJS models circuits. scikit-rf models ports and distributed media. | Show when a line's propagation delay becomes visible. Specify reference impedance and load, and separate a reflected voltage from reflected power. |

### Evidence and limits

- [Sibling code and checks](siblings.md) covers SRKit, GRKit and QMKit at pinned public revisions.
  **99 focused tests passed**, comprising 27 SRKit, 10 GRKit and 62 QMKit checks.
  The commands and revisions are recorded there. These were selected tests of existing software.
- [External tools](tools.md) compares 19 projects and teaching resources. The
  [replay script](checks.py) measures eight interface cases and six regular loop observations.
  The largest observed differences were 2.22 × 10⁻¹⁶ for dimensionless interface quantities and
  1.11 × 10⁻¹⁶ A/m for H. It also shows how one library handles the singular wire.
- [The Lean inventory](https://github.com/TonyXTYan/physlib_Electromagnetism/blob/21db1136c16c12fb051caf7710f765369ea9be86/scout/physlib.tsv)
  lists 481 declarations in the shared Physlib revision. Source checks outside that inventory cover
  a wider set of projects. The comparisons here establish neither a universal absence of prior work
  nor an error bound for future EMKit code.

## A first lab with a check on every face

Start with a rectangular box of positive side lengths in right-handed Cartesian coordinates.
Use SI units and outward normals. Let Φ be the integral of E · n over a face, in V m.
Compare the six labelled contributions before their sum. The following are exact reference cases.

| Prescribed field | What should be visible | Independent check |
| --- | --- | --- |
| Uniform E pointing along +x | The two x faces have equal and opposite flux. All four other faces read zero. | Each x face has magnitude Eₓ Δy Δz. Moving the box cannot change either value. |
| E(x) = a(x − x₀), with a in V/m² | Moving the box changes face readings. The net flux at fixed size stays constant. | Subtracting the two x values gives a Δx. Multiplying by the face area gives a times the volume. Each axis contributes the same, so Φ_total = 3a times the volume. Gauss's law gives ρ = 3ε₀a. |
| One point charge, in a later extension | The sum changes when the charge crosses the surface. | Away from the surface, compare the signed solid angles of the faces with q/ε₀ inside and zero outside. Mark the boundary case separately and avoid evaluating at the charge. |

The linear field is a local idealisation. In the first two cases one can also compare numerical
face quadrature with the exact expressions, reverse the signs and translate the box. Near cancellation,
report an absolute residual scaled to the individual face magnitudes. Relative error against a zero sum
is meaningless. An exact real identity in Lean and the measured rounding error belong in separate records.

## Other good starting points

- **Current loop.** Inspect the field above and below the loop and move the probe through the centre.
  It is a compact example of symmetry, superposition and a singular source. The
  [replayed measurement](tools.md#field-of-a-circular-filament) shows why a zero on the wire needs a warning.
- **Reflection.** Compare incident, reflected and transmitted amplitudes with power, and show how
  basis choices affect signs. [Eight checked cases](tools.md#reflection-at-one-plane) give starting values.
  Coordinate with [QMKit's optics work](https://github.com/TonyXTYan/QMKit/issues/159) before adding crystal data.
- **Wave propagation.** A later one-dimensional staggered grid could compare arrival time, numerical
  dispersion and reflected energy with a known travelling solution. State the Courant constraint, the
  staggering of E and H, boundary conditions, mesh refinement and the time window before boundary returns.

## Implementation choices still open

For a browser experiment, the QMKit lab structure separates controls and rendering from the physical
model. For repeated field sampling, SRKit and GRKit demonstrate a Rust core and WebAssembly route.
QMKit also demonstrates the maintenance cost of keeping several implementations in step. Choose a
target after specifying the quantities, required precision, sample count and update rate. A small set
of independent reference cases is useful in every route. The Python used for these comparisons is
only a research tool.

[maxwell]: https://github.com/TonyXTYan/physlib/blob/9e41c325e7102c87ca15c8f293f622672c34a3e3/Physlib/Electromagnetism/ThreeDimension/MaxwellEquations.lean
[box]: https://github.com/TonyXTYan/physlib/blob/9e41c325e7102c87ca15c8f293f622672c34a3e3/PhyslibAlpha/Electromagnetism/BoxChargeConservation.lean
[point]: https://github.com/TonyXTYan/physlib/blob/9e41c325e7102c87ca15c8f293f622672c34a3e3/Physlib/Electromagnetism/PointParticle/ThreeDimension.lean
[wire]: https://github.com/TonyXTYan/physlib/blob/9e41c325e7102c87ca15c8f293f622672c34a3e3/Physlib/Electromagnetism/Current/InfiniteWire.lean
[junction]: https://github.com/TonyXTYan/physlib/blob/9e41c325e7102c87ca15c8f293f622672c34a3e3/PhyslibAlpha/Electromagnetism/TemperedDistributional/WireJunction.lean
[coil]: https://github.com/leanprover-community/physlib/pull/2341
[particle]: https://github.com/leanprover-community/physlib/tree/ccbfb4d5efb0119cb80b36201d0710d432529f3e/PhyslibAlpha/ClassicalMechanics/ChargedParticle
[fresnel]: https://github.com/leanprover-community/physlib/blob/ccbfb4d5efb0119cb80b36201d0710d432529f3e/Physlib/Optics/Interface/Fresnel.lean
[radiation]: https://github.com/TonyXTYan/physlib_QuantumOptics/blob/c905fd1873f514270a8358690cbd97b1ae4a8771/PhyslibQuantumOptics/Scattering/RadiationModel.lean
