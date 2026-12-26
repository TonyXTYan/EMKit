# PCB port sweep

The [port worker](../labs/radio/web/board/port-worker.js) starts a fresh
3D simulation for each sweep. One broadband pulse gives an estimate of
input impedance, reflection and standing wave ratio from 0.5 to 6 GHz.
The carrier selected on the board also gets a radiation calculation.
The live field display can keep running or remain paused.

This is an idealised, one-cell-wide gap on a 2 mm grid. The result includes
the gap's local capacitance and inductance. It assumes perfect metal and
a lossless dielectric. The optional series loss is a lumped resistor at
the feed. It cannot predict dielectric loss, skin effect, connector
parasitics or measured power handling.

## Gap voltage and current

The [port model](../labs/radio/web/board/port.js) uses the same Yee lattice,
material coefficients, [stack](board-stack.md) and absorbing rim as the
interactive solver. The gap runs along +z from the bottom face to the top
face. An occupied via moves it to the nearest unblocked node. A warning
identifies open contacts and gaps that pass through inner copper. An open
contact means the model drives a short impressed current element. The
2D line source has no finite gap voltage and does not support this sweep.

The drive is a Thévenin source with real reference resistance R₀ and
optional extra series loss Rₛ. Its open-circuit voltage is the derivative
of a Gaussian, −u exp((1 − u²)/2) V, where u = 2π (3.25 GHz) t − 6.
The magnitude spectrum peaks at 3.25 GHz. The pulse has negligible initial
amplitude and zero integral over the full time axis.

For cell pitch Δ, the signed voltage drop is V = Δ Σ E_z along the gap.
A positive source current I supplies energy to this voltage. The source
current density in Ampère's law points along −z with magnitude I/Δ².
Multiplying by Δt/ε on each edge gives the correction to the source-free
Yee update E_free.

> E_z,new = E_z,free + η₀ a_z I / Δ
>
> a_z = c Δt / (Δ εᵣ,edge), with vacuum impedance η₀ ≈ 376.73 Ω

The same I flows through all gap edges. With K = η₀ Σ a_z in ohms,
V_new = V_free + K I. The resistors see the midpoint voltage
V_mid = (V_old + V_new)/2. Solving the circuit at t = (n − ½) Δt gives

> I = [V_source − (V_old + V_free)/2] / [R₀ + Rₛ + K/2].

The worker records I and the midpoint voltage reconstructed from the
corrected field. All field storage is binary32. Port arithmetic, spectral
sums and the angular projection use binary64.

## Frequency response and gain

With the exp(+iωt) convention the code sums each channel against
exp(−iωt) at its own time. The last 20% of the record fades with a
half-cosine window. The chart samples every 50 MHz and includes the exact
carrier for imported boards. Frequency resolution is limited by the
observation time. At 1,152 steps, 1/(N Δt) is about 237 MHz. Closely
spaced chart points do not resolve features narrower than that scale.

For complex voltage V and current I at the bare gap, define

> Z_gap = V/I, Z_in = Z_gap + Rₛ
>
> Γ = (Z_in − R₀)/(Z_in + R₀)
>
> S₁₁ in dB = 20 log₁₀ |Γ|
>
> VSWR = (1 + |Γ|)/(1 − |Γ|).

The code leaves gaps when current is unresolved or the finite record gives
negative bare resistance. A perfect match has S₁₁ = −∞ dB and VSWR = 1.
A pure reactance has |Γ| = 1 and infinite VSWR. With zero accepted power
efficiency is undefined.

In a steady state, the only sink of accepted power in the ideal bare board
is radiation. The estimate uses R_rad = Re Z_gap. For linear peak
directivity D from the [near-to-far transform](board-far-checks.md),

> η_rad = R_rad / (R_rad + Rₛ)
>
> G = D η_rad
>
> G_realised = G (1 − |Γ|²).

At the selected frequency a separate check integrates
Re(E × conj(H)) through the closed air box, with the same pulse and
time window and the Yee half-step correction. The integral divided by
Re(V conj(I)) should approach unity
when the record captures the response. Common spectral scales and the
factor of ½ cancel. If that ratio is missing or differs from one by more
than 0.25, the model withholds the selected efficiency and gains. This is a
warning threshold, not an error bound. Other bins have no flux check.
Transient previews omit the radiation projection. Large VSWR, low-frequency
reactance and long-lived resonances require particular care.

## Independent checks

Run `node --test tests/board-port.test.mjs`. The [tests](../tests/board-port.test.mjs)
use known complex loads, blocked feeds and a one-cell vertical gap in air
with 2 Ω series loss. A uniform Hertzian element of length Δ has
R_rad ≈ 80π²(Δ/λ)² and D = 1.5. With Node 24.22.3 and Wasm SIMD at 5.8 GHz,
640 steps gave 1.17464 Ω against 1.18213 Ω, D = 1.51939 and a flux ratio
of 0.99968. The test allows 4% relative error in resistance and 0.04
absolute error in D and the flux ratio. The loss model gave η_rad = 0.3700.
A 256-step spiral run returned a flux ratio of 0.0175 and correctly
withheld gain.

Run `EMKIT_PORT_STUDY=1 node --test tests/board-port.test.mjs` for longer
records. The default pair at 3.5 GHz gave 3.74 − j20.33 Ω at 1,152 steps
and 3.84 − j20.05 Ω at 4,608 steps. The clipped patch at 2.45 GHz had an
unresolved bin at 1,152 steps and a flux ratio of about 1.07 at 4,608.
The spiral at 1.2 GHz still failed the flux check at 4,608 steps.
This sensitivity depends on geometry. Even a stable number can be biased
by the finite grid and absorbing layer. For example the air-gap resistance
at 0.5 GHz in a 1,152-step run was 0.53 Ω against the Hertzian estimate
of 0.0088 Ω. Do not infer precise radiation resistance at the low end of
this band.
