//! One reusable exchange buffer per instance. JS copies inputs into it,
//! calls run(), then copies out the result before any subsequent reserve.
//! We never construct a slice from a caller-supplied pointer.
use super::{Error, OpticalPlan, PulseResponse, Result, SpectralStep};
use std::cell::RefCell;

thread_local! {static BUFFER:RefCell<Vec<f64>>=const{RefCell::new(Vec::new())};}

// Cache the most recently used radix-2 plan. Plan construction can grow
// Wasm memory inside run, so the JS bridge must reacquire its view.
thread_local! {static PLAN:RefCell<Option<OpticalPlan>>=const{RefCell::new(None)};}

fn split_step(data: &mut [f64], n: usize, half_phase: f64) -> Result {
    // re, im, transfer re, transfer im, [drive re, drive im, steps]
    // Optional response buffers follow in this order: the pair for
    // delayed intensity convolution, then one optical shock multiplier.
    if n == 0 || n > data.len() || data.len() < 4 * n + 3 {
        return Err(Error::Shape);
    }
    let (re, rest) = data.split_at_mut(n);
    let (im, rest) = rest.split_at_mut(n);
    let (hr, rest) = rest.split_at(n);
    let (hi, end) = rest.split_at(n);
    let response = &end[3..];
    let (raman, shock) = if response.len() >= 2 * n {
        (Some(response[..2 * n].split_at(n)), &response[2 * n..])
    } else {
        (None, response)
    };
    let shock_factors = if shock.is_empty() { None } else { Some(shock) };
    let steps = end[2] as usize;
    if steps as f64 != end[2] {
        return Err(Error::Domain);
    }
    let op = SpectralStep {
        transfer_re: hr,
        transfer_im: hi,
        drive: [end[0], end[1]],
        half_phase,
    };
    PLAN.with_borrow_mut(|slot| {
        if slot.as_ref().map(OpticalPlan::samples) != Some(n) {
            *slot = None;
            *slot = Some(OpticalPlan::new(n)?);
        }
        slot.as_ref().ok_or(Error::Shape)?.advance_with_response(
            re,
            im,
            op,
            steps,
            PulseResponse {
                raman,
                shock_factors,
            },
        )
    })
}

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
    // The exchange limit bounds n before taking strides. Guard n² separately.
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
        // Optical phase, affine split step, χ² and χ³ exchange.
        8 if data.len() == 2 * n + 1 => {
            let (re, rest) = data.split_at_mut(n);
            let (im, tail) = rest.split_at_mut(n);
            super::kerr_phase(re, im, param, tail[0])
        }
        9 => split_step(data, n, param),
        10 if data.len() == 6 * n + 2 => {
            let (state, t) = data.split_at_mut(6 * n);
            super::mix3(state, param, [t[0], t[1]])
        }
        11 if data.len() == 8 * n + 6 => {
            let (state, t) = data.split_at_mut(8 * n);
            super::mix4(state, [t[0], t[1], t[2], t[3]], [t[4], t[5]])
        }
        12 if data.len() == 5 * n => {
            let (input, out) = data.split_at_mut(4 * n);
            let (d, eps) = input.split_at(n);
            let (eps, chi3) = eps.split_at(n);
            let (chi3, beta) = chi3.split_at(n);
            super::invert_d(d, eps, chi3, beta, out)
        }
        // n relays, m successive field samples and 2m returned observations.
        13 if data.len() >= 4 * n && (data.len() - 4 * n) % 3 == 0 => {
            let m = (data.len() - 4 * n) / 3;
            let (state, rest) = data.split_at_mut(n);
            let (rest, out) = rest.split_at_mut(3 * n + m);
            let (down, rest) = rest.split_at(n);
            let (up, rest) = rest.split_at(n);
            let (weights, fields) = rest.split_at(n);
            super::relay_sweep(down, up, weights, state, fields, out)
        }
        14 if n > 0
            && n.checked_mul(n) == Some((data.len() - n) / 2)
            && (data.len() - n) % 2 == 0 =>
        {
            let (matrix, out) = data.split_at_mut(n * n);
            let (values, vectors) = out.split_at_mut(n);
            super::symmetric(matrix, values, vectors)
        }
        15 if n > 0
            && n.checked_mul(n).is_some_and(|len| len < data.len() / 2)
            && data.len() % 2 == 0 =>
        {
            let (matrix, rest) = data.split_at_mut(2 * n * n);
            let (rhs, out) = rest.split_at_mut(rest.len() / 2);
            out.copy_from_slice(rhs);
            super::solve_complex(n, matrix, out)
        }
        16 if data.len() == 3 * n + 2 => {
            let (input, out) = data.split_at_mut(n + 2);
            super::ring_batch(&input[..n], param, input[n], input[n + 1], out)
        }
        17 if data.len() == 27 * n => {
            let (input, out) = data.split_at_mut(18 * n);
            let (j, t) = input.split_at(9 * n);
            super::push_forward(j, t, out)
        }
        // Detunings, frequency ratios, four bias parameters, phases.
        18 if data.len() > 4 * n + 7 => {
            let (input, out) = tail(data, 2 * n + 3)?;
            let (detuning, rest) = input.split_at(n);
            let (ratios, rest) = rest.split_at(n);
            let (params, phases) = rest.split_at(4);
            super::floquet_chain(
                detuning,
                ratios,
                phases,
                params.try_into().map_err(|_| Error::Shape)?,
                out,
            )
        }
        19 if n > 0 && data.len() == 4 * n + 3 => {
            let (e, rest) = data.split_at_mut(n);
            let (h, rest) = rest.split_at_mut(n);
            let (ce, rest) = rest.split_at(n);
            let (ch, dims) = rest.split_at(n);
            let shape = [dims[0] as usize, dims[1] as usize, dims[2] as usize];
            if shape.map(|v| v as f64) != dims || param as usize as f64 != param {
                return Err(Error::Shape);
            }
            super::yee_volume(shape, e, h, ce, ch, param as usize)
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
