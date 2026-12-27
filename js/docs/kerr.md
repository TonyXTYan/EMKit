# Kerr phase and four-wave mixing

The [Kerr model](../kerr.js) propagates narrow, copolarised carriers
along +z in a stationary medium. Use exp(i(kz − ωt)), complex envelopes
in √W, powers in W, frequencies in Hz and distance in metres. It treats
an instantaneous, scalar, lossless nonlinearity with a common transverse
overlap. The selected carriers can exchange power in either direction.

## Reverse the energy flow by changing one phase

Run this ES module from the repository root. Each row starts with a 2 W
pump and 1 W shared between the sidebands. Changing the idler phase
from +π/2 to −π/2 changes the final pump power from about 0.593 W to
2.436 W, with 3 W total in each row.

```js
import {fourWave} from '@tonyxtyan/emkit/kerr'

const input = new Float64Array([
  Math.SQRT2, 0, Math.sqrt(0.4), 0, 0,  Math.sqrt(0.6),
  Math.SQRT2, 0, Math.sqrt(0.4), 0, 0, -Math.sqrt(0.6)
])
const run = fourWave({
  input, frequencies: [200e12, 160e12, 240e12], degenerate: true,
  length: 0.5, gamma: 0.75, steps: 1024
})
console.log(run.powers, run.maxError)
```

## Phase without exchange

For a single wave, Δn = n₂ P / area gives Δk = 2π f Δn / c = γ P.
`coefficient({frequency, n2, area})` returns γ in 1/(W m) for signed n₂
in m²/W, positive frequency and positive effective area in m².

- `phase(re, im, factor, offset = 0)` rotates each complex sample in
  place by exp(i(factor |A|² + offset)). Supply equal-length, disjoint,
  nonempty Float64Arrays, factor = γ L in W⁻¹ and offset in radians.
  This is the local self-phase modulation (SPM) step.
- `crossPhase(state, factors, cross = 2)` takes a packed Float64Array of
  independent rows with one [real, imaginary] pair per channel. A
  separate Float64Array `factors` supplies γⱼ L for each channel.
  The function rotates channel j in place by an angle
  γⱼ L (Pⱼ + cross Σₖ≠ⱼ Pₖ). Two permutations give the usual
  copolarised cross-phase modulation (XPM) factor 2. Both operations
  preserve power algebraically and validate the batch before writing.

## Depleted exchange

`fourWave({input, frequencies, length, gamma, mismatch, steps, degenerate,
phaseModulation, mix})` accepts independent packed Float64Array rows.
Use four complex pairs per row in [A, B, C, D] order and four distinct
positive frequencies with fA + fB = fC + fD. Set `gamma` at the reference
frequency f₀ = (fA + fB)/2. The constant n₂ and overlap approximation
gives weights wⱼ = fⱼ/f₀. Supply the **linear** mismatch Δk = kC + kD − kA − kB
in rad/m, default zero. For each field X let H(X) = |X|² plus twice the
power in the other fields. With g = 2γ exp(−i Δk z),

```text
A′ = i wA (γ H(A) A + conj(g B) C D)
B′ = i wB (γ H(B) B + conj(g A) C D)
C′ = i wC (γ H(C) C + g A B conj(D))
D′ = i wD (γ H(D) D + g A B conj(C)).
```

Two distinguishable incident photons give two permutations in g.
With `degenerate: true`, supply three distinct frequencies [fP, fS, fI]
and three complex pairs [P, S, I] per row, with 2 fP = fS + fI and
Δk = kS + kI − 2kP. Now f₀ = fP. The internal substitution A = B = P/√2
gives a factor two on the pump and one on each sideband. The pump's
SPM uses its full power once. For these three physical fields,

```text
P′ = i γ (H(P) P + 2 exp(+i Δk z) conj(P) S I)
S′ = i γ wS (H(S) S + exp(−i Δk z) P² conj(I))
I′ = i γ wI (H(I) I + exp(−i Δk z) P² conj(S)).
```

