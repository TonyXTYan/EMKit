use emkit_fields::{yee_volume, Error};
use std::f64::consts::TAU;

#[test]
fn discrete_travelling_wave() {
    for nx in [10, 17] {
        let n = nx * 15;
        let s = 0.47;
        let k = TAU / nx as f64;
        let omega = 2. * (s * (k / 2.).sin()).asin();
        let field = |a: usize, t: f64| -> Vec<f64> {
            let shift = (a - 1) as f64 / 2.;
            (0..3 * n)
                .map(|i| {
                    if i / n == a {
                        (omega * (t - shift) - k * ((i % nx) as f64 + shift)).cos()
                    } else {
                        0.
                    }
                })
                .collect()
        };
        let (mut e, mut h) = (field(1, 0.), field(2, 0.));
        yee_volume(
            [nx, 5, 3],
            &mut e,
            &mut h,
            &vec![s; 3 * n],
            &vec![-s; 3 * n],
            259,
        )
        .unwrap();
        for (a, values) in [(1, e), (2, h)] {
            let worst = values
                .iter()
                .zip(field(a, 259.))
                .map(|(x, y)| (x - y).abs())
                .fold(0., f64::max);
            assert!(worst < 2e-12, "wave error: {worst}");
        }
    }
}

#[test]
fn guards_and_pec() {
    let mut e = [0.; 12];
    let mut h = [0.; 12];
    let mut ce = [0.5; 12];
    ce[5] = 0.;
    h[8] = 1.;
    for (shape, expected) in [
        ([usize::MAX, 1, 1], Error::Shape),
        ([1, 1, 3], Error::Shape),
        ([4, 1, 1], Error::Domain),
    ] {
        assert_eq!(
            yee_volume(shape, &mut e, &mut h, &ce, &[-1.; 12], 1),
            Err(expected)
        );
    }
    yee_volume([4, 1, 1], &mut e, &mut h, &ce, &[-0.5; 12], 1).unwrap();
    assert_eq!(e[4], -0.5);
    assert_eq!(e[5], 0.);
    e[5] = 1.;
    assert_eq!(
        yee_volume([4, 1, 1], &mut e, &mut h, &ce, &[-0.5; 12], 1),
        Err(Error::Domain)
    );
}
