//! Local nonlinear material responses in SI. The electric law is
//! instantaneous. The magnetic relays retain their state between calls.
use super::{batch, valid, Error, Result, P};

#[inline]
fn inverse(d: P, eps: P, chi: P, beta: P) -> Result<P> {
    let zero = P::splat(0.);
    let one = P::splat(1.);
    let half = P::splat(0.5);
    let linear = d / eps;
    if linear.lanes().iter().any(|v| !v.is_finite()) {
        return Err(Error::Range);
    }
    // In the far tails of a pulse |d|/eps can be subnormal or round to
    // zero. There chi * E² / eps is below binary64 relative resolution.
    // Keep the direct quotient also for a linear neighbour of a nonlinear
    // lane. Multiplying it by eps again can round to infinity near MAX.
    let chi = (linear.abs() - P::splat(f64::MIN_POSITIVE)).if_negative(zero, chi);
    if chi.lanes() == [0., 0.] {
        return Ok(linear);
    }
    let active = -chi;
    let beta = active.if_negative(beta, zero);
    let target = active.if_negative(d.abs(), zero);
    let mut x = active.if_negative(linear.abs(), zero);
    let terms = |v: P| {
        let b = one + beta * v * v;
        (chi * v * v / b, b)
    };
    // Monotonicity brackets the positive root between 0 and |d|/eps.
    // Bring the upper bound within a factor of two even in a strong field.
    loop {
        let h = half * x;
        let (a, b) = terms(h);
        if b.lanes().iter().any(|x| !x.is_finite()) {
            return Err(Error::Range);
        }
        let r = target - h * (eps + a);
        if !r.lanes().iter().any(|v| *v < 0.) {
            break;
        }
        x = r.if_negative(h, x);
    }
    let mut lo = zero;
    let mut hi = x;
    let tol = P::splat(8. * f64::EPSILON) * target;
    for _ in 0..64 {
        let (a, b) = terms(x);
        let err = x * (eps + a) - target;
        if b.lanes()
            .iter()
            .chain(err.lanes().iter())
            .any(|t| !t.is_finite())
        {
            return Err(Error::Range);
        }
        let update = tol - err.abs();
        if !update.lanes().iter().any(|v| *v < 0.) {
            return Ok(active.if_negative(d.if_negative(-x, x), linear));
        }
        lo = err.if_negative(x, lo);
        hi = err.if_negative(hi, x);
        let trial = x - err / (eps + a * (one + P::splat(2.) / b));
        let inside = (lo - trial).max(trial - hi);
        let next = inside.if_negative(trial, lo + half * (hi - lo));
        // A converged lane must stay fixed while its partner iterates.
        x = update.if_negative(next, x);
    }
    Err(Error::Convergence)
}

/// Invert D/ε₀ = E (ε + χ₃ E²/(1 + β E²)) for a passive instantaneous
/// Kerr or saturating dielectric. D/ε₀ and E are in V/m. χ₃ and β are
/// in m²/V². Each input holds one value per electric node.
pub fn invert_d(d: &[f64], eps: &[f64], chi3: &[f64], beta: &[f64], out: &mut [f64]) -> Result {
    if d.is_empty() || [eps, chi3, beta].iter().any(|a| a.len() != d.len()) {
        return Err(Error::Shape);
    }
    valid(d)?;
    if !eps.iter().all(|&x| x.is_finite() && x > 0.)
        || !chi3.iter().chain(beta).all(|&x| x.is_finite() && x >= 0.)
    {
        return Err(Error::Domain);
    }
    batch::<1>(d.len(), out, |r| {
        let get = |a: &[f64]| r.get(a, 1, 0);
        Ok([inverse(get(d), get(eps), get(chi3), get(beta))?])
    })
}

/// Sweep one field history over a population of independent rectangular
/// magnetic relays with signed state ±1. Each output row stores Σ wᵢ sᵢ
/// in A/m and Σ wᵢ(upᵢ−downᵢ) over switches in (A/m)². Multiply the latter
/// by μ₀ for dissipated energy density. Thresholds include equality.
pub fn relay_sweep(
    down: &[f64],
    up: &[f64],
    weights: &[f64],
    state: &mut [f64],
    fields: &[f64],
    out: &mut [f64],
) -> Result {
    let n = state.len();
    if n == 0
        || fields.is_empty()
        || [down, up, weights].iter().any(|a| a.len() != n)
        || fields.len().checked_mul(2) != Some(out.len())
    {
        return Err(Error::Shape);
    }
    valid(fields)?;
    for i in 0..n {
        if !(down[i].is_finite()
            && up[i].is_finite()
            && down[i] < up[i]
            && weights[i] > 0.
            && weights[i].is_finite()
            && state[i].abs() == 1.)
        {
            return Err(Error::Domain);
        }
    }
    let one = P::splat(1.);
    for (row, &h) in out.chunks_exact_mut(2).zip(fields) {
        let field = P::splat(h);
        let mut magnet = P::splat(0.);
        let mut heat = P::splat(0.);
        let mut i = 0;
        while i + 1 < n {
            let low = P::load(down, i);
            let high = P::load(up, i);
            let w = P::load(weights, i);
            let old = P::load(state, i);
            let new = (low - field).if_negative((field - high).if_negative(old, one), -one);
            new.store(state, i);
            magnet = magnet + w * new;
            heat = heat + (old * new).if_negative(w * (high - low), P::splat(0.));
            i += 2;
        }
        let [a, b] = magnet.lanes();
        let [c, d] = heat.lanes();
        row[0] = a + b;
        row[1] = c + d;
        if i < n {
            let old = state[i];
            state[i] = if h >= up[i] {
                1.
            } else if h <= down[i] {
                -1.
            } else {
                old
            };
            row[0] += weights[i] * state[i];
            if old != state[i] {
                row[1] += weights[i] * (up[i] - down[i]);
            }
        }
    }
    valid(out)
}
