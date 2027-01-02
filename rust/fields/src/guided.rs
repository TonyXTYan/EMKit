//! Guided waves, as a second way to the numbers of js/modes.js and js/fibre.js. It is not in the Wasm module: each is a
//! few operations, and a call across would take longer. A hollow guide goes by the angle at which its plane waves bounce.
use super::{Error, Result, C};
use std::f64::consts::PI;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Travel {
    /// In Hz.
    pub cutoff: f64,
    /// Phase constant above cutoff and decay below it, both in inverse metres.
    pub wavenumber: f64,
    pub travels: bool,
    /// Against the speed of light in the filling, 0 below cutoff.
    pub group: f64,
}

/// A mode with m and n half waves across a width and a height in metres, in a filling of relative permittivity `fill`.
pub fn hollow(
    width: f64,
    height: f64,
    fill: f64,
    m: u32,
    n: u32,
    frequency: f64,
) -> Result<Travel> {
    let sizes = [width, height, fill, frequency];
    if !sizes.iter().all(|v| v.is_finite() && *v > 0.) || m + n == 0 {
        return Err(Error::Domain);
    }
    let v = C / fill.sqrt();
    let cutoff = v * (f64::from(m) / (2. * width)).hypot(f64::from(n) / (2. * height));
    let k = 2. * PI * frequency / v;
    let ratio = cutoff / frequency;
    Ok(if ratio < 1. {
        // Two plane waves that meet the axis at this angle make the pattern across the guide.
        let angle = ratio.asin();
        Travel {
            cutoff,
            wavenumber: k * angle.cos(),
            travels: true,
            group: angle.cos(),
        }
    } else {
        Travel {
            cutoff,
            wavenumber: k * ratio.acosh().sinh(),
            travels: false,
            group: 0.,
        }
    })
}

/// Bessel's J of whole order as the mean of cos(nθ − x sin θ) round a circle, exact to rounding once there are enough points.
fn bessel_j(n: i32, x: f64) -> f64 {
    let points = 64 + 4 * (x.abs() as usize + n.unsigned_abs() as usize);
    (0..points)
        .map(|i| {
            let t = 2. * PI * i as f64 / points as f64;
            (f64::from(n) * t - x * t.sin()).cos()
        })
        .sum::<f64>()
        / points as f64
}
/// exp(x)Kₙ(x) as ∫exp(−x(cosh t − 1))cosh(nt)dt.
fn bessel_k(n: i32, x: f64) -> f64 {
    let h = 0.1_f64.min(0.4 / x.sqrt());
    let mut sum = 0.5;
    for i in 1.. {
        let t = h * f64::from(i);
        let part = (-x * (t.cosh() - 1.)).exp() * (f64::from(n) * t).cosh();
        sum += part;
        if part < 1e-18 * sum {
            break;
        }
    }
    sum * h
}

/// The m-th pattern LP_lm of a step-index fibre of normalised frequency V: its u, and b = 1 − (u/V)².
/// It walks up in u until the field and its slope join at the edge of the core, and counts the joins.
pub fn linear(l: i32, m: u32, v: f64) -> Result<(f64, f64)> {
    if l < 0 || m == 0 || !(v.is_finite() && v > 0. && v <= 60.) {
        return Err(Error::Domain);
    }
    // ψ′/ψ inside less that outside, times ψ: u J′ₗ(u) Kₗ(w) − w K′ₗ(w) Jₗ(u).
    let join = |u: f64| {
        let w = ((v - u) * (v + u)).sqrt();
        let inner = u * (bessel_j(l - 1, u) - bessel_j(l + 1, u)) / 2.;
        let outer = -w * (bessel_k(l - 1, w) + bessel_k(l + 1, w)) / 2.;
        inner * bessel_k(l, w) - outer * bessel_j(l, u)
    };
    let steps = (v * 40.).ceil().max(200.);
    // Every pattern with l lines through the middle has u above l.
    let (low, high) = (f64::from(l).max(1e-6 * v), v * (1. - 1e-12));
    if low >= high {
        return Err(Error::Domain);
    }
    let at = |i: f64| low + (high - low) * i / steps;
    let mut found = 0;
    let mut i = 0.;
    while i < steps {
        let (mut a, mut b) = (at(i), at(i + 1.));
        let mut left = join(a);
        if left * join(b) < 0. {
            found += 1;
            if found == m {
                while b - a > 4e-16 * b {
                    let c = (a + b) / 2.;
                    if c <= a || c >= b {
                        break;
                    }
                    let value = join(c);
                    if value * left > 0. {
                        (a, left) = (c, value);
                    } else {
                        b = c;
                    }
                }
                let u = (a + b) / 2.;
                return Ok((u, 1. - (u / v).powi(2)));
            }
        }
        i += 1.;
    }
    Err(Error::Domain)
}

/// The same for a core whose index squared falls as 1 − R² towards its edge, by steps of Runge and Kutta through the wave
/// equation in ln R from near the middle to the edge, where js/fibre.js has Kummer's function.
pub fn graded(l: i32, m: u32, v: f64) -> Result<(f64, f64)> {
    if l < 0 || m == 0 || !(v.is_finite() && v > 0. && v <= 20.) {
        return Err(Error::Domain);
    }
    let order = f64::from(l);
    // With x = ln R: ψ″ = (l² − R²(u² − V²R²))ψ, since V²(1 − R²) − w² = u² − V²R².
    let join = |square: f64| {
        let (from, steps) = (-7.0_f64, 2800);
        let h = -from / f64::from(steps);
        let pull = |x: f64| {
            let r2 = (2. * x).exp();
            order * order - r2 * (square - v * v * r2)
        };
        // So near the middle ψ = Rˡ(1 − u²R²/(4(l+1))).
        let bend = square * (2. * from).exp() / (2. * (order + 1.));
        let (mut psi, mut slope) = (1e-3_f64, 1e-3 * (order - bend));
        for i in 0..steps {
            let x = from + h * f64::from(i);
            let (a, b, c) = (pull(x), pull(x + h / 2.), pull(x + h));
            let (k1, q1) = (slope, a * psi);
            let (k2, q2) = (slope + h / 2. * q1, b * (psi + h / 2. * k1));
            let (k3, q3) = (slope + h / 2. * q2, b * (psi + h / 2. * k2));
            let (k4, q4) = (slope + h * q3, c * (psi + h * k3));
            psi += h / 6. * (k1 + 2. * k2 + 2. * k3 + k4);
            slope += h / 6. * (q1 + 2. * q2 + 2. * q3 + q4);
        }
        let w = (v * v - square).sqrt();
        slope * bessel_k(l, w) + w * (bessel_k(l - 1, w) + bessel_k(l + 1, w)) / 2. * psi
    };
    let (mut low, step, top) = (2. * v * order + v / 4., v / 2., v * v * (1. - 1e-12));
    let (mut left, mut found) = (join(low), 0);
    while low < top {
        let high = (low + step).min(top);
        let right = join(high);
        if left * right < 0. {
            found += 1;
            if found == m {
                let (mut a, mut b, mut side) = (low, high, left);
                while b - a > 1e-14 * b {
                    let c = (a + b) / 2.;
                    let value = join(c);
                    if value * side > 0. {
                        (a, side) = (c, value);
                    } else {
                        b = c;
                    }
                }
                let square = (a + b) / 2.;
                return Ok((square.sqrt(), 1. - square / (v * v)));
            }
        }
        (low, left) = (high, right);
    }
    Err(Error::Domain)
}
