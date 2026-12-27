//! One reusable exchange buffer per instance. JS copies inputs into it,
//! calls run(), then copies out the result before any subsequent reserve.
//! We never construct a slice from a caller-supplied pointer.
use super::{Error, Result};
use std::cell::RefCell;

thread_local! {static BUFFER:RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};}

#[no_mangle]
pub extern "C" fn reserve(len: usize) -> *mut f64 {
    BUFFER.with_borrow_mut(|data| {
        if len > 8 * 1024 * 1024 || data.try_reserve(len.saturating_sub(data.len())).is_err() {
            return std::ptr::null_mut();
        }
        data.resize(len, 0.);
        data.as_mut_ptr()
    })
}

fn tail(data: &mut [f64], n: usize) -> Result<(&mut [f64], &mut [f64])> {
    let i = data.len().checked_sub(n).ok_or(Error::Shape)?;
    Ok(data.split_at_mut(i))
}

fn dispatch(data: &mut [f64], kind: u32, n: usize, param: f64) -> Result {
    // Here n counts steps. Infer the grid size from E, h and ε.
    if kind == 7 {
        let nodes = data.len().div_ceil(3);
        if nodes < 3 || 3 * nodes - 1 != data.len() {
            return Err(Error::Shape);
        }
        let (e, rest) = data.split_at_mut(nodes);
        let (h, eps) = rest.split_at_mut(nodes - 1);
        return super::yee_pec(e, h, eps, param, n);
    }
    // All packed row counts below are at most eight times n.
    if n > data.len() {
        return Err(Error::Shape);
    }
    match kind {
        0 => {
            let (input, out) = tail(data, 3 * n)?;
            let (vertices, points) = tail(input, 3 * n)?;
            super::loop_field(vertices, param, points, out)
        }
        1 => {
            let (input, out) = tail(data, 6 * n)?;
            let (v, fields) = tail(input, 6 * n)?;
            super::boost_fields(v.try_into().map_err(|_| Error::Shape)?, fields, out)
        }
        2 => {
            let (input, out) = tail(data, 2 * n)?;
            let (poles, w) = tail(input, n)?;
            super::permittivity(param, poles, w, out)
        }
        3 => {
            if n < 3 || data.len() != 4 * n - 1 {
                return Err(Error::Shape);
            }
            let (e, rest) = data.split_at_mut(n);
            let (h, rest) = rest.split_at_mut(n - 1);
            let (current, eps) = rest.split_at_mut(n);
            super::yee(e, h, current, eps, param)
        }
        4 => {
            let (blocks, out) = tail(data, 8 * n)?;
            super::cascade(blocks, n, out)
        }
        5 => {
            let (blocks, out) = tail(data, n)?;
            super::bloch(blocks, n, out)
        }
        6 => {
            let (input, out) = tail(data, n)?;
            let (matrix, shifts) = tail(input, n)?;
            let (diag, off) = matrix.split_at(matrix.len().div_ceil(2));
            super::sturm(diag, off, shifts, out)
        }
        _ => Err(Error::Shape),
    }
}

#[no_mangle]
pub extern "C" fn run(kind: u32, n: usize, param: f64) -> u32 {
    BUFFER.with_borrow_mut(|buf| match dispatch(buf, kind, n, param) {
        Ok(()) => 0,
        Err(error) => error as u32,
    })
}
