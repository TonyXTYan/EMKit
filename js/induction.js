// SI. Positive currents enter the marked terminals. M carries the winding sign.
export function coupledStep({L1,L2,M,R1,R2,i1,i2,dt,v1=0,v2=0,dFlux1=0,dFlux2=0}) {
  if (![L1,L2,M,R1,R2,i1,i2,dt,v1,v2,dFlux1,dFlux2].every(Number.isFinite) ||
      L1<=0 || L2<=0 || dt<=0 || R1<0 || R2<0 || !(L1*L2>M*M))
    throw new RangeError("Expected positive definite inductance, passive loads and positive step");
  // Solve for increments to retain small changes near equilibrium.
  const a = L1+dt*R1/2, b = L2+dt*R2/2, det = a*b-M*M;
  const u = dt*(v1-R1*i1)-dFlux1, w = dt*(v2-R2*i2)-dFlux2;
  const x = (b*u-M*w)/det, y = (a*w-M*u)/det;
  const p = i1+x/2, q = i2+y/2;
  const j = i1+x, k = i2+y;
  const result = {i1:j,i2:k,emf1:-(dFlux1+M*y)/dt,emf2:-(dFlux2+M*x)/dt,
    energy:(L1*j*j+L2*k*k)/2+M*j*k,heat:dt*(R1*p*p+R2*q*q),
    work:(dt*v1-dFlux1)*p+(dt*v2-dFlux2)*q};
  if (!Number.isFinite(det) || !Object.values(result).every(Number.isFinite))
    throw new RangeError("Unresolved circuit");
  return result;
}
