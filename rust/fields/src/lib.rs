//! Double-precision batches for EMKit. Coordinates and fields use SI.
//! Functions return an error for the entire batch if one lane is invalid.
//! Discard partial output after any error. No alignment or padding required.

mod complex;
mod constitutive;
mod fields;
mod floquet;
mod metamaterials;
mod mixing;
mod modal;
mod optics;
mod pair;
mod spectra;
mod volume;
pub use volume::yee_volume;
#[cfg(target_arch = "wasm32")]
mod web;

pub use constitutive::{invert_d, relay_sweep};
pub use fields::{boost_fields, loop_field, yee, yee_pec};
pub use floquet::floquet_chain;
pub use metamaterials::{push_forward, ring_batch};
pub use mixing::{mix3, mix4};
pub use modal::{solve_complex, symmetric};
pub use optics::{kerr_phase, OpticalPlan, PulseResponse, SpectralStep};
use pair::Pair as P;
pub use spectra::{bloch, cascade, permittivity, sturm};

pub const C: f64 = 299_792_458.;
pub const EPSILON_0: f64 = 8.8541878128e-12;
pub const MU_0: f64 = 1. / (EPSILON_0 * (C * C));

#[repr(u32)]
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Error {
    Shape = 1,
    Domain = 2,
    Singular = 3,
    Range = 4,
    Convergence = 5,
}
type Result<T = ()> = std::result::Result<T, Error>;

fn valid(values: &[f64]) -> Result {
    if values.iter().all(|v| v.is_finite()) {
        Ok(())
    } else {
        Err(Error::Range)
    }
}

#[derive(Clone, Copy)]
struct Rows(usize, usize);
impl Rows {
    #[inline]
    fn get(self, src: &[f64], stride: usize, offset: usize) -> P {
        P::new(src[self.0 * stride + offset], src[self.1 * stride + offset])
    }
}

// Repeat the last valid input in the spare lane of odd batches. Padding
// with zeros would create artificial poles and points on the filament.
fn batch<const K: usize>(
    count: usize,
    out: &mut [f64],
    mut f: impl FnMut(Rows) -> Result<[P; K]>,
) -> Result {
    if count.checked_mul(K) != Some(out.len()) {
        return Err(Error::Shape);
    }
    for i in (0..count).step_by(2) {
        let j = (i + 1).min(count - 1);
        for (k, v) in f(Rows(i, j))?.into_iter().enumerate() {
            let [a, b] = v.lanes();
            out[i * K + k] = a;
            if j != i {
                out[j * K + k] = b;
            }
        }
    }
    valid(out)
}

// A check on the numbers of the JavaScript, left out of the Wasm module. It comes last, since the module holds line numbers of this file.
#[cfg(not(target_arch = "wasm32"))]
pub mod guided;
