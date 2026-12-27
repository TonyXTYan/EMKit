//! Paired effective-medium and transformation-optics evaluations.
use super::{batch, complex::Complex, valid, Error, Result, P};

/// Relative permeability of an RLC split-ring array. All frequency scales
/// in Hz, exp(+iωt). The constitutive model assumes subwavelength cells.
pub fn ring_batch(
    frequencies: &[f64],
    resonance: f64,
    damping: f64,
    filling: f64,
    out: &mut [f64],
) -> Result {
    valid(&[resonance, damping, filling])?;
    if frequencies.is_empty()
        || !frequencies.iter().all(|f| f.is_finite() && *f > 0.)
        || resonance <= 0.
        || damping < 0.
        || filling <= 0.
        || filling >= 1.
    {
        return Err(Error::Domain);
    }
    let a = P::splat(resonance);
    let b = P::splat(damping);
    batch::<2>(frequencies.len(), out, |row| {
        let f = row.get(frequencies, 1, 0);
        let m = f.max(a).max(b);
        let x = f / m;
        let den = Complex((a - f) / m * (a / m + x), b / m * x);
        let z = Complex(P::splat(filling) * x * x, P::splat(0.)).ratio(den)?;
        Ok([P::splat(1.) + z.0, z.1])
    })
}

fn product(a: [P; 9], b: [P; 9], transpose: bool) -> [P; 9] {
    std::array::from_fn(|k| {
        let (i, j) = (k / 3, k % 3);
        let term = |r: usize| a[3 * i + r] * b[if transpose { 3 * j + r } else { 3 * r + j }];
        term(0) + term(1) + term(2)
    })
}

/// Orientation-preserving transformation optics. Each row-major 3×3
/// Jacobian maps virtual to physical coordinates. Push T to J T Jᵀ/det J.
pub fn push_forward(jacobians: &[f64], tensors: &[f64], out: &mut [f64]) -> Result {
    if jacobians.is_empty() || jacobians.len() != tensors.len() || tensors.len() % 9 != 0 {
        return Err(Error::Shape);
    }
    valid(jacobians)?;
    valid(tensors)?;
    batch::<9>(jacobians.len() / 9, out, |row| {
        let mut j: [P; 9] = std::array::from_fn(|k| row.get(jacobians, 9, k));
        let m = j.iter().fold(P::splat(0.), |s, x| s.max(x.abs()));
        if m.any_le(P::splat(0.)) {
            return Err(Error::Singular);
        }
        for x in &mut j {
            *x = *x / m;
        }
        let d = j[0] * (j[4] * j[8] - j[5] * j[7]) - j[1] * (j[3] * j[8] - j[5] * j[6])
            + j[2] * (j[3] * j[7] - j[4] * j[6]);
        if d.any_le(P::splat(64. * f64::EPSILON)) {
            return Err(Error::Singular);
        }
        let t = std::array::from_fn(|k| row.get(tensors, 9, k));
        Ok(product(product(j, t, false), j, true).map(|x| x / d / m))
    })
}
