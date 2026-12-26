//! Numerical display kernels shared by native Rust and the browser.
//! Grid distances are in wavelengths. Receiver vectors point towards the
//! sensor, with azimuth measured from +y towards +x and elevation towards +z.

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod simd;
#[cfg(target_arch = "wasm32")]
mod web;
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod yee;

pub const STEPS: usize = 32768;
pub const BEARINGS: usize = 360;
pub const SOURCES: usize = 16;
pub type Table = [[f32; 2]; STEPS]; // cos and sin at successive steps
pub type Source = [f64; 4]; // x, y, normalised amplitude, propagation delay in cycles
pub type Facet = [f64; 4]; // unit normal and area fraction

/// Screen coordinates in CSS pixels, scale in CSS pixels per wavelength.
pub struct Grid {
    pub width: usize,
    pub height: usize,
    pub w: f64,
    pub extent: f64,
    pub cx: f64,
    pub cy: f64,
    pub scale: f64,
    pub contrast: f64,
    pub levels: f64,
}

impl Grid {
    #[inline]
    fn pixel(&self, a: f64, b: f64) -> (f32, f32) {
        let amp = (a * a + b * b).sqrt();
        if amp == 0.0 {
            return (0.0, 0.0);
        }
        let gain = self.levels * (1.0 - (-self.contrast * amp).exp()) / amp;
        ((a * gain) as f32, (b * gain) as f32)
    }

    /// Write display coefficients of cos(ωt) and sin(ωt), with the same
    /// nearest phase bin and 0.15 λ amplitude cap as the JavaScript display.
    pub fn waves(&self, src: &[Source], table: &Table, a: &mut [f32], b: &mut [f32]) {
        assert!(src.len() <= SOURCES && self.width > 0 && self.height > 0);
        let n = self.width.checked_mul(self.height).unwrap();
        let (a, b) = (&mut a[..n], &mut b[..n]);
        let mut row = [[0.; 4]; SOURCES];
        let row = &mut row[..src.len()];
        for j in 0..self.height {
            let y = (self.cy - (j as f64 + 0.5) * self.extent / self.height as f64) / self.scale;
            for (out, &[x, sy, w, delay]) in row.iter_mut().zip(src) {
                *out = [x, (y - sy) * (y - sy), w, delay];
            }
            let offset = j * self.width;
            #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
            let done = simd::pairs(self, row, table, &mut a[offset..], &mut b[offset..]);
            #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
            let done = 0;
            for i in done..self.width {
                let x = ((i as f64 + 0.5) * self.w / self.width as f64 - self.cx) / self.scale;
                let (mut re, mut im) = (0., 0.);
                for &[sx, dy2, weight, delay] in row.iter() {
                    let dx = x - sx;
                    let r = (dx * dx + dy2).sqrt();
                    let step = ((r + delay) * STEPS as f64 + 0.5).floor() as i64;
                    let [c, s] = table[step as usize & (STEPS - 1)];
                    let w = weight / r.max(0.15);
                    re += c as f64 * w;
                    im += s as f64 * w;
                }
                (a[offset + i], b[offset + i]) = self.pixel(re, im);
            }
        }
    }
}

/// Sum independent two-sided facet powers for 360 unit receiver directions
/// (x[i], y[i], z). The law is an illustrative relative power, not an RCS.
pub fn angular_sweep(
    faces: &[Facet],
    x: &[f64; BEARINGS],
    y: &[f64; BEARINGS],
    z: f64,
    powers: &mut [f64; BEARINGS],
) {
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    simd::sweep(faces, x, y, z, powers);
    #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
    for i in 0..BEARINGS {
        let mut sum = 0.;
        for &[nx, ny, nz, area] in faces {
            let d = nx * x[i] + ny * y[i] + nz * z;
            let c2 = d * d;
            let c4 = c2 * c2;
            let c8 = c4 * c4;
            let c16 = c8 * c8;
            sum += area * (0.15 * c2 + 0.85 * c16 * c16).min(1.);
        }
        powers[i] = sum.clamp(0., 1.);
    }
}
