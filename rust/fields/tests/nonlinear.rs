use emkit_fields::{
    invert_d, kerr_phase, mix3, mix4, relay_sweep, Error, OpticalPlan, PulseResponse, SpectralStep,
};
use std::f64::consts::{FRAC_1_SQRT_2, TAU};

fn near(actual: f64, expected: f64, tol: f64) {
    assert!(
        (actual - expected).abs() <= tol,
        "{actual} vs {expected}, limit {tol}"
    );
}

#[test]
fn sum_frequency_depletion_and_convergence_guard() {
    // A=B=sech(z/2)/√2, C=i tanh(z/2) at equal photon weights.
    let mut x = [FRAC_1_SQRT_2, 0., FRAC_1_SQRT_2, 0., 0., 0.].repeat(3);
    for _ in 0..1000 {
        mix3(&mut x, 0.5, [0.002, 0.]).unwrap();
    }
    for y in x.chunks_exact(6) {
        near(y[0], FRAC_1_SQRT_2 / 1_f64.cosh(), 1e-7);
        near(y[5], 1_f64.tanh(), 1e-7);
        near(y[0].powi(2) + y[2].powi(2) + y[5].powi(2), 1., 2e-13);
    }
    assert_eq!(mix3(&mut x, 1., [0., 1.]), Err(Error::Domain));
    assert!(mix3(&mut x, 0.5, [2., 0.]).is_err());
}

#[test]
fn four_wave_logistic_transfer() {
    // On the equal-weight exchange subspace A=B=x, C=y, D=i y and
    // x²+y²=1, the law for R=y² is R'=2R(1-R). No diagonal phase.
    let mut x = [0.8, 0., 0.8, 0., 0.6, 0., 0., 0.6];
    for _ in 0..1000 {
        mix4(&mut x, [1.; 4], [0.001, 0.]).unwrap();
    }
    near(x[4].powi(2), 1. / (1. + (16. / 9.) * (-2_f64).exp()), 1e-7);
    near(x[0].powi(2) + x[7].powi(2), 1., 2e-13);
    assert_eq!(
        mix4(&mut x, [1., 1., 1., 0.5], [0., 1.]),
        Err(Error::Domain)
    );
}

#[test]
fn kerr_rotation_at_small_and_large_angles() {
    let mut re = vec![0.; 1025];
    let mut im = vec![0.; 1025];
    for (i, v) in re.iter_mut().enumerate() {
        *v = (i as f64 / 512.).sqrt();
    }
    let input = re.clone();
    kerr_phase(&mut re, &mut im, 1., -0.75).unwrap();
    for i in 0..input.len() {
        let x = input[i];
        let t = x * x - 0.75;
        near(re[i], x * t.cos(), 5e-16);
        near(im[i], x * t.sin(), 5e-16);
    }
}

#[test]
fn unshifted_transfer_delays_a_pulse() {
    // H[k]=exp(−2πik/n) delays a sequence by one sample.
    for n in [1, 2, 4, 16, 512] {
        let plan = OpticalPlan::new(n).unwrap();
        let (hi, hr): (Vec<_>, Vec<_>) = (0..n)
            .map(|k| (-TAU * k as f64 / n as f64).sin_cos())
            .unzip();
        let op = SpectralStep {
            transfer_re: &hr,
            transfer_im: &hi,
            drive: [0.; 2],
            half_phase: 0.,
        };
        let mut re = vec![0.; n];
        let mut im = vec![0.; n];
        re[0] = 1.;
        im[0] = -0.5;
        plan.advance(&mut re, &mut im, op, 3).unwrap();
        for j in 0..n {
            let a = if j == 3 % n { 1. } else { 0. };
            near(re[j], a, 2e-15);
            near(im[j], -0.5 * a, 2e-15);
        }
    }
    assert!(OpticalPlan::new(6).is_err());
}

#[test]
fn driven_cavity_and_raman_plane_wave() {
    let plan = OpticalPlan::new(32).unwrap();
    let mut re = [0.; 32];
    let mut im = [0.; 32];
    let mut op = SpectralStep {
        transfer_re: &[0.5; 32],
        transfer_im: &[0.; 32],
        drive: [0.25, -0.5],
        half_phase: 0.,
    };
    plan.advance(&mut re, &mut im, op, 10).unwrap();
    near(re[3], 0.5 * (1. - 2_f64.powi(-10)), 1e-15);
    near(im[17], -(1. - 2_f64.powi(-10)), 1e-15);

    // A continuous wave sees only the DC intensity multiplier. Both
    // instantaneous and delayed responses have unit area at zero detuning.
    op.transfer_re = &[1.; 32];
    op.drive = [0.; 2];
    op.half_phase = 0.005;
    let mut dc = [0.; 32];
    dc[0] = 1.;
    for shock in [None, Some(&[0.005; 32][..])] {
        re.fill(1.);
        im.fill(0.);
        let response = PulseResponse {
            raman: Some((&dc, &[0.; 32])),
            shock_factors: shock,
        };
        plan.advance_with_response(&mut re, &mut im, op, 100, response)
            .unwrap();
        near(re[0], 1_f64.cos(), 1e-10);
        near(im[31], 1_f64.sin(), 1e-10);
    }
}

#[test]
fn electric_inverse_for_linear_cubic_and_saturating_nodes() {
    let mut out = [0.; 5];
    // E = [0, −2, 3, 1, −4], last sample is a saturating dielectric.
    let d = [0., -6., 30., 3., -4. * (2. + 16. / 17.)];
    let eps = [1., 3., 1., 2., 2.];
    let chi = [1., 0., 1., 1., 1.];
    let beta = [0., 1., 0., 0., 1.];
    invert_d(&d, &eps, &chi, &beta, &mut out).unwrap();
    for (x, y) in out.into_iter().zip([0., -2., 3., 1., -4.]) {
        near(x, y, 1e-14);
    }
    assert_eq!(
        invert_d(&d, &eps, &[-1.; 5], &beta, &mut out),
        Err(Error::Domain)
    );
}

#[test]
fn threshold_equality_and_minor_loop_memory() {
    let mut signs = [-1.; 3];
    let mut out = [0.; 10];
    relay_sweep(
        &[-1., -2., -3.],
        &[1., 2., 3.],
        &[1., 2., 4.],
        &mut signs,
        &[2., 0., -1., 1., -3.],
        &mut out,
    )
    .unwrap();
    assert_eq!(out, [-1., 10., -1., 0., -3., 2., -1., 2., -7., 10.]);
    assert_eq!(signs, [-1.; 3]);
    assert_eq!(
        relay_sweep(&[1.], &[1.], &[1.], &mut [1.], &[1.], &mut [0.; 2]),
        Err(Error::Domain)
    );
}

#[test]
fn passive_tails_do_not_interfere_with_newton_iteration() {
    let d = [1e-320, 1., f64::MAX, -1., -f64::from_bits(1)];
    let mut e = [0.; 5];
    invert_d(
        &d,
        &[2.5, 2., 1.5, 2., 3.],
        &[1., 1., 0., 1., 1.],
        &[0.; 5],
        &mut e,
    )
    .unwrap();
    assert_eq!(e[0], d[0] / 2.5);
    assert_eq!(e[2], f64::MAX / 1.5);
    assert_eq!(e[4], 0.);
    near(2. * e[1] + e[1].powi(3), 1., 2e-15);
    assert_eq!(e[3], -e[1]);
}
