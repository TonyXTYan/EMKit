# Choose a model and check its units

Start with the quantity you want to measure. Two models can describe
the same experiment at different resolutions, or attach a different
meaning to an amplitude. Read the input units and phase convention of
each module before passing a result to the next one.

## Choose the simplest useful calculation

| Measurement | Start with | When to use more detail |
| --- | --- | --- |
| Reflection from a uniform film | [Multilayer scattering](../js/docs/multilayer.md) | Use [time evolution](../js/docs/fdtd.md) for the transient or [periodic ports](../js/docs/ports.md) for a patterned layer. |
| Diffraction efficiency | [Fourier orders](../js/docs/rcwa.md) | Increase the truncation and compare with [3D geometry](../js/docs/geometry.md) when the material varies in both lateral directions. |
| Angular radiation pattern | [Array and aperture models](../labs/radio/README.md) | Enclose a finite radiator in a [Huygens surface](../js/docs/nearFar.md) when the currents must emerge from the local fields. |
| Second-harmonic yield | [Crystal phase matching](crystals.md) | Use [three-wave mixing](../js/docs/threeWave.md) for pump depletion or [poled pulses](../js/docs/poling.md) for walk-off. |
| Nonlinear pulse broadening | [Envelope propagation](../js/docs/nlse.md) | Resolve the real carrier with [nonlinear Maxwell](../js/docs/nonlinearMaxwell.md) when harmonics matter. |
| Magnetic response | [Hysteresis](../js/docs/hysteresis.md) for a driven magnetic loop | For precessing nuclear spins use [spin echo](nmr.md). A chemical shift is read from a [spectrum](spectrum.md). |

## Units, phases and frames

The [field API](../js/README.md) includes several families of models.

- Volume, material and periodic scattering calculations use SI lengths
  and times. A frequency $f$ in Hz corresponds to angular frequency
  $\omega=2\pi f$ in rad/s. The oscillator parameters and scattering
  frequency arguments use different forms of this quantity.
- For the volume and frequency-domain scattering solvers use
  $\exp(+i\omega t-i\mathbf{k}\cdot\mathbf{r})$. A forward attenuating
  wave has $\operatorname{Im} k_z<0$. The Yee arrays store $Z_0H$ and E
  in V/m, on different edges and faces and half a time step apart.
  Convert back to A/m when using an analytic surface specified in H.
- The travelling optical envelopes use the opposite carrier sign.
  Check the [nonlinear comparisons](../js/docs/nonlinear.md) before
  reusing a complex phase. [Polarisation](polarisation.md) accepts
  angles in degrees. [Crystal](crystals.md) angles are in radians.
- [Relativistic boosts](../js/docs/relativity.md) use SI fields and
  an explicit observer velocity. The [curved-spacetime examples](maxwell.md)
  use geometrised units and signature $(-,+,+,+)$.
- For NMR, distinguish the spectrometer frequency in MHz from an offset
  in Hz, a time in ms and a shift in ppm. The teaching spectra assume
  ideal line lists and rounded parameters.

## Decide what the result supports

1. Verify a limit with a known value. For a lossless matched line,
   reflection vanishes. For a short dipole, peak directivity is 1.5.
2. Track complex amplitudes until the last coherent sum. Converting to
   power first destroys interference information. Account for modal
   admittances when comparing unnormalised electric fields.
3. Check resolution in space, time and frequency independently. Inspect
   the incident reference strength and all outgoing orders before
   interpreting a missing power fraction as heat.
4. Keep a physical zero separate from a rejected calculation. At a
   radiation null the intensity may be zero. Directivity for a completely
   dark source has no normalising power. Index retrieval can reject
   a measured two-port even when its transmission is finite.

Continue with a [worked example](worked-examples.md) or inspect the
[assumptions and verification](physics-checks.md) for a chosen model.
