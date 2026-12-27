use super::{batch, valid, Error, Result, C, MU_0, P};
use std::f64::consts::PI;

type V = [P; 3];
fn dot(a: V, b: V) -> P {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross([x, y, z]: V, [u, v, w]: V) -> V {
    [y * w - z * v, z * u - x * w, x * v - y * u]
}
fn add(a: V, b: V) -> V {
    std::array::from_fn(|i| a[i] + b[i])
}
fn sub(a: V, b: V) -> V {
    std::array::from_fn(|i| a[i] - b[i])
}
fn scale(a: V, k: P) -> V {
    a.map(|x| x * k)
}

/// Closed polygonal filament. Vertices and probes are flat xyz triples in
/// metres. Current is in amperes along vertex order. Output is B in teslas.
pub fn loop_field(vertices: &[f64], current: f64, points: &[f64], out: &mut [f64]) -> Result {
    if vertices.len() < 9 || vertices.len() % 3 != 0 || points.len() % 3 != 0 {
        return Err(Error::Shape);
    }
    valid(vertices)?;
    valid(points)?;
    valid(&[current])?;
    let end = vertices.len() - 3;
    let vertices = if vertices[..3] == vertices[end..] {
        &vertices[..end]
    } else {
        vertices
    };
    let n = vertices.len() / 3;
    let vertex = |i: usize| std::array::from_fn(|k| P::splat(vertices[3 * i + k]));
    if n < 3 {
        return Err(Error::Shape);
    }
    if vertices
        .chunks_exact(3)
        .all(|v| v == &vertices[..3] || v == &vertices[3..6])
    {
        return Err(Error::Domain);
    }
    for i in 0..n {
        let d = sub(vertex((i + 1) % n), vertex(i));
        let l = dot(d, d).lanes()[0];
        if l == 0. || !l.is_finite() {
            return Err(Error::Domain);
        }
    }
    let prefactor = P::splat(current * MU_0 / (4. * PI));
    batch(points.len() / 3, out, |rows| {
        let p = std::array::from_fn(|i| rows.get(points, 3, i));
        let mut sum = [P::splat(0.); 3];
        let mut low = sum;
        let mut a = vertex(0);
        for i in 1..=n {
            let b = vertex(i % n);
            let r = sub(p, a);
            let s = sub(p, b);
            let edge = sub(b, a);
            let w = cross(edge, r);
            let u = dot(r, r).sqrt();
            let v = dot(s, s).sqrt();
            let m = u * v;
            let t = dot(r, s);
            let w2 = dot(w, w);
            let threshold = P::splat(64. * f64::EPSILON) * dot(edge, edge).sqrt() * u.max(v);
            if t.max(w2.sqrt() - threshold).any_le(P::splat(0.)) {
                return Err(Error::Singular);
            }
            // For t < 0 rationalise m+t before the subtraction loses
            // precision. Keep the inactive lane's divisor nonzero.
            let den = t.if_negative(m - t, P::splat(1.));
            let h = t.if_negative(w2 / den, m + t);
            let term = scale(w, (u + v) / (m * h));
            // Compensate opposing segments independently in each lane.
            for k in 0..3 {
                let x = sum[k];
                let y = term[k];
                let next = x + y;
                low[k] = low[k] + (x.abs() - y.abs()).if_negative((y - next) + x, (x - next) + y);
                sum[k] = next;
            }
            a = b;
        }
        Ok(scale(add(sum, low), prefactor))
    })
}

/// Passive boost by a common observer velocity (m/s). Each input and
/// output row is [Ex,Ey,Ez,Bx,By,Bz] in V/m and T at a single event.
pub fn boost_fields(velocity: [f64; 3], fields: &[f64], out: &mut [f64]) -> Result {
    if fields.len() % 6 != 0 {
        return Err(Error::Shape);
    }
    valid(fields)?;
    valid(&velocity)?;
    let beta = velocity.map(|v| P::splat(v / C));
    let b2 = dot(beta, beta).lanes()[0];
    if b2 >= 1. - 8. * f64::EPSILON {
        return Err(Error::Domain);
    }
    if b2 == 0. && velocity == [0.; 3] {
        if out.len() != fields.len() {
            return Err(Error::Shape);
        }
        out.copy_from_slice(fields);
        return Ok(());
    }
    let gamma = 1. / (1. - b2).sqrt();
    let alpha = P::splat(gamma / (1. + gamma));
    let g = P::splat(gamma);
    batch(fields.len() / 6, out, |rows| {
        let e = std::array::from_fn(|i| rows.get(fields, 6, i));
        let f = std::array::from_fn(|i| rows.get(fields, 6, 3 + i) * P::splat(C));
        let e1 = add(
            e,
            scale(cross(beta, sub(f, scale(cross(beta, e), alpha))), g),
        );
        let b1 = sub(
            f,
            scale(cross(beta, add(e, scale(cross(beta, f), alpha))), g),
        )
        .map(|v| v / P::splat(C));
        Ok([e1[0], e1[1], e1[2], b1[0], b1[1], b1[2]])
    })
}

fn load(slice: &[f64], i: usize) -> P {
    P::new(slice[i], slice[i + 1])
}
fn store(slice: &mut [f64], i: usize, x: P) {
    slice[i..i + 2].copy_from_slice(&x.lanes());
}

/// 1D staggered Yee curl step. E and impedance-scaled H use the same units.
/// Current is the integrated polarisation increment divided by ε₀. Update
/// H first. The caller owns the two E boundary values and source injection.
pub fn yee(e: &mut [f64], h: &mut [f64], current: &[f64], epsilon: &[f64], courant: f64) -> Result {
    validate_grid(e, h, epsilon, courant)?;
    if current.len() != e.len() {
        return Err(Error::Shape);
    }
    valid(current)?;
    sweep(e, h, Some(current), epsilon, courant);
    valid(h)?;
    valid(e)
}

/// Advance a source-free, nondispersive 1D cavity for several steps
/// without crossing the Wasm boundary. Both electric endpoints are PEC.
pub fn yee_pec(
    e: &mut [f64],
    h: &mut [f64],
    epsilon: &[f64],
    courant: f64,
    steps: usize,
) -> Result {
    validate_grid(e, h, epsilon, courant)?;
    if e[0] != 0.
        || e[e.len() - 1] != 0.
        || epsilon[1..e.len() - 1]
            .iter()
            .any(|&x| x <= courant * courant)
    {
        return Err(Error::Domain);
    }
    for _ in 0..steps {
        sweep(e, h, None, epsilon, courant);
    }
    valid(h)?;
    valid(e)
}

fn validate_grid(e: &[f64], h: &[f64], epsilon: &[f64], courant: f64) -> Result {
    let n = e.len();
    if n < 3 || h.len() != n - 1 || epsilon.len() != n {
        return Err(Error::Shape);
    }
    if !(courant > 0. && courant.is_finite() && epsilon.iter().all(|&x| x > 0. && x.is_finite()))
        || epsilon[1..n - 1].iter().any(|&x| x < courant * courant)
    {
        return Err(Error::Domain);
    }
    valid(e)?;
    valid(h)
}

#[inline(always)]
fn sweep(e: &mut [f64], h: &mut [f64], current: Option<&[f64]>, epsilon: &[f64], courant: f64) {
    let n = e.len();
    let c = P::splat(courant);
    let mut i = 0;
    while i + 1 < h.len() {
        let r = load(h, i) + c * (load(e, i) - load(e, i + 1));
        store(h, i, r);
        i += 2;
    }
    if i < h.len() {
        h[i] += courant * (e[i] - e[i + 1]);
    }
    i = 1;
    while i + 2 < n {
        let r = load(e, i)
            + (c * (load(h, i - 1) - load(h, i)) - current.map_or(P::splat(0.), |v| load(v, i)))
                / load(epsilon, i);
        store(e, i, r);
        i += 2;
    }
    if i + 1 < n {
        e[i] += (courant * (h[i - 1] - h[i]) - current.map_or(0., |v| v[i])) / epsilon[i];
    }
}
