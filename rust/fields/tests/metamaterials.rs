use emkit_fields::{push_forward, ring_batch, solve_complex, symmetric, Error};
use std::f64::consts::PI;

#[test]
fn dielectric_laplacian_and_orthogonal_eigenvectors() {
    for n in [1, 2, 7, 16, 31] {
        let mut a = vec![0.; n * n];
        for i in 0..n {
            a[i * n + i] = 2.;
            if i > 0 {
                a[i * n + i - 1] = -1.;
                a[i * n + i - n] = -1.;
            }
        }
        let mut values = vec![0.; n];
        let mut v = vec![0.; n * n];
        symmetric(&mut a, &mut values, &mut v).unwrap();
        for j in 0..n {
            let k = PI * (j + 1) as f64 / (n + 1) as f64;
            assert!((values[j] - (2. - 2. * k.cos())).abs() < 2e-13);
            for i in 0..n {
                let overlap: f64 = (0..n).map(|r| v[r * n + i] * v[r * n + j]).sum();
                assert!((overlap - if i == j { 1. } else { 0. }).abs() < 2e-13);
                let left = if i == 0 { 0. } else { v[(i - 1) * n + j] };
                let right = if i == n - 1 { 0. } else { v[(i + 1) * n + j] };
                assert!(((2. - values[j]) * v[i * n + j] - left - right).abs() < 1e-13);
            }
        }
    }
}

#[test]
fn complex_port_elimination_with_pivoting() {
    // A = [0, i; 1, 1+i]. Two incident ports give B = identity.
    let mut a = [0., 0., 0., 1., 1., 0., 1., 1.];
    let mut b = [1., 0., 0., 0., 0., 0., 1., 0.];
    solve_complex(2, &mut a, &mut b).unwrap();
    assert_eq!(b, [-1., 1., 1., 0., 0., -1., 0., 0.]);
    assert_eq!(solve_complex(2, &mut [1.; 8], &mut b), Err(Error::Singular));
}

#[test]
fn ring_at_resonance_and_odd_tail() {
    let mut out = [0.; 6];
    ring_batch(&[1., 2., 4.], 2., 0.25, 0.5, &mut out).unwrap();
    for (i, f) in [1., 2., 4.].iter().enumerate() {
        let (x, y) = (out[2 * i] - 1., out[2 * i + 1]);
        let (r, s) = (4. - f * f, 0.25 * f);
        assert!((x * r - y * s - 0.5 * f * f).abs() < 1e-14);
        assert!((y * r + x * s).abs() < 1e-14 && y < 0.);
    }
    assert_eq!(out[3], -4.);
    assert_eq!(
        ring_batch(&[2.], 2., 0., 0.5, &mut [0.; 2]),
        Err(Error::Singular)
    );
}

#[test]
fn anisotropic_stretch_and_shear() {
    let identity = [1., 0., 0., 0., 1., 0., 0., 0., 1.];
    let j = [
        2., 0., 0., 0., 1., 0., 0., 0., 1., 1., 1., 0., 0., 1., 0., 0., 0., 1.,
    ];
    let mut out = [0.; 18];
    push_forward(&j, &identity.repeat(2), &mut out).unwrap();
    assert_eq!(
        out,
        [2., 0., 0., 0., 0.5, 0., 0., 0., 0.5, 2., 1., 0., 1., 1., 0., 0., 0., 1.]
    );
    let mut reversed = identity;
    reversed[0] = -1.;
    assert_eq!(
        push_forward(&reversed, &identity, &mut [0.; 9]),
        Err(Error::Singular)
    );
}

#[test]
fn invalid_shapes_domains_and_precision() {
    let mut z = [0.; 4];
    assert_eq!(
        symmetric(&mut [1., 0., 1., 1.], &mut [0.; 2], &mut z),
        Err(Error::Domain)
    );
    assert_eq!(
        symmetric(&mut [0.; 4], &mut [0.; 1], &mut z),
        Err(Error::Shape)
    );
    assert_eq!(
        solve_complex(usize::MAX, &mut [], &mut []),
        Err(Error::Shape)
    );
    assert_eq!(
        solve_complex(1, &mut [1., 0.], &mut [f64::NAN, 0.]),
        Err(Error::Range)
    );
    assert_eq!(
        ring_batch(&[1., 2.], 1., -1., 0.5, &mut z),
        Err(Error::Domain)
    );
    assert_eq!(push_forward(&[], &[], &mut z), Err(Error::Shape));
}
