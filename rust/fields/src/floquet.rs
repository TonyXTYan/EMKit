//! Frequency conversion in a matched chain of periodically biased resonators.
//! A vector lane advances one end of the harmonic ladder towards the carrier.
use super::{complex::Complex as Z, valid, Error, Result, P};
use std::f64::consts::TAU;

// After the site phase gauge, the tridiagonal has off-diagonal −iβ.
// The two ends eliminate independently until they reach the centre.
struct Ends {
    inverse: Z,
    upper: Z,
    delay: Z,
    wave: Z,
    gauge: Z,
    load: Z,
}

fn sum_lanes(z: Z) -> Z {
    let [a, b] = z.0.lanes();
    let [c, d] = z.1.lanes();
    Z(P::splat(a + b), P::splat(c + d))
}

fn scaled(z: Z, s: P) -> Z {
    Z(s * z.0, s * z.1)
}

fn power(z: Z) -> P {
    z.0.sq() + z.1.sq()
}

fn delay(a: f64, b: f64, cycles: f64) -> Z {
    let (s, c) = (-TAU * a * cycles).sin_cos();
    let (t, d) = (-TAU * b * cycles).sin_cos();
    Z(P::new(c, d), P::new(s, t))
}

/// Propagate unit photon flux incident at the centre harmonic. Detunings
/// use the total amplitude half-width. Ratios are harmonic frequencies
/// divided by the carrier. Phases (rad) are in traversal order. Supply
/// [half excursion in linewidths, external fraction, loss fraction,
/// guide delay in carrier cycles]. The output holds complex harmonic
/// amplitudes in increasing order, then lost photon fraction, absorbed
/// power fraction and largest first-omitted-order forcing magnitude.
pub fn floquet_chain(
    detuning: &[f64],
    ratios: &[f64],
    phases: &[f64],
    params: [f64; 4],
    out: &mut [f64],
) -> Result {
    let n = detuning.len();
    if n < 3 || n % 2 == 0 || ratios.len() != n || phases.is_empty() || out.len() != 2 * n + 3 {
        return Err(Error::Shape);
    }
    valid(detuning)?;
    valid(ratios)?;
    valid(phases)?;
    valid(&params)?;
    let [beta, eta, loss, cycles] = params;
    if beta < 0.
        || eta <= 0.
        || eta > 1.
        || !(0.0..=1.0).contains(&loss)
        || (eta + loss - 1.).abs() > 1e-12
        || cycles < 0.
        || ratios.iter().any(|&x| x <= 0.)
    {
        return Err(Error::Domain);
    }
    let mid = n / 2;
    let zero = P::splat(0.);
    let one = P::splat(1.);
    let unit = Z(one, zero);
    let off = Z(zero, P::splat(-beta));
    let mut rows = Vec::new();
    rows.try_reserve_exact(mid).map_err(|_| Error::Range)?;
    // Every site has the same Schur pivots. Their real parts are at
    // least one because the normalised matrix is I+iH, H Hermitian.
    let mut upper = Z(zero, zero);
    for j in 0..mid {
        let k = n - 1 - j;
        let pivot = Z(one, P::new(detuning[j], detuning[k])) - off * upper;
        let inverse = unit.ratio(pivot)?;
        upper = off * inverse;
        rows.push(Ends {
            inverse,
            upper,
            delay: delay(ratios[j], ratios[k], cycles),
            wave: Z(zero, zero),
            gauge: unit,
            load: Z(zero, zero),
        });
    }
    // Duplicate the centre value in both lanes for back substitution.
    let carrier_inverse = unit.ratio(Z(one, P::splat(detuning[mid])) - off * sum_lanes(upper))?;
    let carrier_delay = delay(ratios[mid], ratios[mid], cycles);
    let mut carrier = unit;
    let extraction = P::splat(2. * eta);
    let dissipate = P::splat(4. * eta * loss);
    let mut photon_loss = zero;
    let mut absorbed = zero;
    let mut edge = 0_f64;
    for (site, &phase) in phases.iter().enumerate() {
        let propagate = site + 1 < phases.len();
        let mut load = Z(zero, zero);
        for (j, row) in rows.iter_mut().enumerate() {
            let (s, c) = ((mid - j) as f64 * phase).sin_cos();
            row.gauge = Z(P::splat(c), P::new(-s, s));
            load = (row.gauge * row.wave - off * load) * row.inverse;
            row.load = load;
        }
        let mut mode = (carrier - off * sum_lanes(load)) * carrier_inverse;
        carrier = carrier - scaled(mode, extraction);
        let lost = power(mode) * dissipate;
        // Only count the centre once.
        let centre = P::new(lost.lanes()[0], 0.);
        photon_loss = photon_loss + centre;
        absorbed = absorbed + centre * P::splat(ratios[mid]);
        if propagate {
            carrier = carrier * carrier_delay;
        }
        for (j, row) in rows.iter_mut().enumerate().rev() {
            mode = row.load - row.upper * mode;
            let lost = power(mode) * dissipate;
            photon_loss = photon_loss + lost;
            absorbed = absorbed + lost * P::new(ratios[j], ratios[n - 1 - j]);
            let restored = mode * Z(row.gauge.0, -row.gauge.1);
            row.wave = row.wave - scaled(restored, extraction);
            if propagate {
                row.wave = row.wave * row.delay;
            }
        }
        let [a, b] = mode.norm().lanes();
        edge = edge.max(beta * a.max(b));
    }
    for (j, row) in rows.iter().enumerate() {
        let k = n - 1 - j;
        [out[2 * j], out[2 * k]] = row.wave.0.lanes();
        [out[2 * j + 1], out[2 * k + 1]] = row.wave.1.lanes();
    }
    out[2 * mid] = carrier.0.lanes()[0];
    out[2 * mid + 1] = carrier.1.lanes()[0];
    out[2 * n] = photon_loss.lanes().iter().sum();
    out[2 * n + 1] = absorbed.lanes().iter().sum();
    out[2 * n + 2] = edge;
    valid(out)
}

