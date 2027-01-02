// Public calculation modules. See docs/conventions.md for units and phase conventions.

// Optics
export * as polarisation from "./polarisation.js";
export * as crystals from "./crystals.js";
export * as cavity from "./cavity.js";
export * as interferometer from "./interferometer.js";
export * as laser from "./laser.js";

// Fields and materials
export * as maxwell from "./maxwell.js";
export * as flux from "./flux.js";
export * as magnetostatics from "./magnetostatics.js";
export * as materials from "./materials.js";
export * as multilayer from "./multilayer.js";
export * as electrostatics from "./electrostatics.js";
export * as induction from "./induction.js";
export * as fdtd from "./fdtd.js";
export * as relativity from "./relativity.js";
export * as modes from "./modes.js";
export * as beam from "./beam.js";
export * as burst from "./burst.js";
export * as fibre from "./fibre.js";

// Nonlinear models
export * as threeWave from "./threeWave.js";
export * as kerr from "./kerr.js";
export * as nlse from "./nlse.js";
export * as nonlinearMaxwell from "./nonlinearMaxwell.js";
export * as resonator from "./resonator.js";
export * as hysteresis from "./hysteresis.js";

// Metamaterials and spectral methods
export * as effective from "./effective.js";
export * as tensors from "./tensors.js";
export * as sheets from "./sheets.js";
export * as photonic from "./photonic.js";
export * as rcwa from "./rcwa.js";
export * as transformation from "./transformation.js";
export * as modulation from "./modulation.js";
export * as symmetric from "./symmetric.js";
export * as scattering from "./scattering.js";

// Three-dimensional fields
export * as volume from "./volume.js";
export * as geometry from "./geometry.js";
export * as unitCells from "./unitCells.js";
export * as ports from "./ports.js";
export * as nearFar from "./nearFar.js";
export * as inverse from "./inverse.js";

// Optional acceleration
export * as volumeKernels from "./volumeKernels.js";
export * as kernels from "./kernels.js";

// Spectra, spin echo and complex waves
export * as spectrum from "./spectrum.js";
export * as nmr from "./nmr.js";
export * as waves from "./waves.js";
export * as slab from "./slab.js";
export * as metasurface from "./metasurface.js";
export * as poling from "./poling.js";
