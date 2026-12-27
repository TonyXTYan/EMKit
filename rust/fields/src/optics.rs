//! Instantaneous Kerr phase and batched split-step Fourier propagation.
//! The FFT uses exp(−2πijk/n) on analysis and 1/n on synthesis. Physical
//! dispersion, loss, detuning and units enter via the supplied multipliers.
use super::{valid, Error, Result, P};
use std::f64::consts::TAU;

// In a resolved split step most rotations are small. Evaluate the sine
// and cosine polynomials in pairs on |x| ≤ 1/2. First omitted terms are
// bounded by 0.5^15/15! and 0.5^16/16! before rounding, respectively.
// Outside the interval use the platform's full range reduction.
#[inline]
fn sin_cos(x: P) -> (P, P) {
    if P::splat(0.5).any_le(x.abs()) {
        let [a, b] = x.lanes();
        let (s, c) = a.sin_cos();
        let (t, d) = b.sin_cos();
        return (P::new(s, t), P::new(c, d));
    }
    let q = -x.sq();
    let mut s = P::splat(1. / 6227020800.);
    let mut c = P::splat(1. / 87178291200.);
    for (fs, fc) in [
        (39916800., 479001600.),
        (362880., 3628800.),
        (5040., 40320.),
        (120., 720.),
        (6., 24.),
        (1., 2.),
    ] {
        s = P::splat(1. / fs) + q * s;
        c = P::splat(1. / fc) + q * c;
    }
    (x * s, P::splat(1.) + q * c)
}

#[inline]
fn rotate(re: &mut [f64], im: &mut [f64], factor: f64, offset: f64) {
    if factor == 0. {
        if offset != 0. {
            let (s, c) = offset.sin_cos();
            for (a, b) in re.iter_mut().zip(im) {
                let (x, y) = (*a, *b);
                *a = x * c - y * s;
                *b = x * s + y * c;
            }
        }
        return;
    }
    let scale = P::splat(factor);
    let shift = P::splat(offset);
    let mut i = 0;
    while i + 1 < re.len() {
        let a = P::load(re, i);
        let b = P::load(im, i);
        let (s, c) = sin_cos(scale * (a.sq() + b.sq()) + shift);
        (c * a - s * b).store(re, i);
        (s * a + c * b).store(im, i);
        i += 2;
    }
    if i < re.len() {
        let (a, b) = (re[i], im[i]);
        let (s, c) = (factor * (a * a + b * b) + offset).sin_cos();
        re[i] = c * a - s * b;
        im[i] = s * a + c * b;
    }
}

/// Multiply each sample by exp(i (factor |A|² + offset)). With power in W
/// use factor γ Δz in W⁻¹ and a phase offset in radians.
pub fn kerr_phase(re: &mut [f64], im: &mut [f64], factor: f64, offset: f64) -> Result {
    if re.is_empty() || re.len() != im.len() {
        return Err(Error::Shape);
    }
    valid(&[factor, offset])?;
    valid(re)?;
    valid(im)?;
    rotate(re, im, factor, offset);
    valid(re)?;
    valid(im)
}

/// One symmetric step. The middle operation is an arbitrary complex
/// multiplier per unshifted FFT bin followed by a uniform coherent drive.
/// The surrounding Kerr phases use the same coefficient for each half.
#[derive(Clone, Copy)]
pub struct SpectralStep<'a> {
    pub transfer_re: &'a [f64],
    pub transfer_im: &'a [f64],
    pub drive: [f64; 2],
    pub half_phase: f64,
}

/// Optional coefficients for a generalised nonlinear Schrödinger step.
/// The complex response includes both instantaneous and delayed fractions.
/// Shock factors are γ Δz (1 + τ Ω)/2 per FFT bin.
#[derive(Clone, Copy, Default)]
pub struct PulseResponse<'a> {
    pub raman: Option<(&'a [f64], &'a [f64])>,
    pub shock_factors: Option<&'a [f64]>,
}

/// Precomputed bit reversal and adjacent pairs of twiddle factors.
/// A plan can be reused with any number of fields of the same length.
pub struct OpticalPlan {
    n: usize,
    swaps: Vec<(usize, usize)>,
    twiddles: Vec<(P, P)>,
}

