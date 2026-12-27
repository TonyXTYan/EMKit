//! Dense modal systems. Matrices are row-major and all solves are local
//! to a single frequency. No heap allocation in the complex elimination.
use super::{valid, Error, Result, P};

fn rotate(data: &mut [f64], n: usize, p: usize, q: usize, c: f64, s: f64) {
    let (rows, rest) = data.split_at_mut(q * n);
    let a = &mut rows[p * n..(p + 1) * n];
    let b = &mut rest[..n];
    let (u, v) = (P::splat(c), P::splat(s));
    for (i, j) in a.chunks_exact_mut(2).zip(b.chunks_exact_mut(2)) {
        let (x, y) = (P::load(i, 0), P::load(j, 0));
        (u * x - v * y).store(i, 0);
        (v * x + u * y).store(j, 0);
    }
    if n % 2 == 1 {
        let (x, y) = (a[n - 1], b[n - 1]);
        a[n - 1] = c * x - s * y;
        b[n - 1] = s * x + c * y;
    }
}

/// Cyclic Jacobi algorithm for a nonempty real symmetric matrix. The
/// matrix is scratch. Sorted ascending eigenvalues and unit columns are
/// written to separate arrays. Repeated eigenvalues admit arbitrary bases.
pub fn symmetric(a: &mut [f64], values: &mut [f64], vectors: &mut [f64]) -> Result {
    let n = values.len();
    if n == 0 || n.checked_mul(n) != Some(a.len()) || a.len() != vectors.len() {
        return Err(Error::Shape);
    }
    valid(a)?;
    let scale = a.iter().fold(0f64, |s, x| s.max(x.abs()));
    vectors.fill(0.);
    for i in 0..n {
        for j in 0..i {
            if a[n * i + j] != a[n * j + i] {
                return Err(Error::Domain);
            }
        }
        vectors[i * n + i] = 1.;
    }
    if scale > 0. {
        for x in &mut *a {
            *x /= scale;
        }
    }
    for _ in 0..64 {
        let mut changed = false;
        for p in 0..n {
            for q in p + 1..n {
                let (i, j) = (p * n, q * n);
                let b = a[i + q];
                if b.abs() <= f64::EPSILON {
                    continue;
                }
                changed = true;
                let d = a[j + q] - a[i + p];
                let r = (d * d + 4. * b * b).sqrt();
                let t = 2. * b / if d < 0. { d - r } else { d + r };
                let c = 1. / (1. + t * t).sqrt();
                let (pp, qq) = (a[i + p] - t * b, a[j + q] + t * b);
                rotate(a, n, p, q, c, t * c);
                rotate(vectors, n, p, q, c, t * c);
                a[i + p] = pp;
                a[j + q] = qq;
                a[i + q] = 0.;
                a[j + p] = 0.;
                for k in 0..n {
                    a[k * n + p] = a[i + k];
                    a[k * n + q] = a[j + k];
                }
            }
        }
        if changed {
            continue;
        }
        // The input scratch buffer now holds the diagonal. Reuse its
        // space to transpose the sorted rows of the accumulated rotation.
        for i in 0..n {
            values[i] = a[i * n + i] * scale;
        }
        valid(values)?;
        for i in 0..n {
            let mut best = i;
            for j in i + 1..n {
                if values[j] < values[best] {
                    best = j
                }
            }
            // Stable insertion keeps the same order in degenerate spaces.
            values[i..=best].rotate_right(1);
            vectors[i * n..(best + 1) * n].rotate_right(n);
            for j in 0..n {
                a[j * n + i] = vectors[i * n + j];
            }
        }
        vectors.copy_from_slice(a);
        return valid(vectors);
    }
    Err(Error::Convergence)
}

fn swap_rows(a: &mut [f64], i: usize, j: usize, width: usize) {
    let (left, right) = a.split_at_mut(j * width);
    left[i * width..(i + 1) * width].swap_with_slice(&mut right[..width]);
}

// Both components of one complex multiply in a vector.
#[inline]
fn product(z: &[f64], u: P, v: P) -> P {
    P::load(z, 0) * u + P::new(z[1], z[0]) * v
}

fn normalise(a: &mut [f64], r: f64, s: f64) {
    let (u, v) = (P::splat(r), P::new(-s, s));
    for z in a.chunks_exact_mut(2) {
        product(z, u, v).store(z, 0);
    }
}

fn reduce(a: &mut [f64], i: usize, j: usize, width: usize, offset: usize, r: f64, s: f64) {
    let (target, source) = if i < j {
        let (left, right) = a.split_at_mut(j * width);
        (&mut left[i * width..(i + 1) * width], &right[..width])
    } else {
        let (left, right) = a.split_at_mut(i * width);
        (&mut right[..width], &left[j * width..(j + 1) * width])
    };
    let (u, v) = (P::splat(r), P::new(-s, s));
    for (z, y) in target[offset..]
        .chunks_exact_mut(2)
        .zip(source[offset..].chunks_exact(2))
    {
        (P::load(z, 0) - product(y, u, v)).store(z, 0);
    }
}

/// Row-scaled complex elimination with partial pivoting. Entries are
/// interleaved real/imaginary. Overwrites A and replaces B with A⁻¹B.
pub fn solve_complex(n: usize, a: &mut [f64], b: &mut [f64]) -> Result {
    if n == 0
        || n.checked_mul(n).and_then(|r| r.checked_mul(2)) != Some(a.len())
        || b.is_empty()
        || b.len() % (2 * n) != 0
    {
        return Err(Error::Shape);
    }
    valid(a)?;
    valid(b)?;
    let (h, w) = (2 * n, b.len() / n);
    for (lhs, rhs) in a.chunks_exact_mut(h).zip(b.chunks_exact_mut(w)) {
        let scale = lhs.iter().fold(0f64, |s, x| s.max(x.abs()));
        if scale == 0. {
            return Err(Error::Singular);
        }
        for x in lhs.iter_mut().chain(rhs.iter_mut()) {
            *x /= scale;
        }
    }
    let tol = 32. * n as f64 * f64::EPSILON;
    for k in 0..n {
        let mut best = 0.;
        let mut pivot = k;
        for i in k..n {
            let j = i * h + 2 * k;
            let d = a[j] * a[j] + a[j + 1] * a[j + 1];
            if d > best {
                best = d;
                pivot = i;
            }
        }
        // Reject excessive element growth in the row-scaled system.
        if best <= tol * tol || best > 1. / f64::EPSILON {
            return Err(Error::Singular);
        }
        if pivot != k {
            swap_rows(a, k, pivot, h);
            swap_rows(b, k, pivot, w);
        }
        let j = k * h + 2 * k;
        let (u, v) = (a[j] / best, -a[j + 1] / best);
        normalise(&mut a[j + 2..(k + 1) * h], u, v);
        normalise(&mut b[k * w..(k + 1) * w], u, v);
        for i in k + 1..n {
            let t = i * h + 2 * k;
            let (r, s) = (a[t], a[t + 1]);
            if r == 0. && s == 0. {
                continue;
            }
            reduce(a, i, k, h, 2 * k + 2, r, s);
            reduce(b, i, k, w, 0, r, s);
        }
    }
    for i in (0..n).rev() {
        for k in i + 1..n {
            let j = i * h + 2 * k;
            reduce(b, i, k, w, 0, a[j], a[j + 1]);
        }
    }
    valid(b)
}
