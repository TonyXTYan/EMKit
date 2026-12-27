// Discrete adjoint of the real Yee step. Store only the electric changes
// on the design edges. The transposed curl needs no forward field history.
import {staticGrid} from "./staticGrid.js";
import {curl} from "./yeeCurl.js";

function vector(values,n,check=Number.isFinite) {
  if (!(Array.isArray(values)||values instanceof Float64Array) || values.length!==n)
    throw new RangeError("Invalid vector length or type");
  for (const x of values) if (!check(x)) throw new RangeError("Invalid sample");
  return Float64Array.from(values);
}
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;

// The box with an upper fill constraint has a single nonnegative
// multiplier. Use the feasible side of the final bracket.
function project(values,fill,previous,move) {
  if (!unit(fill)) throw new RangeError("Expected fill fraction in [0,1]");
  const out=new Float64Array(values.length);
  let hi=0,lo=0;
  for (const x of values) hi=Math.max(x,hi);
  const clip=t=>{
    for (let i=0;i<values.length;i++) {
      const min=previous?Math.max(0,previous[i]-move):0;
      const max=previous?Math.min(1,previous[i]+move):1;
      out[i]=Math.max(min,Math.min(max,values[i]-t));
    }
    return mean(out);
  };
  if (clip(0)<=fill) return out;
  for (let i=0;i<64;i++) {
    const mid=(hi+lo)/2;
    if (clip(mid)>fill) lo=mid;
    else hi=mid;
  }
  clip(hi);
  return out;
}

// A symmetric, mass-preserving filter. Missing neighbours reflect.
// One pair per positive face, including seams on periodic axes.
function smoothing(cells,[nx,ny,nz],boundary,amount) {
  const lookup=new Map(cells.map((p,i)=>[p,i])), pairs=[];
  if (amount) for (const [p,i] of lookup) {
    for (const [a,d,k] of [[0,1,nx],[1,nx,ny],[2,nx*ny,nz]]) {
      const edge=Math.floor(p/d)%k===k-1;
      if (edge && boundary?.[a]!=="periodic") continue;
      const j=lookup.get(p+(edge?1-k:1)*d);
      if (j!==undefined && i!==j) pairs.push([i,j]);
    }
  }
  return x=>{
    const y=x.slice();
    for (const [i,j] of pairs) {
      const delta=(x[j]-x[i])*(amount/6);
      y[i]+=delta;
      y[j]-=delta;
    }
    return y;
  };
}

/** Match sampled E traces by varying the relative permittivity at selected
 * sites. Each site ties three co-indexed Yee edges to one design density.
 * Sources add V/m after the E step, before observations. */