impl OpticalPlan {
    /// Radix-2 grid, 1 through 2²⁴ samples.
    pub fn new(n: usize) -> Result<Self> {
        if !n.is_power_of_two() || n > 1 << 24 {
            return Err(Error::Shape);
        }
        let mut swaps = Vec::new();
        let mut twiddles = Vec::new();
        swaps.try_reserve_exact(n / 2).map_err(|_| Error::Range)?;
        twiddles
            .try_reserve_exact(n / 2)
            .map_err(|_| Error::Range)?;
        for j in 1..n {
            let k = j.reverse_bits() >> (usize::BITS - n.trailing_zeros());
            if k > j {
                swaps.push((j, k));
            }
        }
        let mut half = 2;
        while half < n {
            let stride = n / (2 * half);
            let angle = |i: usize| (TAU * (i * stride) as f64 / n as f64).sin_cos();
            for i in (0..half).step_by(2) {
                let (s, c) = angle(i);
                let (t, d) = angle(i + 1);
                twiddles.push((P::new(c, d), P::new(s, t)));
            }
            half *= 2;
        }
        Ok(Self { n, swaps, twiddles })
    }

    /// Length of the complex field in samples.
    pub fn samples(&self) -> usize {
        self.n
    }

    fn fft(&self, re: &mut [f64], im: &mut [f64], inverse: bool) {
        for &(a, b) in &self.swaps {
            re.swap(a, b);
            im.swap(a, b);
        }
        for v in [&mut *re, &mut *im] {
            for chunk in v.chunks_exact_mut(2) {
                let (a, b) = (chunk[0], chunk[1]);
                chunk[0] = a + b;
                chunk[1] = a - b;
            }
        }
        let mut half = 2;
        let mut first = 0;
        while half < self.n {
            let end = first + half / 2;
            for base in (0..self.n).step_by(2 * half) {
                for (k, &(c, s)) in self.twiddles[first..end].iter().enumerate() {
                    let i = base + 2 * k;
                    let j = i + half;
                    let s = if inverse { s } else { -s };
                    let a = P::load(re, i);
                    let b = P::load(im, i);
                    let u = P::load(re, j);
                    let v = P::load(im, j);
                    let x = c * u - s * v;
                    let y = s * u + c * v;
                    (a + x).store(re, i);
                    (b + y).store(im, i);
                    (a - x).store(re, j);
                    (b - y).store(im, j);
                }
            }
            first = end;
            half *= 2;
        }
    }

    // A spectral multiplication with optional constant time-domain drive.
    fn linear(&self, re: &mut [f64], im: &mut [f64], hr: &[f64], hi: &[f64], drive: [f64; 2]) {
        let norm = 1. / self.n as f64;
        self.fft(re, im, false);
        if self.n == 1 {
            let (x, y) = (re[0], im[0]);
            re[0] = x * hr[0] - y * hi[0];
            im[0] = x * hi[0] + y * hr[0];
        } else {
            for i in (0..self.n).step_by(2) {
                let a = P::load(re, i);
                let b = P::load(im, i);
                let h = P::load(hr, i);
                let g = P::load(hi, i);
                (a * h - b * g).store(re, i);
                (a * g + b * h).store(im, i);
            }
        }
        self.fft(re, im, true);
        for x in &mut *re {
            *x = *x * norm + drive[0];
        }
        for y in &mut *im {
            *y = *y * norm + drive[1];
        }
    }

    /// Apply repeated steps to disjoint real and imaginary buffers. The
    /// inverse FFT scale is combined with the final drive addition.
    pub fn advance(
        &self,
        re: &mut [f64],
        im: &mut [f64],
        op: SpectralStep<'_>,
        steps: usize,
    ) -> Result {
        self.advance_with_response(re, im, op, steps, PulseResponse::default())
    }

    /// Add Raman convolution and/or the frequency-dependent shock term.
    /// Work buffers are allocated once and reused for every half step.
    pub fn advance_with_response(
        &self,
        re: &mut [f64],
        im: &mut [f64],
        op: SpectralStep<'_>,
        steps: usize,
        response: PulseResponse<'_>,
    ) -> Result {
        let SpectralStep {
            transfer_re: hr,
            transfer_im: hi,
            drive,
            half_phase,
        } = op;
        if [re.len(), im.len(), hr.len(), hi.len()]
            .iter()
            .any(|&n| n != self.n)
        {
            return Err(Error::Shape);
        }
        valid(re)?;
        valid(im)?;
        valid(hr)?;
        valid(hi)?;
        valid(&[half_phase, drive[0], drive[1]])?;
        let mut buffers = Work::new(self.n, response)?;
        for _ in 0..steps {
            self.nonlinear(re, im, half_phase, response, &mut buffers);
            self.linear(re, im, hr, hi, drive);
            self.nonlinear(re, im, half_phase, response, &mut buffers);
        }
        valid(re)?;
        valid(im)
    }

