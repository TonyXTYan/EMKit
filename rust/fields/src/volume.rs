//! Three dimensional, source-free Yee evolution. Components precede z,y,x.
//! Nearest-neighbour differences wrap on each axis. A PEC face is obtained
//! by freezing the two tangential E components on its seam at zero.
use super::{valid, Error, Result, P};

fn kick<const FORWARD: bool>(
    [nx, ny, nz]: [usize; 3],
    dst: &mut [f64],
    src: &[f64],
    weight: &[f64],
) {
    let n = nx * ny * nz;
    for a in 0..3 {
        let (b, c) = ((a + 1) % 3, (a + 2) % 3);
        let left = &src[c * n..(c + 1) * n];
        let right = &src[b * n..(b + 1) * n];
        let out = &mut dst[a * n..(a + 1) * n];
        let factor = &weight[a * n..(a + 1) * n];
        for z in 0..nz {
            for y in 0..ny {
                let row = nx * (y + ny * z);
                let offset = |axis: usize| -> isize {
                    let stride = [1, nx, nx * ny][axis] as isize;
                    let wrap = if FORWARD {
                        [false, y + 1 == ny, z + 1 == nz][axis]
                    } else {
                        [false, y == 0, z == 0][axis]
                    };
                    let delta = if wrap {
                        stride * (1 - [nx, ny, nz][axis] as isize)
                    } else {
                        stride
                    };
                    if FORWARD {
                        delta
                    } else {
                        -delta
                    }
                };
                let (db, dc) = (offset(b), offset(c));
                let start = usize::from(!FORWARD);
                let end = nx - usize::from(FORWARD);
                let mut x = start;
                while x + 1 < end {
                    let i = row + x;
                    let u = P::load(left, i.wrapping_add_signed(db)) - P::load(left, i);
                    let v = P::load(right, i.wrapping_add_signed(dc)) - P::load(right, i);
                    let curl = if FORWARD { u - v } else { v - u };
                    (P::load(out, i) + P::load(factor, i) * curl).store(out, i);
                    x += 2;
                }
                // One wrap sample and, for even nx, an unpaired sample.
                for x in (x..end).chain(std::iter::once(if FORWARD { nx - 1 } else { 0 })) {
                    let i = row + x;
                    let neighbour = |axis, d| {
                        if axis == 0 {
                            row + if FORWARD {
                                (x + 1) % nx
                            } else {
                                (x + nx - 1) % nx
                            }
                        } else {
                            i.wrapping_add_signed(d)
                        }
                    };
                    let u = left[neighbour(b, db)] - left[i];
                    let v = right[neighbour(c, dc)] - right[i];
                    out[i] += factor[i] * if FORWARD { u - v } else { v - u };
                }
            }
        }
    }
}

/// Advance real E and Z₀H in V/m, starting half a step apart. Supply
/// ce = S/εᵣ (zero on clamped edges) and ch = −S/μᵣ, S = cΔt/Δx.
/// Uniform cubic cells, no sources, dispersion, Bloch phase or absorber.
/// The caller discards the fields on arithmetic overflow.
pub fn yee_volume(
    shape: [usize; 3],
    e: &mut [f64],
    h: &mut [f64],
    ce: &[f64],
    ch: &[f64],
    steps: usize,
) -> Result {
    let len = shape
        .into_iter()
        .try_fold(3usize, usize::checked_mul)
        .ok_or(Error::Shape)?;
    if len == 0
        || [e.len(), h.len(), ce.len(), ch.len()]
            .iter()
            .any(|&k| k != len)
    {
        return Err(Error::Shape);
    }
    if steps == 0 {
        return Err(Error::Domain);
    }
    for v in [&*e, &*h, ce, ch] {
        valid(v)?;
    }
    let (mut max_e, mut max_h) = (0f64, 0f64);
    for i in 0..len {
        if ce[i] < 0. || ch[i] >= 0. || (ce[i] == 0. && e[i] != 0.) {
            return Err(Error::Domain);
        }
        max_e = max_e.max(ce[i]);
        max_h = max_h.max(-ch[i]);
    }
    if max_e * max_h > 1. / 3. + 2. * f64::EPSILON {
        return Err(Error::Domain);
    }
    for _ in 0..steps {
        kick::<true>(shape, h, e, ch);
        kick::<false>(shape, e, h, ce);
    }
    valid(e)?;
    valid(h)
}
