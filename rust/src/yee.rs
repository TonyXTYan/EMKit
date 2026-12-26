// Yee staggered lattice. The shared JS views store binary32 field samples,
// while all curl differences and products use binary64 like the reference.
use core::arch::wasm32::*;
const NX: usize = 88;
const STRIDE: usize = NX * 72;
const SIZE: usize = STRIDE * 40;
#[no_mangle]
static mut LATTICE: [f32; 10 * SIZE] = [0.; 10 * SIZE];

#[inline(always)]
fn load(f: &[f32], i: usize) -> v128 {
    let pair = &f[i..][..2];
    // SAFETY: tick visits adjacent pairs strictly inside a one-cell border.
    // Even a shifted pair is within its field. Wasm permits unaligned access.
    unsafe { f64x2_promote_low_f32x4(v128_load64_zero(pair.as_ptr().cast())) }
}
#[inline(always)]
fn update(f: &mut [f32], i: usize, d: v128, k: v128, curl: v128) {
    let v = f64x2_mul(d, f64x2_add(load(f, i), f64x2_mul(k, curl)));
    // SAFETY: same bounds as load(f,i), storing precisely the same pair.
    unsafe { v128_store64_lane::<0>(f32x4_demote_f64x2_zero(v), f.as_mut_ptr().add(i).cast()) }
}

#[no_mangle]
pub extern "C" fn tick3(s: f64) {
    tick::<true>(s)
}
#[no_mangle]
pub extern "C" fn tick2(s: f64) {
    tick::<false>(s)
}

#[inline(always)]
fn tick<const VOLUME: bool>(s: f64) {
    let (size, start, end) = if VOLUME {
        (SIZE, STRIDE, SIZE - STRIDE)
    } else {
        (STRIDE, 0, STRIDE)
    };
    // SAFETY: one private instance per lattice. No threads or callbacks.
    let mut slabs = unsafe { &mut LATTICE[..10 * size] }.chunks_exact_mut(size);
    let mut field = || slabs.next().unwrap();
    let (ex, ey, ez, hx, hy, hz) = (field(), field(), field(), field(), field(), field());
    let (damping, ax, ay, az) = (field(), field(), field(), field());
    let s = f64x2_splat(s);
    for row in (start..end).step_by(STRIDE) {
        for j in (row + NX..row + STRIDE - NX).step_by(NX) {
            for i in (j + 1..j + NX - 1).step_by(2) {
                let d = load(damping, i);
                let e = load(ez, i);
                let dzdy = f64x2_sub(load(ez, i + NX), e);
                let dzdx = f64x2_sub(load(ez, i + 1), e);
                if VOLUME {
                    let x = load(ex, i);
                    let y = load(ey, i);
                    let cx = f64x2_sub(f64x2_sub(load(ey, i + STRIDE), y), dzdy);
                    let cy = f64x2_sub(dzdx, f64x2_sub(load(ex, i + STRIDE), x));
                    let cz = f64x2_sub(
                        f64x2_sub(load(ex, i + NX), x),
                        f64x2_sub(load(ey, i + 1), y),
                    );
                    update(hx, i, d, s, cx);
                    update(hy, i, d, s, cy);
                    update(hz, i, d, s, cz);
                } else {
                    update(hx, i, d, s, f64x2_neg(dzdy));
                    update(hy, i, d, s, dzdx);
                }
            }
        }
    }
    for row in (start..end).step_by(STRIDE) {
        for j in (row + NX..row + STRIDE - NX).step_by(NX) {
            for i in (j + 1..j + NX - 1).step_by(2) {
                let d = load(damping, i);
                let x = load(hx, i);
                let y = load(hy, i);
                if VOLUME {
                    let z = load(hz, i);
                    let cx = f64x2_sub(
                        f64x2_sub(z, load(hz, i - NX)),
                        f64x2_sub(y, load(hy, i - STRIDE)),
                    );
                    let cy = f64x2_sub(
                        f64x2_sub(x, load(hx, i - STRIDE)),
                        f64x2_sub(z, load(hz, i - 1)),
                    );
                    update(ex, i, d, load(ax, i), cx);
                    update(ey, i, d, load(ay, i), cy);
                }
                let cz = f64x2_sub(
                    f64x2_sub(y, load(hy, i - 1)),
                    f64x2_sub(x, load(hx, i - NX)),
                );
                update(ez, i, d, load(az, i), cz);
            }
        }
    }
}