    fn nonlinear(
        &self,
        re: &mut [f64],
        im: &mut [f64],
        h: f64,
        response: PulseResponse<'_>,
        work: &mut Work,
    ) {
        let n = self.n;
        let PulseResponse {
            raman,
            shock_factors,
        } = response;
        if raman.is_none() && shock_factors.is_none() {
            rotate(re, im, h, 0.);
            return;
        }
        let (pr, pi) = work.intensity.split_at_mut(n);
        let mut intensity = |r: &[f64], s: &[f64], pr: &mut [f64]| {
            for j in 0..n {
                pr[j] = r[j] * r[j] + s[j] * s[j];
            }
            if let Some((rr, ri)) = raman {
                pi.fill(0.);
                self.linear(pr, pi, rr, ri, [0., 0.]);
            }
        };
        let Some(factor) = shock_factors else {
            // The delayed convolution is constant during this subflow
            // because the phase rotation preserves every sample's power.
            intensity(re, im, pr);
            for i in (0..n).step_by(2) {
                let (s, c) = sin_cos(P::load(pr, i) * P::splat(h));
                let a = P::load(re, i);
                let b = P::load(im, i);
                (c * a - s * b).store(re, i);
                (s * a + c * b).store(im, i);
            }
            return;
        };

        // Four RK stages. Recompute the intensity and differentiate the
        // entire nonlinear polarisation in frequency space at each stage.
        let (xr, xi) = work.trial.split_at_mut(n);
        let (kr, ki) = work.derivative.split_at_mut(n);
        let (sr, si) = work.sum.split_at_mut(n);
        xr.copy_from_slice(re);
        xi.copy_from_slice(im);
        sr.fill(0.);
        si.fill(0.);
        let norm = P::splat(1. / n as f64);
        for (weight, advance) in [(1., 0.5), (2., 0.5), (2., 1.), (1., 0.)] {
            intensity(xr, xi, pr);
            for j in 0..n {
                kr[j] = xr[j] * pr[j];
                ki[j] = xi[j] * pr[j];
            }
            self.fft(kr, ki, false);
            for i in (0..n).step_by(2) {
                let u = P::load(kr, i);
                let v = P::load(ki, i);
                let f = P::load(factor, i);
                (-f * v).store(kr, i);
                (f * u).store(ki, i);
            }
            self.fft(kr, ki, true);
            for i in (0..n).step_by(2) {
                let u = P::load(kr, i) * norm;
                let v = P::load(ki, i) * norm;
                (P::load(sr, i) + P::splat(weight) * u).store(sr, i);
                (P::load(si, i) + P::splat(weight) * v).store(si, i);
                if advance != 0. {
                    (P::load(re, i) + P::splat(advance) * u).store(xr, i);
                    (P::load(im, i) + P::splat(advance) * v).store(xi, i);
                }
            }
        }
        for i in 0..n {
            re[i] += sr[i] / 6.;
            im[i] += si[i] / 6.;
        }
    }
}

struct Work {
    intensity: Vec<f64>,
    trial: Vec<f64>,
    derivative: Vec<f64>,
    sum: Vec<f64>,
}
impl Work {
    fn new(n: usize, response: PulseResponse<'_>) -> Result<Self> {
        let check = |v: &[f64]| {
            if v.len() != n || n < 2 {
                return Err(Error::Shape);
            }
            valid(v)
        };
        if let Some((r, i)) = response.raman {
            check(r)?;
            check(i)?;
        }
        if let Some(f) = response.shock_factors {
            check(f)?;
        }
        let make = |enabled| {
            let mut buf = Vec::new();
            if enabled {
                buf.try_reserve_exact(n * 2).map_err(|_| Error::Range)?;
                buf.resize(n * 2, 0.);
            }
            Ok::<_, Error>(buf)
        };
        let shock = response.shock_factors.is_some();
        Ok(Self {
            intensity: make(shock || response.raman.is_some())?,
            trial: make(shock)?,
            derivative: make(shock)?,
            sum: make(shock)?,
        })
    }
}
