use emkit_radio::{angular_sweep, Grid, Table, BEARINGS, STEPS};
use std::f64::consts::TAU;

#[test]
fn point_source_and_cancelled_pair() {
    let mut table: Table = [[0.; 2]; STEPS];
    for (i, pair) in table.iter_mut().enumerate() {
        let phase = TAU * i as f64 / STEPS as f64;
        *pair = [phase.cos() as f32, phase.sin() as f32];
    }
    let grid = Grid {
        width: 3,
        height: 1,
        w: 3.,
        extent: 1.,
        cx: 1.5,
        cy: 0.5,
        scale: 1.,
        contrast: 1.,
        levels: 1.,
    };
    let (mut a, mut b) = ([0.; 3], [0.; 3]);
    grid.waves(&[[0., 0., 1., -0.25]], &table, &mut a, &mut b);
    for i in 0..3 {
        let r = if i == 1 { 0.15_f64 } else { 1. };
        assert!(a[i].abs() < 1e-6);
        assert!((b[i] as f64 + 1. - (-1. / r).exp()).abs() < 1e-7);
    }
    grid.waves(
        &[[0., 0., 0.5, 0.], [0., 0., 0.5, 0.5]],
        &table,
        &mut a,
        &mut b,
    );
    assert!(a.iter().chain(&b).all(|v| v.abs() < 1e-6));
}

#[test]
fn unequal_perpendicular_facets() {
    let mut x = [0.; BEARINGS];
    let mut y = x;
    let mut power = x;
    for i in 0..BEARINGS {
        (x[i], y[i]) = (i as f64).to_radians().sin_cos();
    }
    angular_sweep(
        &[[0., 1., 0., 0.8], [1., 0., 0., 0.2]],
        &x,
        &y,
        0.,
        &mut power,
    );
    for i in 0..BEARINGS {
        let law = |v: f64| 0.15 * v.powi(2) + 0.85 * v.powi(32);
        let expected = 0.8 * law(y[i]) + 0.2 * law(x[i]);
        assert!((expected - power[i]).abs() < 1e-14);
    }
}
