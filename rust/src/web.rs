// Fixed scratch memory. The linker exports addresses as WebAssembly.Global
// values. No allocator, user-provided pointers or growth across a JS call.
use super::{angular_sweep, Facet, Grid, Source, Table, BEARINGS, SOURCES, STEPS};
const PIXELS: usize = 524288;
const FACES: usize = 16384;
#[no_mangle]
static mut TABLE: Table = [[0.; 2]; STEPS];
#[no_mangle]
static mut EMITTERS: [Source; SOURCES] = [[0.; 4]; SOURCES];
#[no_mangle]
static mut A: [f32; PIXELS] = [0.; PIXELS];
#[no_mangle]
static mut B: [f32; PIXELS] = [0.; PIXELS];
#[no_mangle]
static mut NORMALS: [Facet; FACES] = [[0.; 4]; FACES];
#[no_mangle]
static mut X: [f64; BEARINGS] = [0.; BEARINGS];
#[no_mangle]
static mut Y: [f64; BEARINGS] = [0.; BEARINGS];
#[no_mangle]
static mut POWER: [f64; BEARINGS] = [0.; BEARINGS];

#[no_mangle]
pub extern "C" fn waves(
    count: usize,
    width: usize,
    height: usize,
    w: f64,
    extent: f64,
    cx: f64,
    cy: f64,
    scale: f64,
    contrast: f64,
    levels: f64,
) -> bool {
    if count > SOURCES || width == 0 || height == 0 || width > PIXELS / height {
        return false;
    }
    let grid = Grid {
        width,
        height,
        w,
        extent,
        cx,
        cy,
        scale,
        contrast,
        levels,
    };
    let table = &raw const TABLE;
    // SAFETY: non-threaded Wasm with no imported callbacks, exclusive execution
    // until return. All buffers are static, initialised and nonoverlapping.
    unsafe {
        grid.waves(&EMITTERS[..count], &*table, &mut A[..], &mut B[..]);
    }
    true
}

#[no_mangle]
pub extern "C" fn sweep(count: usize, z: f64) -> bool {
    if count > FACES {
        return false;
    }
    let (x, y, power) = (&raw const X, &raw const Y, &raw mut POWER);
    // SAFETY: same single-threaded, synchronous buffer discipline as waves.
    unsafe {
        angular_sweep(&NORMALS[..count], &*x, &*y, z, &mut *power);
    }
    true
}
