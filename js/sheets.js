// Vector sheet transitions at z = 0, peak exp(+iωt) phasors.
// In the tangential x,y basis use e = E_t and h = −Z₀ ẑ × H_t.
// See docs/sheets.md for the normalisation and signs of the four blocks.
import {abs, abs2, add, cis, conj, div, mul, scale, sub} from "./waves.js";
import {solveComplex} from "./scattering.js";
import {symmetric} from "./symmetric.js";

export const Z0 = 1/(299792458*8.8541878128e-12);
const pair = z => Array.isArray(z) && z.length === 2 &&
  Number.isFinite(z[0]) && Number.isFinite(z[1]);
const tabulate = (n,fn) => Array.from({length:n},(_,i)=>fn(i));
const matrix = (n,fn) => tabulate(n,i=>tabulate(n,j=>fn(i,j)));
const dot = (a,b) => a.reduce((v,z,i)=>add(v,mul(z,b[i])),[0,0]);
const apply = (A,x) => A.map(row=>dot(row,x));

function check(A,n) {
  if (!Array.isArray(A) || A.length !== n) throw new TypeError("Expected a square complex matrix");
  for (const row of A) {
    if (!Array.isArray(row) || row.length !== n) throw new TypeError("Expected a square complex matrix");
    for (const z of row) if (!pair(z)) throw new TypeError("Use finite complex pairs");
  }
}

/** Assemble dimensionless blocks acting on (e_avg, h_avg). A single
 * complex pair denotes a scalar multiple of the two-dimensional identity. */
export function tensor({electric=[0,0], magnetic=[0,0], em=[0,0], me=[0,0]} = {}) {
  const blocks = [electric,em,me,magnetic];
  for (const block of blocks) if (!pair(block)) check(block,2);
  return matrix(4,(i,j)=>{
    const block = blocks[2*(i>>1)+(j>>1)];
    const r = i%2, c = j%2;
    return pair(block) ? (r === c ? [...block] : [0,0]) : [...block[r][c]];
  });
}

/** Matched at normal incidence in vacuum. The eigenaxes are rotated
 * by angle from x towards y. All angles in radians. */
export function huygens({phaseX, phaseY=phaseX, angle=0, amplitudeX=1, amplitudeY=amplitudeX}) {
  if (![phaseX,phaseY,angle,amplitudeX,amplitudeY].every(Number.isFinite) ||
      amplitudeX<0 || amplitudeY<0 || amplitudeX>1 || amplitudeY>1)
    throw new RangeError("Use finite phases and passive field amplitudes in [0,1]");
  function load(phi,magnitude) {
    const t = scale(cis(phi),magnitude);
    const den = add([1,0],t);
    if (abs(den) < 64*Number.EPSILON)
      throw new RangeError("Transmission −1 needs an infinite balanced load");
    if (magnitude === 1) return [0,-2*Math.tan(phi/2)];
    return scale(div(sub([1,0],t),den),2);
  }
  const a = load(phaseX,amplitudeX), b = load(phaseY,amplitudeY);
  const c = Math.cos(angle), s = Math.sin(angle);
  const xy = scale(sub(a,b),c*s);
  const block = [[add(scale(a,c*c),scale(b,s*s)),xy],[xy,add(scale(a,s*s),scale(b,c*c))]];
  return tensor({electric:block,magnetic:block});
}

function admittance(n,u) {
  if (!Number.isFinite(n) || !Number.isFinite(u) || !(n>Math.abs(u)))
    throw new RangeError("Use positive indices and propagating incidence on both sides");
  const q = Math.sqrt(n-u)*Math.sqrt(n+u);
  const y = [n*(n/q),q];
  if (!y.every(x=>Number.isFinite(x) && x>0)) throw new RangeError("Unresolved admittance");
  return y;
}

// A channel is ordered Lx, Ly, Rx, Ry. Return the coefficients of
// jumps − response × averages for one incoming or outgoing unit wave.
function column(response,Y,j,incoming) {
  const sign = j<2 ? 1 : -1;
  const h = (incoming ? sign : -sign)*Y[j];
  const p = j%2;
  return tabulate(4,i=>{
    const jump = i%2 !== p ? 0 : sign*(i<2 ? h : 1);
    return sub([jump,0],scale(add(response[i][p],scale(response[i][2+p],h)),.5));
  });
}

