# External tools and comparison cases

[Survey overview](README.md) · [The other kits](siblings.md)

The links identify the sources surveyed on 26 December 2026. We inspected example code,
library interfaces and project documentation. We ran the two [comparisons below](#replay-the-comparisons).
The other rows describe capabilities documented by each project. They are candidates for comparison,
with no dependency or code reuse implied.

## Choose a reference by the question

| Question | Reference | Useful comparison and limit |
| --- | --- | --- |
| What is the field of a permanent magnet or a prescribed current? | [Magpylib][mag], including the [current loop][circle] | Analytical magnetostatics with vector outputs. Compare signed components, not just the norm. Distinguish H in A/m from B in tesla. The ideal filament has a singularity. |
| How does a test particle move? | [PlasmaPy's Boris and relativistic Boris integrators][boris] | Compare velocity rotation in a uniform B field and acceleration in a pure E field. Match the staggering of positions and velocities first. A bounded speed error can hide an accumulating phase error. |
| What if the particles also change the fields? | [WarpX][warpx] | Electrostatic and electromagnetic particle-in-cell calculations, including mesh refinement and boosted frames. This adds charge deposition and field interpolation. A test in prescribed fields skips those operations. |
| What reflects from an interface or a stack? | [tmm][tmm] and [its tests][tmmtests] | Fresnel amplitudes, coherent stacks and incoherent layers. Check incident and reflected bases, transmitted power and absorption separately. A real refractive index alone need not determine impedance when permeabilities differ. |
| How does a beam form an image? | [Prysm][prysm] and [Ray Optics][ray] | The first includes diffraction, pupils and detectors. The second offers an interactive 2D geometrical construction. A ray diagram alone cannot validate interference fringes. |
| How should a pulse propagate on a grid? | [Meep's plane-wave test][meepcase], [Meep][meep], [fdtd][fdtd] and [openEMS][openems] | Compare the complex field at two probes, phase velocity and spurious reflections. Meep covers dispersive media and absorbing layers. The Python fdtd package exposes a small grid API. openEMS includes near-to-far transforms. Check convergence as the mesh and time step shrink together. |
| What modes can a periodic medium support? | [MPB][mpb] | A frequency-domain Maxwell eigensolver. Verify the empty-cell dispersion before interpreting a band gap. An eigenfrequency does not give a driven pulse amplitude. |
| Does a finite-element field satisfy tangential data? | [MFEM example 3][mfem] | A manufactured solution for curl curl E + E = f with tangential boundary conditions. Useful for testing conformity and signs. Its positive mass term differs from the time-harmonic scattering operator. |
| Can the problem be expressed on a surface? | [Bempp-cl][bem] and [SCUFF-EM][scuff] | Laplace, Helmholtz and Maxwell boundary operators, and surface-current scattering. Compare a conducting sphere or static capacitor with a closed form before attempting a general mesh. State the radiation condition and how singular integrals are treated. |
| What does a port measure? | [scikit-rf transmission media][rf] and [CircuitJS][circuit] | Compare a terminated line at a specified reference impedance and electrical length. A lumped circuit and a distributed line can have different transient responses. Check the electrical size before switching models. |

## Teaching interfaces

[FieldLab][field] lets a learner move charges on a plane. A useful addition would be to distinguish
a slice of a three-dimensional Coulomb field from the field of infinite parallel lines. Doubling the
distance divides the first magnitude by four and the second by two, from the respective spherical
and cylindrical Gaussian surface areas at fixed charge or charge per unit length.

[The antenna simulator][antenna] displays near fields, interference, phased sources and passive wires.
It documents its normalised amplitudes and approximate wire model. A lab could expose a measured
quantity beside the colours, such as the signed flux through a selected surface. [Ray Optics][ray]
and [CircuitJS][circuit] show how to keep a scene editable while a calculation runs.

The old PhET [Charges and Fields][charges] and [Faraday's Electromagnetic Lab][faraday]
repositories now have maintenance notices. Treat the simulations as teaching precedents.
Check the current source availability and licence before planning any integration.

## Replay the comparisons

Use Python 3.12 in a fresh virtual environment from the repository root. These packages are
only for the [survey script](checks.py). Versions used for the numerical run were NumPy 2.5.5,
SciPy 1.18.1, mpmath 1.3.0, tmm 0.2.0 and Magpylib 6.3.0.

```sh
python -m pip install numpy==2.5.5 scipy==1.18.1 mpmath==1.3.0 tmm==0.2.0 magpylib==6.3.0
python docs/scout/checks.py
```

The script fails for a nonfinite comparison or an absolute discrepancy above 10⁻¹² in the stated
units. That threshold is a regression check for these moderate inputs. It gives no uniform accuracy
guarantee. The reported maxima compare double-precision outputs with references rounded to doubles.

### Reflection at one plane

Take two lossless, homogeneous, nonmagnetic half-spaces with real positive indices. At normal
incidence in a fixed tangential electric basis, continuity gives 1 + r = t and
n₁(1 − r) = n₂ t. Hence r = (n₁ − n₂)/(n₁ + n₂), R = r² and T = (n₂/n₁)t².
The script compares exact rational values with `coh_tmm` at zero angle for both polarisations.
A wavelength of 500 in consistent length units drops out for a single nondispersive interface.

| n₁ → n₂ | r in the fixed basis | R | T |
| --- | ---: | ---: | ---: |
| 1 → 1 | 0 | 0 | 1 |
| 1 → 3/2 | −1/5 | 1/25 | 24/25 |
| 3/2 → 1 | 1/5 | 1/25 | 24/25 |
| 1 → 10 | −9/11 | 81/121 | 40/121 |

Across eight cases and four quantities per case the maximum absolute difference was **2.22 × 10⁻¹⁶**.
The [tmm reflected p basis][tmm] gives the opposite amplitude sign to the s basis at normal incidence.
Express the reflected electric field in a common basis before comparing phases. A test of R alone
misses the difference. The [independent Lean air–glass example][atlas] has the same signs.

### Field of a circular filament

Take a loop of radius 1 m in the xy plane carrying 1 A anticlockwise as viewed from +z.
On the axis the Biot–Savart integral gives H_z = I a² / (2(a² + z²)^(3/2)) for radius a.
Off the axis the script integrates dℓ × (x − x′) / ‖x − x′‖³ with the factor I/(4π) using
60 decimal digits of working precision. Reflection makes H_y zero in the xz plane.

For z = 0, ±1 m on the axis and (x,z) = (0.5,±0.25), (2,0) m off it, the largest
absolute difference from Magpylib across all components was **1.11 × 10⁻¹⁶ A/m**.
At the centre H_z = 0.5 A/m. At (2,0,0) m the axial component reverses sign.
A separate probe at (1,0,0) m returned the zero vector. The [source][circle] explicitly
sets this value on the filament. The physical idealisation is singular there, so we exclude it
from the error measurement and recommend marking it undefined in any future display.

[mag]: https://github.com/magpylib/magpylib/blob/bf78e0e6c90495fb2fbfc6e3e0a96acce12a962c/README.md
[circle]: https://github.com/magpylib/magpylib/blob/bf78e0e6c90495fb2fbfc6e3e0a96acce12a962c/src/magpylib/_src/fields/field_BH_circle.py
[boris]: https://github.com/PlasmaPy/PlasmaPy/blob/7e81897ffe0a8a43c09240ea5369fd24c72caebd/src/plasmapy/simulation/particle_integrators.py
[warpx]: https://github.com/BLAST-WarpX/warpx/blob/c153a093bc93c7a31cf53b9d0885b8ee4f443a64/README.md
[tmm]: https://github.com/sbyrnes321/tmm/blob/9c265c20e2c5f75b5ac46d63ab466665948eb821/tmm_core.py
[tmmtests]: https://github.com/sbyrnes321/tmm/blob/9c265c20e2c5f75b5ac46d63ab466665948eb821/tests.py
[prysm]: https://github.com/brandondube/prysm/blob/5008f47803af6ff69eed474fca049456076e4a7d/README.md
[ray]: https://github.com/ricktu288/ray-optics/blob/79cd50c1d89ae093a65d4b0fc13c5ea4843068e8/README.md
[meepcase]: https://github.com/NanoComp/meep/blob/d3bc29567bcfcdf91e081c31e30ce1c2290a14fc/python/tests/test_planewave_1D.py
[meep]: https://github.com/NanoComp/meep/blob/d3bc29567bcfcdf91e081c31e30ce1c2290a14fc/README.md
[fdtd]: https://github.com/flaport/fdtd/blob/a760cb59e604b403d1f2a13a35b21aa0f89b3a6d/README.md
[openems]: https://github.com/thliebig/openEMS/blob/82ca3653630fe4acad8c23f9cc94a7e8bb3a779e/README.md
[mpb]: https://github.com/NanoComp/mpb/blob/0341b257fac9b806e46f9dcbc1dce5120dd8e560/README.md
[mfem]: https://github.com/mfem/mfem/blob/4cd8e52a89d91f0c869521fe97d214309cd181c1/examples/ex3.cpp
[bem]: https://github.com/bempp/bempp-cl/blob/a1eaaef9f96b9dd3d7c56b076740e06852a6e1c0/README.md
[scuff]: https://github.com/HomerReid/scuff-em/blob/9c6d0cb7695463af803dee8d04cdae939740cdcc/README.md
[rf]: https://github.com/scikit-rf/scikit-rf/blob/57a9e4fde5f1c46c6e1d18fed86e77c64bab73db/skrf/media/media.py
[circuit]: https://github.com/sharpie7/circuitjs1/blob/dd47cf43a1baa91e2d6ae0f5884ccf0f589989bf/README.md
[field]: https://github.com/geoguy404/FieldLab/blob/64c0c4ffeff0dca002bbc12f99b2b4cb2dec7d9a/README.md
[antenna]: https://github.com/rotemTsafrir/antenna_sim/blob/4249e348fd353eb1f274bb718aca57dc6df1a725/README.md
[charges]: https://github.com/phetsims/charges-and-fields/blob/434de86bb7ceb2034e0dd871ab05ed9cef7a02d8/README.md
[faraday]: https://github.com/phetsims/faradays-electromagnetic-lab/blob/63727846a29a0457920efc0433d804890dcf79d1/README.md
[atlas]: https://github.com/sherrylixuecheng/atlas-coelestis/blob/6960ba25e98c41bb3cc3f0c26fa5bdd84070beb9/CoelestisTest/Electromagnetism/Fresnel.lean#L46-L65
