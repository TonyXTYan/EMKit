//! Pairs of complex values. Each SIMD lane carries one independent problem.
use super::{Error, Result, P};
use std::ops::{Add, Mul, Sub};

#[derive(Clone, Copy)]
pub(crate) struct Complex(pub P, pub P);
impl Complex {
    pub fn norm(self) -> P {
        (self.0.sq() + self.1.sq()).sqrt()
    }
    pub fn ratio(self, d: Self) -> Result<Self> {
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