function system(response,Y,solve) {
  const outgoing = tabulate(4,j=>column(response,Y,j,false));
  const incoming = tabulate(4,j=>column(response,Y,j,true));
  const A = matrix(4,(i,j)=>outgoing[j][i]);
  const B = matrix(4,(i,j)=>scale(incoming[j][i],-1));
  const data = solve(Float64Array.from(A.flat(2)),Float64Array.from(B.flat(2)));
  const S = matrix(4,(i,j)=>[data[8*i+2*j],data[8*i+2*j+1]]);
  check(S,4);
  let residual = 0;
  for (let j = 0; j < 4; ++j) {
    const v = S.map(row=>row[j]);
    for (let i = 0; i < 4; ++i) {
      const d = abs(sub(dot(A[i],v),B[i][j]));
      const norm = A[i].reduce((sum,x,k)=>sum+abs(x)*abs(v[k]),abs(B[i][j]));
      residual = Math.max(residual,d/(norm || 1));
    }
  }
  if (!(residual <= 1e-9)) throw new RangeError("Unresolved sheet boundary residual");
  return {S,residual};
}

// The Hermitian form has the same extrema on C⁴ as its real lift on R⁸.
function extrema(form,eigen) {
  const A = new Float64Array(64);
  for (let i = 0; i < 4; ++i) for (let j = 0; j <= i; ++j) {
    const [x,y] = form(i,j);
    A[8*i+j] = A[8*j+i] = A[8*(i+4)+j+4] = A[8*(j+4)+i+4] = x;
    if (j !== i) {
      A[8*(i+4)+j] = A[8*j+i+4] = y;
      A[8*(j+4)+i] = A[8*i+j+4] = -y;
    }
  }
  const {values} = eigen(A);
  return [values[0],values[7]];
}

/** Illuminated from one side. left,right are real refractive indices
 * with μr = 1. u = kx/k₀. Incident tangential E uses V/m. */
export function scatter({response=tensor(), incident=[[1,0],[0,0]], side="left",
  left=1, right=1, u=0, solve=solveComplex, eigen=symmetric} = {}) {
  check(response,4);
  if (!Array.isArray(incident) || incident.length !== 2 || !pair(incident[0]) || !pair(incident[1]))
    throw new TypeError("Use two complex tangential electric components");
  if (side !== "left" && side !== "right") throw new RangeError("Use left or right incidence");
  const Y = [...admittance(left,u),...admittance(right,u)];
  const start = side === "left" ? 0 : 2;
  const power = (v,offset)=>Y[offset]*abs2(v[0])+Y[offset+1]*abs2(v[1]);
  const input = power(incident,start);
  if (!Number.isFinite(input) || !(input > 0)) throw new RangeError("Expected resolved positive incident power");
  const {S,residual} = system(response,Y,solve);
  const powerScattering = matrix(4,(i,j)=>scale(S[i][j],Math.sqrt(Y[i]/Y[j])));
  const [minimumLoss,maximumLoss] = extrema((i,j)=>
    add(scale(response[i][j],.5),scale(conj(response[j][i]),.5)),eigen);
  const [,maximumGain] = extrema((i,j)=>
    dot(powerScattering.map(row=>conj(row[i])),powerScattering.map(row=>row[j])),eigen);
  const uncertainty = 256*Number.EPSILON*Math.max(Math.abs(minimumLoss),Math.abs(maximumLoss));
  const passive = minimumLoss >= -uncertainty;

  const a = tabulate(4,j=>j<start || j>=start+2 ? [0,0] : incident[j-start]);
  const b = apply(S,a);
  const reflected = b.slice(start,start+2), transmitted = b.slice(2-start,4-start);
  const R = power(reflected,start)/input, T = power(transmitted,2-start)/input;
  const e = a.map((z,j)=>add(z,b[j]));
  const h = a.map((z,j)=>scale(sub(z,b[j]),(j<2 ? 1 : -1)*Y[j]));
  const average = [e,h].flatMap(field=>tabulate(2,j=>scale(add(field[j],field[j+2]),.5)));
  const jumps = apply(response,average);
  const A = dot(average.map(conj),jumps)[0]/input;
  const balance = Math.abs(1-R-T-A);
  if (![R,T,A,minimumLoss,maximumGain,balance].every(Number.isFinite))
    throw new RangeError("Sheet power outside numeric range");
  return {reflected,transmitted,R,T,A,balance,residual,incidentFlux:input/(2*Z0),
    average,jumps,scattering:S,powerScattering,minimumLoss,passive,maximumGain};
}
