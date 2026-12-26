//! Kerr–Newman in GRKit's geometrised units and Boyer–Lindquist coordinates.
//! See grkit-metric/tests/metric_algebra.rs and MTW, Gravitation, Eq. 33.5.

use grkit_metric::metric::{ricci, Metric, M4};
use grkit_metric::real::{seed, Real};
use grkit_metric::KerrNewman;
use std::array::from_fn;
use std::f64::consts::{FRAC_PI_2, PI};

// Mass M, signed spin a = J/M, signed charge Q, radius r and polar angle θ.
const CASES: [[f64; 5]; 8] = [
    [1.0, 0.6, 0.5, 3.0, 0.7],
    [1.0, 0.6, -0.5, 3.0, 0.7],
    [1.0, 0.6, 0.5, 2.2, FRAC_PI_2],
    [1.0, 0.0, 0.7, 4.0, 1.2],
    [1.0, 0.9, 0.0, 3.0, 0.7],
    [1.0, 0.0, 0.0, 6.0, 1.2],
    [2.5, -1.3, 0.8, 7.5, 2.4],
    [0.5, 0.2, -0.3, 1.25, 1.1],
];

fn potential<T: Real>(hole: &KerrNewman, x: &[T; 4]) -> [T; 4] {
    let (r, (sin, cos)) = (x[1], x[2].sin_cos());
    let a = T::cst(hole.a);
    let sigma = r * r + a * a * cos * cos;
    let at = -(T::cst(hole.q) * r / sigma);
    [at, T::cst(0.0), T::cst(0.0), -at * a * sin * sin]
}

fn main() {
    println!("[");
    for (i, [mass, spin, charge, r, theta]) in CASES.into_iter().enumerate() {
        let hole = KerrNewman::new(mass, spin, charge);
        assert!(r > hole.horizons().0 && 0.0 < theta && theta < PI);
        let x = [0.0, r, theta, 0.0];

        // Seed one coordinate at a time to obtain ∂μ Aν, then antisymmetrise.
        let da: M4<f64> = from_fn(|mu| potential(&hole, &seed(&x, Some(mu))).map(|v| v.d));
        let field: M4<f64> = from_fn(|mu| from_fn(|nu| da[mu][nu] - da[nu][mu]));

        // Rust's Debug formatting round-trips finite f64 values. The driver checks JSON.
        if i > 0 {
            println!(",");
        }
        println!("  {{");
        println!(r#"    "mass": {mass:?}, "spin": {spin:?}, "charge": {charge:?},"#);
        println!(r#"    "r": {r:?}, "theta": {theta:?},"#);
        println!(r#"    "potential": {:?},"#, potential(&hole, &x));
        println!(r#"    "field": {field:?},"#);
        println!(r#"    "metric": {:?},"#, hole.components(&x));
        println!(r#"    "inverse": {:?},"#, hole.inverse_components(&x));
        println!(r#"    "ricci": {:?}"#, ricci(&hole, &x));
        print!("  }}");
    }
    println!("\n]");
}
