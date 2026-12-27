//! Local midpoint steps for coherent, depleted frequency conversion.
//! Mode amplitudes are power-normalised (√W), not photon-flux-normalised.
//! Inputs are packed real/imaginary pairs, one row per independent system.
use super::{complex::Complex as Z, valid, Error, Result, Rows, P};

impl Z {
    fn conj(self) -> Self {
        Self(self.0, -self.1)
    }
    fn add_i(self, a: Self, w: P) -> Self {
        Self(self.0 - w * a.1, self.1 + w * a.0)
    }
    fn max_abs(self) -> P {
        self.0.abs().max(self.1.abs())
    }
}

/// A+B↔C. The weight is f_A/f_C, with f_C=f_A+f_B. The complex coupling
/// includes spatial step and mismatch phase in units W⁻¹ᐟ².
pub fn mix3(state: &mut [f64], weight: f64, coupling: [f64; 2]) -> Result {
    if !(weight > 0. && weight < 1.) {
        return Err(Error::Domain);
    }
    mix::<3>(state, [weight, 1. - weight, 1.], coupling)
}

/// A+B↔C+D. Each weight is the optical frequency divided by the mean of
/// f_A and f_B. The complex coupling includes step and degeneracy factor
/// in W⁻¹. Self- and cross-phase shifts are applied separately.
pub fn mix4(state: &mut [f64], weights: [f64; 4], coupling: [f64; 2]) -> Result {
    if !weights.iter().all(|&w| w > 0. && w.is_finite())
        || (weights[0] + weights[1] - 2.).abs() > 1e-12
        || (weights[2] + weights[3] - 2.).abs() > 1e-12
    {
        return Err(Error::Domain);
    }
    mix::<4>(state, weights, coupling)
}

fn mix<const N: usize>(state: &mut [f64], weights: [f64; N], coupling: [f64; 2]) -> Result {
    let width = 2 * N;
    if state.is_empty() || state.len() % width != 0 {
        return Err(Error::Shape);
    }
    valid(state)?;
    valid(&coupling)?;
    let n = state.len() / width;
    let p = Z(P::splat(coupling[0]), P::splat(coupling[1]));
    let w = weights.map(|v| P::splat(v * 0.5));
    for i in (0..n).step_by(2) {
        let rows = Rows(i, (i + 1).min(n - 1));
        let x: [Z; N] = std::array::from_fn(|j| {
            Z(
                rows.get(state, width, 2 * j),
                rows.get(state, width, 2 * j + 1),
            )
        });
        // Conjugating the coupling on the low-frequency side ensures that
        // swapping the sign of the mismatch reverses its relative phase.
        let next = |m: [Z; N]| {
            let t = p.conj() * m[2];
            let u = p * (m[0] * m[1]);
            let mut v = x;
            if N == 3 {
                v[0] = x[0].add_i(t * m[1].conj(), w[0]);
                v[1] = x[1].add_i(t * m[0].conj(), w[1]);
                v[2] = x[2].add_i(u, w[2]);
            } else {
                let t = p.conj() * (m[2] * m[3]);
                v[0] = x[0].add_i(t * m[1].conj(), w[0]);
                v[1] = x[1].add_i(t * m[0].conj(), w[1]);
                v[2] = x[2].add_i(u * m[3].conj(), w[2]);
                v[3] = x[3].add_i(u * m[2].conj(), w[3]);
            }
            v
        };
        let mut m = x;
        for _ in 0..12 {
            m = next(m);
        }
        let check = next(m);
        let mut residual = P::splat(0.);
        let mut magnitude = P::splat(0.);
        for j in 0..N {
            residual = residual.max((check[j] - m[j]).max_abs());
            magnitude = magnitude.max(x[j].max_abs());
        }
        for (r, scale) in residual.lanes().into_iter().zip(magnitude.lanes()) {
            if !r.is_finite() || r > 1e-13 * scale {
                return Err(Error::Convergence);
            }
        }
        for j in 0..N {
            let out = m[j] + m[j] - x[j];
            for (k, component) in [out.0, out.1].into_iter().enumerate() {
                let [a, b] = component.lanes();
                state[rows.0 * width + 2 * j + k] = a;
                state[rows.1 * width + 2 * j + k] = b;
            }
        }
    }
    valid(state)
}
