// Scalar optical powers in W, phases in radians. See docs/optical-bench.md.
const tau = 2*Math.PI, c = 299792458;
const unit = x => Number.isFinite(x) && x>=0 && x<=1;

/** Two inputs to a balanced combiner. The phase includes splitter phases
 * and the argument of the complex degree of coherence. */
export function combine({a,b,phase,coherence=1}) {
  if (![a,b,a+b,phase].every(Number.isFinite) || a<0 || b<0 || !unit(coherence))
    throw new RangeError("Invalid arm powers, phase or coherence");
  const mean = (a+b)/2;
  const beat = coherence*Math.sqrt(a)*Math.sqrt(b);
  // Evaluate near a dark port without subtracting two large powers.
  const floor = (Math.sqrt(a)-Math.sqrt(b))**2/2 + (1-coherence)*Math.sqrt(a)*Math.sqrt(b);
  const plus = floor + 2*beat*Math.cos(phase/2)**2;
  const minus = floor + 2*beat*Math.sin(phase/2)**2;
  const difference = 2*beat*Math.cos(phase);
  if (![plus,minus,difference].every(Number.isFinite)) throw new RangeError("Unresolved output");
  return {plus,minus,difference,visibility:mean===0 ? null : Math.min(1,beat/mean)};
}

/** Split input power equally, then interfere the surviving arm powers.
 * Path means signed optical path difference, displacement is one mirror's
 * travel in vacuum, area is signed projected enclosed area in m². */
export function measure({kind,power,wavelength,path=0,displacement=0,area=0,rotation=0,
  bias=0,arm1=1,arm2=1,coherence=1}) {
  if (![power,wavelength,path,displacement,area,rotation,bias].every(Number.isFinite) ||
      power<0 || wavelength<=0 || !unit(arm1) || !unit(arm2))
    throw new RangeError("Invalid optical input");
  let distance;
  if (kind==="machZehnder") distance = path;
  else if (kind==="michelson") distance = 2*displacement;
  else if (kind==="sagnac") distance = 4*area*rotation/c;
  else throw new RangeError("Unknown interferometer");
  if (Math.abs(distance/wavelength)>=2**52) throw new RangeError("Unresolved fringe order");
  const phase = bias+tau*distance/wavelength;
  return {phase,...combine({a:power*arm1/2,b:power*arm2/2,phase,coherence})};
}

/** Balanced homodyne (beatHz=0) or heterodyne receiver. The time is the
 * centre of a rectangular exposure. Responsivity in A/W. */
export function detect({signal,local,phase,beatHz=0,time=0,exposure=0,responsivity=1,coherence=1}) {
  if (![phase,beatHz,time,exposure,responsivity].every(Number.isFinite) ||
      exposure<0 || responsivity<0 || !unit(coherence))
    throw new RangeError("Invalid detector input");
  if (Math.abs(beatHz*time)>=2**52) throw new RangeError("Unresolved beat phase");
  const x = Math.PI*beatHz*exposure;
  const sinc = x===0 ? 1 : Math.sin(x)/x;
  const ports = combine({a:signal,b:local,phase:phase+tau*beatHz*time+(sinc<0 ? Math.PI : 0),
    coherence:coherence*Math.abs(sinc)});
  const current = responsivity*ports.difference;
  if (!Number.isFinite(current)) throw new RangeError("Unresolved detector current");
  return {...ports,current};
}