#[cfg(test)]
mod tests {
    use super::{floquet_chain, Error};
    use std::f64::consts::FRAC_PI_2;

    #[test]
    fn one_biased_cell() {
        // At detunings [−1,0,1] and β=1/2 the centre Schur pivot is
        // 1 + 1/4. The outer gauged modes are ±1/5 + i/5.
        let mut out = [0.; 9];
        floquet_chain(
            &[-1., 0., 1.],
            &[0.9, 1., 1.1],
            &[FRAC_PI_2],
            [0.5, 0.75, 0.25, 0.],
            &mut out,
        )
        .unwrap();
        let expected = [0.3, 0.3, -0.2, 0., -0.3, 0.3, 0.6, 0.6, 0.02_f64.sqrt()];
        for (x, y) in out.iter().zip(expected) {
            assert!((x - y).abs() < 2e-15);
        }
    }

    #[test]
    fn lossy_cascade() {
        // Five central lines from the independent 128-sample periodic
        // integrating-factor method in tests/modulation.test.mjs.
        let reference = [
            -0.20796025894138226,
            -0.14477549630316025,
            -0.24172402114871208,
            -0.20594634380314933,
            0.03860554674050242,
            0.025911946125554173,
            0.3473765433391738,
            0.31766622353373375,
            -0.03538522399344466,
            -0.15340074500095588,
        ];
        let d: [f64; 33] = std::array::from_fn(|i| (0.7 + 2. * (i as f64 - 16.)) / 1.2);
        let ratios: [f64; 33] = std::array::from_fn(|i| 1. + 2. * (i as f64 - 16.) / 1000.7);
        let mut out = [0.; 69];
        floquet_chain(
            &d,
            &ratios,
            &[0.2, 1.8, 2.7],
            [1.125, 5. / 6., 1. / 6., 125.0875],
            &mut out,
        )
        .unwrap();
        for (x, y) in out[28..38].iter().zip(reference) {
            assert!((x - y).abs() < 4e-13, "{x} versus {y}");
        }
        let flux: f64 = out[..66].iter().map(|x| x * x).sum();
        assert!((flux + out[66] - 1.).abs() < 2e-14);
        assert!((out[67] - 0.5824891049119602).abs() < 4e-13);
        assert!(out[68] < 1e-14);
    }

    #[test]
    fn reverse_traversal_changes_carrier_at_fixed_bias() {
        let d: [f64; 25] = std::array::from_fn(|i| 2. * (i as f64 - 12.));
        let ratios: [f64; 25] = std::array::from_fn(|i| 1. + (i as f64 - 12.) / 500.);
        let mut out = [0.; 53];
        for (sites, power) in [
            ([0., FRAC_PI_2], 0.7206497430720872),
            ([FRAC_PI_2, 0.], 0.21155957714422458),
        ] {
            floquet_chain(&d, &ratios, &sites, [0.5, 1., 0., 125.], &mut out).unwrap();
            assert!((out[24].powi(2) + out[25].powi(2) - power).abs() < 4e-13);
            assert_eq!(out[50], 0.);
            assert_eq!(out[51], 0.);
        }
    }

    #[test]
    fn reject_invalid_channels_and_bias() {
        let mut out = [0.; 9];
        let params = [0., 0.5, 0.5, 0.];
        let mut run = |d: &[f64], r: &[f64], p: &[f64], x| floquet_chain(d, r, p, x, &mut out);
        let d = [-1., 0., 1.];
        let r = [0.9, 1., 1.1];
        assert_eq!(run(&d, &r, &[], params), Err(Error::Shape));
        assert_eq!(run(&d, &r[..2], &[0.], params), Err(Error::Shape));
        assert_eq!(run(&d, &r, &[f64::NAN], params), Err(Error::Range));
        assert_eq!(run(&d, &[0., 1., 2.], &[0.], params), Err(Error::Domain));
        for invalid in [
            [-0.1, 1., 0., 0.],
            [0., 0., 1., 0.],
            [0., 0.5, 0.2, 0.],
            [0., 1., 0., -1.],
        ] {
            assert_eq!(run(&d, &r, &[0.], invalid), Err(Error::Domain));
        }
        run(&d, &r, &[0.], params).unwrap();
        assert_eq!(out, [0., 0., 0., 0., 0., 0., 1., 1., 0.]);
    }
}
