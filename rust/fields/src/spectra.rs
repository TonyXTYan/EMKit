use super::{batch, valid, Error, Result, P};
use std::ops::{Add, Mul, Sub};

#[derive(Clone, Copy)]
struct Complex(P, P);
impl Complex {
    fn norm(self) -> P {
        (self.0.sq() + self.1.sq()).sqrt()
    }
    fn ratio(self, d: Self) -> Result<Self> {
        let m = d.0.abs().max(d.1.abs());
        if m.any_le(P::splat(0.)) {
            return Err(Error::Singular);
        }
        let x = d.0 / m;
        let y = d.1 / m;
        let norm = x.sq() + y.sq();
        let u = self.0 / m;
        let v = self.1 / m;
        Ok(Self((u * x + v * y) / norm, (v * x - u * y) / norm))
    }
}
impl Add for Complex {
    type Output = Self;
    fn add(self, r: Self) -> Self {
        Self(self.0 + r.0, self.1 + r.1)
    }
}
impl Sub for Complex {
    type Output = Self;
    fn sub(self, r: Self) -> Self {
        Self(self.0 - r.0, self.1 - r.1)
    }
}
impl Mul for Complex {
    type Output = Self;
    fn mul(self, r: Self) -> Self {
        Self(self.0 * r.0 - self.1 * r.1, self.0 * r.1 + self.1 * r.0)
    }
}

/// Passive scalar relative permittivity for exp(+iωt). Poles are triples
/// [resonance in rad/s, damping in 1/s, strength in 1/s²]. Output re, im.
pub fn permittivity(infinity: f64, poles: &[f64], omega: &[f64], out: &mut [f64]) -> Result {
    if poles.len() % 3 != 0 {
        return Err(Error::Shape);
    }
    valid(poles)?;
    if !(infinity.is_finite() && infinity > 0. && omega.iter().all(|&w| w > 0. && w.is_finite()))
        || poles
            .chunks_exact(3)
            .any(|p| p[0] < 0. || p[1] < 0. || p[2] <= 0.)
    {
        return Err(Error::Domain);
    }
    batch(omega.len(), out, |rows| {
        let w = rows.get(omega, 1, 0);
        let z = P::splat(0.);
        let mut eps = Complex(P::splat(infinity), z);
        for pole in poles.chunks_exact(3) {
            let w0 = P::splat(pole[0]);
            let den = Complex((w0 - w) * (w0 + w), P::splat(pole[1]) * w);
            eps = eps + Complex(P::splat(pole[2]), z).ratio(den)?;
        }
        Ok([eps.0, eps.1])
    })
}

// Matrix batches have shape [block][sample][row-major component].
fn block_size(blocks: &[f64], count: usize, width: usize) -> Result<usize> {
    let size = count.checked_mul(width).ok_or(Error::Shape)?;
    if size == 0 || blocks.is_empty() || blocks.len() % size != 0 {
        return Err(Error::Shape);
    }
    valid(blocks)?;
    Ok(size)
}

/// Cascade complex two-ports in physical order for count independent
/// samples. Each S matrix is [S11,S12,S21,S22] with interleaved re,im.
pub fn cascade(blocks: &[f64], count: usize, out: &mut [f64]) -> Result {
    let size = block_size(blocks, count, 8)?;
    batch::<8>(count, out, |rows| {
        let matrix = |block: &[f64]| -> [Complex; 4] {
            std::array::from_fn(|i| {
                Complex(rows.get(block, 8, 2 * i), rows.get(block, 8, 2 * i + 1))
            })
        };
        let mut s = matrix(&blocks[..size]);
        let one = P::splat(1.);
        for block in blocks[size..].chunks_exact(size) {
            let [a, b, c, d] = s;
            let [e, f, g, h] = matrix(block);
            let p = d * e;
            let den = Complex(one, P::splat(0.)) - p;
            if den.norm().any_le(P::splat(1e-13) * (one + p.norm())) {
                return Err(Error::Singular);
            }
            s = [
                a + (b * e * c).ratio(den)?,
                (b * f).ratio(den)?,
                (g * c).ratio(den)?,
                h + (g * d * f).ratio(den)?,
            ];
        }
        Ok(std::array::from_fn(|j| {
            if j % 2 == 0 {
                s[j / 2].0
            } else {
                s[j / 2].1
            }
        }))
    })
}

/// Half trace of a period's ordered product of real 2 by 2 transfer
/// matrices. Use lossless blocks in one common [E, −iH] basis.
pub fn bloch(blocks: &[f64], count: usize, out: &mut [f64]) -> Result {
    let size = block_size(blocks, count, 4)?;
    batch(count, out, |rows| {
        let one = P::splat(1.);
        let zero = P::splat(0.);
        let mut product = [one, zero, zero, one];
        for block in blocks.chunks_exact(size) {
            let [a, b, c, d] = product;
            let [e, f, g, h] = std::array::from_fn(|i| rows.get(block, 4, i));
            product = [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h];
        }
        Ok([(product[0] + product[3]) * P::splat(0.5)])
    })
}

/// Sturm counts for a real symmetric tridiagonal matrix at several shifts.
/// Replace a pivot of magnitude below 10⁻¹⁰⁰ by a small negative value,
/// matching the JS solver's right-continuous convention at simple roots.
pub fn sturm(diag: &[f64], off: &[f64], shifts: &[f64], out: &mut [f64]) -> Result {
    if diag.is_empty() || diag.len() - 1 != off.len() {
        return Err(Error::Shape);
    }
    valid(diag)?;
    valid(off)?;
    valid(shifts)?;
    let small = P::splat(1e-100);
    batch(shifts.len(), out, |rows| {
        let lambda = rows.get(shifts, 1, 0);
        let mut count = P::splat(0.);
        let mut pivot = P::splat(1.);
        for (i, &a) in diag.iter().enumerate() {
            let mut next = P::splat(a) - lambda;
            if i > 0 {
                next = next - P::splat(off[i - 1].powi(2)) / pivot;
            }
            if !next.lanes().iter().all(|x| x.is_finite()) {
                return Err(Error::Range);
            }
            pivot = (next.abs() - small).if_negative(-small, next);
            count = count + pivot.if_negative(P::splat(1.), P::splat(0.));
        }
        Ok([count])
    })
}