The default `phaseModulation: true` includes all H terms. Turning it off
isolates coherent exchange for diagnostics. No spontaneous radiation
enters this deterministic model. A dark pair of sidebands stays dark.
Zero γ suppresses all nonlinear effects. Unsupported degeneracies, broken
frequency resonance, invalid rows and unresolved numerical steps throw.
This model omits other generated carriers, tensor effects, Raman response,
walk-off and pulse dispersion. It also omits other resonant quartets
among the retained modes, including extra degenerate mixing channels
that equally spaced carriers can support.

The result contains a fresh `output` matching the input layout, `powers`
in channel order, the actual `steps` and `maxError`. Twice the real part
of each derivative times its conjugate field gives the same exchange
rate up to sign and frequency weight. Thus

```text
ΔPA / wA = ΔPB / wB = −ΔPC / wC = −ΔPD / wD
ΔPpump / 2 = −ΔPsignal / wS = −ΔPidler / wI .
```

The diagnostic compares the first term to each other term with
denominators cleared, and also measures total power change. It reports
the largest absolute residual divided by the incident row power over
the batch. An all-zero row contributes zero.

## Integration and checks

The positive integer `steps` defaults to 128. With peak incident row power
T, the solver shortens h as needed for 2 |γ| T h ≤ 0.04 and |Δk| h ≤ 0.2.
It alternates a phase half-step, an implicit midpoint exchange and
another phase half-step. The integrated coupling p + iq equals
h g(zmid) sinc(Δk h/2), with sinc(x) = sin(x)/x.

`mix4(state, weights, p, q)` mutates packed four-channel rows, using a
disjoint Float64Array of four positive weights. Each pair sums to two
within 10⁻¹². With F the exchange-only equations using p + iq in place
of g, start at X and iterate M ← X + F(M)/2 twelve times. A thirteenth
evaluation must change each component by at most 10⁻¹³ times the
largest input quadrature magnitude in that row. Success writes 2M − X.
Failure leaves the batch unchanged. Refine the mesh if this happens.
The `mix` option accepts this signature, including
`createKernels(bytes).mix4` from [kernels.js](../kernels.js).

Run [the tests](../../tests/kerr.test.mjs) with
`node --test tests/kerr.test.mjs`. Independent mpmath 1.3.0 `odefun`
references use the continuous equations above with 36 decimal digits,
Taylor degree 25 and tolerance 10⁻²⁸. The degenerate reference evolves
the three physical fields directly. At Δk = 2 rad/m each doubling
from 128 to 1024 steps reduced maximum quadrature error by a factor
above 3.99. Results below use Node 24.22.3 binary64 arithmetic.

| Quantity | Observed error below | Test limit |
| --- | ---: | ---: |
| Distinct carrier field at 1024 steps, √W | 7.87 × 10⁻⁹ | 1.2 × 10⁻⁸ |
| Degenerate pump field at 1024 steps, √W | 1.07 × 10⁻⁸ | 1.2 × 10⁻⁸ |
| Normalised balance over both mesh scans | 5.60 × 10⁻¹⁵ | 2 × 10⁻¹² |
| Matched phase-sensitive pump exchange at 1024 steps, W | 3.05 × 10⁻⁸ | 5 × 10⁻⁷ |

The final check repeats the example with phase modulation disabled.
Writing u = |P|²/2, the locked sideband phases yield
u′ = ∓4 γ √(wS wI) u (1.5 − u), with u(0) = 1. Comparing both signs
to the logistic solution tests the direction and scale of depletion.

The Node tests read the [stored quadratures](../../tests/reference/nonlinear.json).
To verify them independently, install `mpmath==1.3.0` in a Python
environment and run `python3 oracle/nonlinear/generate.py --check` from
the repository root. Omit `--check` to regenerate the file.

[EMKit's Lean checks](../../lean/EMKitChecks/Kerr.lean) cover ideal
rotations, the exchange signs of a solved midpoint and the split pump
scaling. PhyslibElectromagnetism proves the continuous phase derivative,
power balances and degenerate photon factor in `Nonlinear.Kerr`.
These identities leave splitting error and floating-point accuracy
to convergence tests.
