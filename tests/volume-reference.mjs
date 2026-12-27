// Exact transverse travelling wave on the periodic *discrete* grid.
// E_y=cos(ωt−kx), Z₀H_z=cos(ω(t−1/2)−k(x+1/2)), in cell/step units.
export function plane(nx=17,steps=259) {
  const shape=[nx,5,3], n=nx*15, courant=.47, k=2*Math.PI/nx;
  const omega=2*Math.asin(courant*Math.sin(k/2));
  const field=(a,t)=>Float64Array.from({length:3*n},(_,i)=>
    Math.floor(i/n)===a?Math.cos(omega*(t-(a-1)/2)-k*(i%nx+(a-1)/2)):0);
  return {shape,spacing:.001,courant,boundary:Array(3).fill("periodic"),
    initialE:field(1,0),initialH:field(2,0),expectedE:field(1,steps),expectedH:field(2,steps)};
}

// Exercise all six components and all axes, uneven weights and a PEC seam.
export function mixed(nx=11) {
  const shape=[nx,8,5], length=3*nx*8*5;
  const data=f=>Float64Array.from({length},(_,i)=>f(i));
  return {shape,spacing:.003,courant:.43,boundary:["periodic","pec","periodic"],
    eps:data(i=>1+i%7/3),mu:data(i=>1+i%3/5),
    initialE:data(i=>Math.sin(3*i)),initialH:data(i=>Math.cos(2*i)),
    pec:Uint8Array.from({length},(_,i)=>i%11===4)};
}

export function worst({e,h},{expectedE,expectedH}) {
  let err=0;
  for (let i=0;i<e.length;i++) err=Math.max(err,Math.abs(e[i]-expectedE[i]),Math.abs(h[i]-expectedH[i]));
  return err;
}
