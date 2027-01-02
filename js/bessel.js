// Bessel functions of whole order for round guides: Jₙ for the glass core, and Kₙ for what reaches out of it.

/** J₀(x) … Jₙ(x) for x ≥ 0, by Miller's recurrence downwards. */
export function besselJ(n, x) {
  if (!Number.isInteger(n) || n < 0 || !(x >= 0) || x > 1e4) throw new RangeError("Use a whole order and 0 ≤ x ≤ 10⁴");
  const out = new Float64Array(n+1);
  if (x < 1e-8) {
    for (let k = 0, v = 1; k <= n; k++, v *= x/2/k) out[k] = v;
    return out;
  }
  const from = 2*Math.ceil((Math.max(n, x)+24+6*Math.cbrt(Math.max(n, x)))/2);
  let above = 0, here = 1e-280, sum = 0;
  for (let k = from; k > 0; k--) {
    const below = 2*k/x*here-above;
    above = here;
    here = below;
    if (k-1 <= n) out[k-1] = here;
    if ((k-1)%2 === 0) sum += k === 1 ? here : 2*here;
    if (Math.abs(here) > 1e200) {
      above *= 1e-200; here *= 1e-200; sum *= 1e-200;
      for (let j = k-1; j <= n; j++) out[j] *= 1e-200;
    }
  }
  return out.map(v => v/sum);
}

/** exp(x)Kₙ(x) for orders 0 to n and x > 0. K₀ and K₁ are ∫exp(−x(cosh t − 1))cosh(kt)dt, for which the trapezium rule is exact to rounding. */
export function besselK(n, x) {
  if (!Number.isInteger(n) || n < 0 || !(x > 0) || !Number.isFinite(x)) throw new RangeError("Use a whole order and x > 0");
  const h = Math.min(0.2, 0.55/Math.sqrt(x));
  let [a, b] = [0.5, 0.5];
  for (let k = 1; ; k++) {
    const s = Math.sinh(k*h/2), f = Math.exp(-2*x*s*s), c = Math.cosh(k*h);
    a += f;
    b += f*c;
    if (f*c < 1e-18*b) break;
  }
  const out = new Float64Array(n+1);
  out[0] = a*h;
  if (n) out[1] = b*h;
  for (let k = 1; k < n; k++) out[k+1] = out[k-1]+2*k/x*out[k]; // upwards is the stable way for K
  return out;
}