export function design({volume,cells,range,sources=[],receivers,steps,filter=0}) {
  if (!Number.isSafeInteger(steps)||steps<1||!unit(filter)||!Array.isArray(cells)||
      !cells.length||new Set(cells).size!==cells.length||!Array.isArray(sources)||
      !Array.isArray(receivers)||!receivers.length || !(volume.courant>0))
    throw new RangeError("Supply positive steps, a fixed Courant number, design sites and receivers");
  const [low,high]=vector(range,2), span=high-low;
  if (!(high>low&&low>0)) throw new RangeError("Expected positive increasing permittivities");
  const base=staticGrid(volume), {shape,pec,mu,courant,dt}=base;
  const size=pec.length, n=size/3, m=cells.length;
  const edges=[];
  for (const p of cells) {
    if (!Number.isInteger(p)||p<0||p>=n) throw new RangeError("Invalid design site");
    for (let i=p;i<size;i+=n) {
      if (pec[i]) throw new RangeError("Design overlaps a conductor");
      edges.push(i);
    }
  }
  const filterValues=smoothing(cells,shape,volume.boundary,filter);
  const settings={shape,spacing:base.spacing,courant,pec,mu,boundary:volume.boundary?.slice(),
    initialE:base.e,initialH:base.h};
  const edge=i=>{
    if (!Number.isInteger(i)||i<0||i>=size||pec[i]) throw new RangeError("Invalid electric edge");
    return i;
  };
  const drives=sources.map(s=>({edge:edge(s.edge),values:vector(s.values,steps)}));
  const probes=receivers.map(r=>({edge:edge(r.edge),target:vector(r.target,steps),
    weights:r.weights===undefined ? new Float64Array(steps).fill(1) :
      vector(r.weights,steps,x=>Number.isFinite(x)&&x>=0)}));
  function material(x) {
    const density=filterValues(vector(x,m,unit)), eps=base.eps.slice();
    for (let g=0;g<edges.length;g++) eps[edges[g]]=low+span*Math.min(1,Math.max(0,density[Math.floor(g/3)]));
    return eps;
  }
  // Check the worst-case CFL bound once, before optimisation.
  staticGrid({...settings,eps:material(new Float64Array(m))});

  function evaluate(x,{gradient=true}={}) {
    const eps=material(x), grid=staticGrid({...settings,eps}), {e}=grid;
    const traces=probes.map(()=>new Float64Array(steps));
    const stride=edges.length;
    const tape=gradient?new Float64Array(steps*stride):null;
    let loss=0;
    for (let t=0;t<steps;t++) {
      if (tape) for (let g=0;g<stride;g++) tape[t*stride+g]=e[edges[g]];
      grid.step();
      if (tape) for (let g=0;g<stride;g++) tape[t*stride+g]=e[edges[g]]-tape[t*stride+g];
      for (const d of drives) e[d.edge]+=d.values[t];
      for (let r=0;r<probes.length;r++) {
        const p=probes[r], sample=e[p.edge];
        traces[r][t]=sample;
        loss+=.5*p.weights[t]*(sample-p.target[t])**2;
      }
    }
    if (!Number.isFinite(loss)||!grid.e.every(Number.isFinite)||!grid.h.every(Number.isFinite))
      throw new RangeError("Non-finite design trajectory");
    if (!tape) return {loss,traces};

    const le=new Float64Array(size), lh=new Float64Array(size);
    const input=new Float64Array(size), output=new Float64Array(size), grad=new Float64Array(m);
    for (let t=steps-1;t>=0;t--) {
      for (let r=0;r<probes.length;r++) {
        const p=probes[r];
        le[p.edge]+=p.weights[t]*(traces[r][t]-p.target[t]);
      }
      for (let g=0;g<stride;g++) {
        const i=edges[g];
        grad[Math.floor(g/3)]-=span*le[i]*tape[t*stride+g]/eps[i];
      }
      // Transpose E' = M(E + S/eps curl⁻ H'). M annihilates clamped edges.
      for (let i=0;i<size;i++) input[i]=pec[i]?0:le[i]/eps[i];
      curl(input,output,...shape,-courant,true);
      for (let i=0;i<size;i++) {
        lh[i]+=output[i];
        input[i]=lh[i]/mu[i];
      }
      // Transpose H' = H − S/mu curl⁺ E, then restrict to free E edges.
      curl(input,output,...shape,-courant,false);
      for (let i=0;i<size;i++) le[i]=pec[i]?0:le[i]+output[i];
    }
    const result=filterValues(grad);
    if (!result.every(Number.isFinite)) throw new RangeError("Non-finite sensitivity");
    return {loss,traces,gradient:result};
  }

  function optimise(initial,{iterations=10,fill=1,move=.2}={}) {
    if (!Number.isSafeInteger(iterations)||iterations<0||!unit(move)||!move)
      throw new RangeError("Invalid optimisation controls");
    let x=project(vector(initial,m,unit),fill);
    const history=[];
    for (let k=0;k<=iterations;k++) {
      const {loss,gradient}=evaluate(x,{gradient:k<iterations});
      history.push({loss,fill:mean(x)});
      if (!gradient) break;
      const norm=gradient.reduce((v,g)=>Math.max(v,Math.abs(g)),0);
      if (norm===0) break;
      let accepted=false;
      for (let scale=move;scale>=move*2**-20 && scale>0;scale/=2) {
        const trial=project(x.map((v,i)=>v-scale*(gradient[i]/norm)),fill,x,scale);
        const slope=trial.reduce((v,t,i)=>v+(t-x[i])*gradient[i],0);
        if (!(slope<0)) break;
        const next=evaluate(trial,{gradient:false}).loss;
        if (next<loss && next<=loss+1e-4*slope) {
          x=trial;
          accepted=true;
          break;
        }
      }
      if (!accepted) break;
    }
    return {density:x,eps:material(x),history};
  }
  return {dt,evaluate,material,optimise};
}
