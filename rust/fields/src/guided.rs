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
