// Three ways of checking a nonlinear optical amplitude independently.
// Run with Node 22+. No browser, plotting library or Wasm is required.
import {fileURLToPath} from "node:url";
import {kerr, nlse, nonlinearMaxwell, poling, threeWave, waves} from "@tonyxtyan/emkit";

const c=299792458, epsilon0=8.8541878128e-12, tau=2*Math.PI;
const {abs,arg,cis,div,mul,sub}=waves;

// Two equal-frequency, distinguishable lower modes at equal amplitude
// reduce to one power-normalised fundamental F with A=B=F/√2.
export function compareDoubling(fast={}) {
  const steps=256, mismatch=3, length=1.2, coupling=.7, dz=length/steps;
  const result=threeWave.threeWave({
    frequencies:[1e14,1e14,2e14], input:Float64Array.of(Math.SQRT1_2,0,Math.SQRT1_2,0,0,0),
    length, mismatch, coupling:2*coupling, steps, mix:fast.mix3
  });
  const re=[1], im=[0], r=[0], s=[0];
  for (let i=0;i<steps;i++) {
    const h=coupling*dz*waves.sinc(mismatch*dz/2);
    const theta=-mismatch*(i+.5)*dz;
    poling.exchange(re,im,r,s,h*Math.cos(theta),h*Math.sin(theta));
  }
  const [a,b,,,x,y]=result.output;
  return {
    converted:x*x+y*y,
    fundamentalError:Math.hypot(Math.SQRT2*a-re[0],Math.SQRT2*b-im[0]),
    harmonicError:Math.hypot(x-r[0],y-s[0])
  };
}

// A weak seed on a single pump. Compare the resolved three-channel ODE
// with the full Fourier envelope in the limit of negligible cascaded lines.
export function compareSidebands(steps,fast={}) {
  const pumpHz=200e12, detuningHz=2e12, seed=.0001, n=64;
  const dt=1/(n*detuningHz), beta2=-1e-26, length=.45, gamma=1;
  const mismatch=beta2*(tau*detuningHz)**2;
  const mixing=kerr.fourWave({
    frequencies:[pumpHz,pumpHz+detuningHz,pumpHz-detuningHz],degenerate:true,
    input:Float64Array.of(1,0,seed,0,0,0),length,steps,gamma,mismatch,mix:fast.mix4
  });
  const re=Float64Array.from({length:n},(_,j)=>1+seed*Math.cos(tau*j/n));
  const im=Float64Array.from({length:n},(_,j)=>-seed*Math.sin(tau*j/n));
  const {spectrum}=nlse.propagate({re,im},{
    dt,length,steps,gamma,beta:[beta2],shockTime:1/(tau*pumpHz),
    carrierOmega:tau*pumpHz,...fast
  });
  // FFT analysis uses a negative exponent. The upper sideband therefore
  // occupies bin n−1. Remove the linear phase to get the ODE envelopes.
  function error(bin,j) {
    const a=mul([spectrum.re[bin],spectrum.im[bin]],cis(-mismatch*length/2));
    return abs(sub(a,mixing.output.slice(j,j+2)))/seed;
  }
  return {steps, signalError:error(n-1,2), idlerError:error(1,4),
    gain:mixing.powers[1]/seed**2};
}

// A sinusoid crosses a slab one vacuum wavelength thick. Recover positive
// frequency amplitudes using exp(+iωt) and compare with the optical theory
// for an instantaneous, weak, matched, dispersionless cubic dielectric.
export function compareKerr(cellsPerWave,fast={}) {
  const n=cellsPerWave;
  if (!Number.isSafeInteger(n) || n<24) throw new RangeError("Use at least 24 cells per wavelength");
  const wavelength=1.55e-6, frequency=c/wavelength, eps=1, area=1e-10;
  const peak=1e8, chi3=1e-20, courant=.5;
  function measure(chi) {
    const grid=nonlinearMaxwell.createNonlinearMaxwell({
      cells:5*n+1,dz:wavelength/n,courant,source:n,
      layers:[{start:2*n,end:3*n,material:{eps,chi3:chi}}],invertD:fast.invertD
    });
    const fundamental=[0,0], third=[0,0], perCycle=n/courant;
    for (let j=0; j<18*perCycle; j++) {
      const t=j/perCycle;
      const ramp=Math.sin(Math.min(t/4,1)*Math.PI/2)**2;
      grid.step(2*courant*peak*ramp*Math.cos(tau*t));
      if (t<14) continue;
      const v=grid.e[4*n]/(2*perCycle);
      for (const [order,bin] of [[1,fundamental],[3,third]]) {
        bin[0]+=v*Math.cos(tau*t*order);
        bin[1]+=v*Math.sin(tau*t*order);
      }
    }
    return {fundamental,third};
  }
  const air=measure(0), slab=measure(chi3);
  const power=.5*epsilon0*c*area*abs(air.fundamental)**2;
  const n2=3*chi3/(4*epsilon0*c);
  const phase=kerr.coefficient({frequency,n2,area})*power*wavelength;
  const measured=arg(div(slab.fundamental,air.fundamental));
  const ratio=abs(sub(slab.third,air.third))/abs(air.fundamental);
  return {cellsPerWave,phase,measured,ratio,
    phaseRelativeError:Math.abs(measured/phase-1),thirdRelativeError:Math.abs(ratio/phase-1)};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  console.log("Equal-frequency reduction of sum-frequency generation",compareDoubling());
  console.log("Four-wave mixing compared with the fibre spectrum, errors in seed units");
  console.table([32,64,128,256].map(s=>compareSidebands(s)));
  console.log("Maxwell and Kerr predictions for the phase in rad and third-harmonic amplitude ratio");
  console.table([32,64,128].map(n=>compareKerr(n)));
}
