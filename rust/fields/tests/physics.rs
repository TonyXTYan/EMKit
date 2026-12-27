use emkit_fields::{
    bloch, boost_fields, cascade, loop_field, permittivity, sturm, yee, Error, C, MU_0,
};
use std::f64::consts::PI;

fn close(x: f64, y: f64) {
    assert!((x - y).abs() <= 2e-14 * y.abs().max(1e-12), "{x} vs {y}");
}

const SQUARE: [f64; 12] = [-1., -1., 0., 1., -1., 0., 1., 1., 0., -1., 1., 0.];

#[test]
fn square_loop_axis_and_singular_tail() {
    let mut b = [0.; 9];
    let mut p = [0., 0., 0., 0., 0., 1., 0., 0., -2.];
    loop_field(&SQUARE, 2., &p, &mut b).unwrap();
    for (point, field) in p.chunks_exact(3).zip(b.chunks_exact(3)) {
        let zz = point[2].powi(2);
        close(field[0], 0.);
        close(field[1], 0.);
        close(field[2], 4. * MU_0 / (PI * (1. + zz) * (2. + zz).sqrt()));
    }
    p[6..].copy_from_slice(&[0., -1., 0.]);
    assert_eq!(loop_field(&SQUARE, 2., &p, &mut b), Err(Error::Singular));
}

#[test]
fn passive_transverse_boost() {
    let mut out = [0.; 6];
    let input = [0., 4., 0., 0., 0., 0.];
    boost_fields([0.6 * C, 0., 0.], &input, &mut out).unwrap();
    close(out[1], 5.);
    close(C * out[5], -3.);
    assert_eq!(
        boost_fields([C, 0., 0.], &input, &mut out),
        Err(Error::Domain)
    );
}

#[test]
fn drude_and_lossless_pole() {
    let mut out = [0.; 6];
    let w = [1., 2., 3.];
    permittivity(2., &[0., 1., 5.], &w, &mut out).unwrap();
    for (row, omega) in out.chunks_exact(2).zip(w) {
        close(row[0], 2. - 5. / (omega * omega + 1.));
        close(row[1], -5. / (omega * (omega * omega + 1.)));
    }
    assert_eq!(
        permittivity(2., &[2., 0., 1.], &w, &mut out),
        Err(Error::Singular)
    );
}

#[test]
fn yee_impulse_with_local_polarisation() {
    for n in [5, 6] {
        let mut e = vec![0.; n];
        let mut h = vec![0.; n - 1];
        let mut current = vec![0.; n];
        e[2] = 1.;
        current[2] = 0.125;
        yee(&mut e, &mut h, &current, &vec![1.; n], 0.5).unwrap();
        assert_eq!(&h[..4], &[0., -0.5, 0.5, 0.]);
        assert_eq!(&e[..5], &[0., 0.25, 0.375, 0.25, 0.]);
        assert_eq!(
            yee(&mut e, &mut h, &current, &vec![1.; n], 1.1),
            Err(Error::Domain)
        );
    }
}

#[test]
fn matched_phase_and_closed_resonator() {
    let mut out = [0.; 8];
    let delay = [0., 0., 0., -1., 0., -1., 0., 0.];
    cascade(&delay.repeat(2), 1, &mut out).unwrap();
    assert_eq!(out, [0., 0., -1., 0., -1., 0., 0., 0.]);
    let mirror = [1., 0., 0., 0., 0., 0., 1., 0.];
    assert_eq!(
        cascade(&mirror.repeat(2), 1, &mut out),
        Err(Error::Singular)
    );
    assert_eq!(cascade(&delay, usize::MAX, &mut out), Err(Error::Shape));
}

#[test]
fn quarter_wave_gap_and_discrete_laplacian() {
    let mut d = [0.; 1];
    bloch(&[0., -1., 1., 0., 0., -0.5, 2., 0.], 1, &mut d).unwrap();
    close(d[0], -1.25);
    // Dirichlet eigenvalues 2−√2, 2, 2+√2.
    let mut counts = [0.; 5];
    sturm(&[2.; 3], &[-1.; 2], &[0., 1., 2., 3., 4.], &mut counts).unwrap();
    assert_eq!(counts, [0., 1., 2., 2., 3.]);
    assert_eq!(sturm(&[2.; 3], &[-1.], &[], &mut []), Err(Error::Shape));
}

#[test]
fn pec_standing_wave() {
    // Yee eigenphase for k dz = π/2 at S = 1/√2 equals π/3.
    let s = std::f64::consts::FRAC_1_SQRT_2;
    let mut e = [0., 1., 0., -1., 0.];
    let mut h = [s / 2., -s / 2., -s / 2., s / 2.];
    emkit_fields::yee_pec(&mut e, &mut h, &[1.; 5], s, 3).unwrap();
    close(e[1], -1.);
    close(e[3], 1.);
    close(h[0], -s / 2.);
}
