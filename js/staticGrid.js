// Internal shared domain for the real, nondispersive Yee operators.
import {createVolume} from "./volume.js";

export function staticGrid(options) {
  if (options.boundary?.includes("cpml") || options.electric?.length || options.magnetic?.length)
    throw new RangeError("Static grids require nondispersive media and PEC or periodic boundaries");
  const grid=createVolume(options);
  if (grid.ei) throw new RangeError("Static grids require real fields and zero Bloch phase");
  return grid;
}

export function coefficients({courant,eps,mu,pec}) {
  const ce = eps.map((v,i)=>pec[i]?0:courant/v), ch = mu.map(v=>-courant/v);
  if (!ce.every((x,i)=>Number.isFinite(x)&&(pec[i]||x>0)) || !ch.every(x=>Number.isFinite(x)&&x<0))
    throw new RangeError("Unresolved field coefficients");
  return {ce,ch};
}
