use super::{Facet, Grid, Source, Table, BEARINGS, STEPS};
use core::arch::wasm32::*;

// Compute both radii and amplitude factors in parallel for adjacent pixels.
// Gather the phase coefficients together, then accumulate complex pairs in
// source order. Scalar handling of the final odd pixel lives in Grid::waves.
#[inline]
pub fn pairs(g: &Grid, row: &[Source], table: &Table, a: &mut [f32], b: &mut [f32]) -> usize {
    let stop = g.width & !1;
    for i in (0..stop).step_by(2) {
        let centres = f64x2(i as f64 + 0.5, i as f64 + 1.5);
        let px = f64x2_div(
            f64x2_mul(centres, f64x2_splat(g.w)),
            f64x2_splat(g.width as f64),
        );
        let x = f64x2_div(f64x2_sub(px, f64x2_splat(g.cx)), f64x2_splat(g.scale));
        let mut p = f64x2_splat(0.);
        let mut q = p;
        for &[sx, dy2, weight, delay] in row {
            let dx = f64x2_sub(x, f64x2_splat(sx));
            let r = f64x2_sqrt(f64x2_add(f64x2_mul(dx, dx), f64x2_splat(dy2)));
            let w = f64x2_div(f64x2_splat(weight), f64x2_pmax(r, f64x2_splat(0.15)));
            let step = f64x2_mul(f64x2_add(r, f64x2_splat(delay)), f64x2_splat(STEPS as f64));
            // In [2^52, 2^53) adjacent doubles are one integer apart.
            // Bias the integral bin so its low 15 bits are directly available.
            let idx = f64x2_add(
                f64x2_splat(1.5 * (1u64 << 52) as f64),
                f64x2_floor(f64x2_add(step, f64x2_splat(0.5))),
            );
            let c0 = sample(&table[u32x4_extract_lane::<0>(idx) as usize & (STEPS - 1)]);
            let c1 = sample(&table[u32x4_extract_lane::<2>(idx) as usize & (STEPS - 1)]);
            p = f64x2_add(p, f64x2_mul(c0, i64x2_shuffle::<0, 0>(w, w)));
            q = f64x2_add(q, f64x2_mul(c1, i64x2_shuffle::<1, 1>(w, w)));
        }
        (a[i], b[i]) = g.pixel(f64x2_extract_lane::<0>(p), f64x2_extract_lane::<1>(p));
        (a[i + 1], b[i + 1]) = g.pixel(f64x2_extract_lane::<0>(q), f64x2_extract_lane::<1>(q));
    }
    stop
}

#[inline]
fn sample(pair: &[f32; 2]) -> v128 {
    // SAFETY: exactly one 8-byte entry, with an unaligned 64-bit load.
    unsafe { f64x2_promote_low_f32x4(v128_load64_zero(pair.as_ptr().cast())) }
}

#[inline]
fn law(c: v128) -> v128 {
    let c2 = f64x2_mul(c, c);
    let c4 = f64x2_mul(c2, c2);
    let c8 = f64x2_mul(c4, c4);
    let c16 = f64x2_mul(c8, c8);
    let a = f64x2_mul(f64x2_splat(0.15), c2);
    let b = f64x2_mul(f64x2_mul(f64x2_splat(0.85), c16), c16);
    f64x2_pmin(f64x2_add(a, b), f64x2_splat(1.))
}

// Process eight bearings per pass over the faces. Independent accumulators
// keep the original order of addition in each lane, with no horizontal sum.
pub fn sweep(
    faces: &[Facet],
    x: &[f64; BEARINGS],
    y: &[f64; BEARINGS],
    z: f64,
    powers: &mut [f64; BEARINGS],
) {
    for i in (0..BEARINGS).step_by(8) {
        let mut sums = [f64x2_splat(0.); 4];
        for &[nx, ny, nz, area] in faces {
            let zterm = f64x2_splat(nz * z);
            for (k, sum) in sums.iter_mut().enumerate() {
                let j = i + 2 * k;
                let dx = f64x2_mul(f64x2_splat(nx), f64x2(x[j], x[j + 1]));
                let dy = f64x2_mul(f64x2_splat(ny), f64x2(y[j], y[j + 1]));
                let c = f64x2_add(f64x2_add(dx, dy), zterm);
                *sum = f64x2_add(*sum, f64x2_mul(f64x2_splat(area), law(c)));
            }
        }
        for (k, sum) in sums.into_iter().enumerate() {
            let p = f64x2_pmin(sum, f64x2_splat(1.));
            powers[i + 2 * k] = f64x2_extract_lane::<0>(p);
            powers[i + 2 * k + 1] = f64x2_extract_lane::<1>(p);
        }
    }
}
