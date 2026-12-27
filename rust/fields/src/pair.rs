//! Two binary64 values per vector. WebAssembly SIMD128 and x86-64 SSE2
//! have the same lane width. No alignment assumptions or pointer casts.
use std::ops::{Add, Div, Mul, Neg, Sub};

#[cfg(all(
    target_arch = "wasm32",
    target_feature = "simd128",
    not(feature = "portable")
))]
mod arch {
    use std::arch::wasm32::*;

    #[derive(Clone, Copy)]
    pub struct Pair(v128);
    impl Pair {
        pub fn new(a: f64, b: f64) -> Self {
            Self(f64x2(a, b))
        }
        pub fn lanes(self) -> [f64; 2] {
            [
                f64x2_extract_lane::<0>(self.0),
                f64x2_extract_lane::<1>(self.0),
            ]
        }
        pub fn plus(self, r: Self) -> Self {
            Self(f64x2_add(self.0, r.0))
        }
        pub fn minus(self, r: Self) -> Self {
            Self(f64x2_sub(self.0, r.0))
        }
        pub fn times(self, r: Self) -> Self {
            Self(f64x2_mul(self.0, r.0))
        }
        pub fn over(self, r: Self) -> Self {
            Self(f64x2_div(self.0, r.0))
        }
        pub fn sqrt(self) -> Self {
            Self(f64x2_sqrt(self.0))
        }
        pub fn max(self, r: Self) -> Self {
            Self(f64x2_max(self.0, r.0))
        }
        pub fn abs(self) -> Self {
            Self(f64x2_abs(self.0))
        }
        pub fn if_negative(self, yes: Self, no: Self) -> Self {
            Self(v128_bitselect(
                yes.0,
                no.0,
                f64x2_lt(self.0, f64x2_splat(0.)),
            ))
        }
        pub fn any_le(self, r: Self) -> bool {
            v128_any_true(f64x2_le(self.0, r.0))
        }
    }
}

#[cfg(all(
    target_arch = "x86_64",
    target_feature = "sse2",
    not(feature = "portable")
))]
mod arch {
    use std::arch::x86_64::*;

    // SAFETY: SSE2 is a target feature here. All operations below are on
    // registers, with both lanes initialised and no dereferenced pointers.
    #[derive(Clone, Copy)]
    pub struct Pair(__m128d);
    impl Pair {
        pub fn new(a: f64, b: f64) -> Self {
            Self(unsafe { _mm_set_pd(b, a) })
        }
        pub fn lanes(self) -> [f64; 2] {
            unsafe {
                [
                    _mm_cvtsd_f64(self.0),
                    _mm_cvtsd_f64(_mm_unpackhi_pd(self.0, self.0)),
                ]
            }
        }
        pub fn plus(self, r: Self) -> Self {
            Self(unsafe { _mm_add_pd(self.0, r.0) })
        }
        pub fn minus(self, r: Self) -> Self {
            Self(unsafe { _mm_sub_pd(self.0, r.0) })
        }
        pub fn times(self, r: Self) -> Self {
            Self(unsafe { _mm_mul_pd(self.0, r.0) })
        }
        pub fn over(self, r: Self) -> Self {
            Self(unsafe { _mm_div_pd(self.0, r.0) })
        }
        pub fn sqrt(self) -> Self {
            Self(unsafe { _mm_sqrt_pd(self.0) })
        }
        pub fn max(self, r: Self) -> Self {
            Self(unsafe { _mm_max_pd(self.0, r.0) })
        }
        pub fn abs(self) -> Self {
            Self(unsafe { _mm_andnot_pd(_mm_set1_pd(-0.), self.0) })
        }
        pub fn if_negative(self, yes: Self, no: Self) -> Self {
            unsafe {
                let m = _mm_cmplt_pd(self.0, _mm_setzero_pd());
                Self(_mm_or_pd(_mm_and_pd(m, yes.0), _mm_andnot_pd(m, no.0)))
            }
        }
        pub fn any_le(self, r: Self) -> bool {
            unsafe { _mm_movemask_pd(_mm_cmple_pd(self.0, r.0)) != 0 }
        }
    }
}

#[cfg(any(
    feature = "portable",
    not(any(
        all(target_arch = "x86_64", target_feature = "sse2"),
        all(target_arch = "wasm32", target_feature = "simd128")
    ))
))]
mod arch {
    #[derive(Clone, Copy)]
    pub struct Pair(f64, f64);
    impl Pair {
        pub fn new(a: f64, b: f64) -> Self {
            Self(a, b)
        }
        pub fn lanes(self) -> [f64; 2] {
            [self.0, self.1]
        }
        pub fn plus(self, r: Self) -> Self {
            Self(self.0 + r.0, self.1 + r.1)
        }
        pub fn minus(self, r: Self) -> Self {
            Self(self.0 - r.0, self.1 - r.1)
        }
        pub fn times(self, r: Self) -> Self {
            Self(self.0 * r.0, self.1 * r.1)
        }
        pub fn over(self, r: Self) -> Self {
            Self(self.0 / r.0, self.1 / r.1)
        }
        pub fn sqrt(self) -> Self {
            Self(self.0.sqrt(), self.1.sqrt())
        }
        pub fn max(self, r: Self) -> Self {
            Self(self.0.max(r.0), self.1.max(r.1))
        }
        pub fn abs(self) -> Self {
            Self(self.0.abs(), self.1.abs())
        }
        pub fn if_negative(self, yes: Self, no: Self) -> Self {
            Self(
                if self.0 < 0. { yes.0 } else { no.0 },
                if self.1 < 0. { yes.1 } else { no.1 },
            )
        }
        pub fn any_le(self, r: Self) -> bool {
            self.0 <= r.0 || self.1 <= r.1
        }
    }
}

pub use arch::Pair;
impl Pair {
    pub fn splat(x: f64) -> Self {
        Self::new(x, x)
    }
    #[inline]
    pub fn load(a: &[f64], i: usize) -> Self {
        Self::new(a[i], a[i + 1])
    }
    #[inline]
    pub fn store(self, a: &mut [f64], i: usize) {
        a[i..i + 2].copy_from_slice(&self.lanes());
    }
    pub fn sq(self) -> Self {
        self * self
    }
}
impl Add for Pair {
    type Output = Self;
    fn add(self, r: Self) -> Self {
        self.plus(r)
    }
}
impl Sub for Pair {
    type Output = Self;
    fn sub(self, r: Self) -> Self {
        self.minus(r)
    }
}
impl Mul for Pair {
    type Output = Self;
    fn mul(self, r: Self) -> Self {
        self.times(r)
    }
}
impl Div for Pair {
    type Output = Self;
    fn div(self, r: Self) -> Self {
        self.over(r)
    }
}
impl Neg for Pair {
    type Output = Self;
    fn neg(self) -> Self {
        Self::splat(0.) - self
    }
}
