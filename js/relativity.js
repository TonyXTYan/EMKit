// Local field measurements in right-handed inertial frames, SI units.
// The primed observer travels with +velocity in the unprimed frame.
// See docs/relativity.md for timing, singularities and precision limits.
export const c = 299792458;
export const epsilon0 = 8.8541878128e-12;
const coulomb = 1 / (4*Math.PI*epsilon0);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale = (a,k) => [a[0]*k,a[1]*k,a[2]*k];

function vector(v,name) {
  if (v?.length!==3 || ![0,1,2].every(i=>Number.isFinite(v[i]))) {
    throw new TypeError(name+' must have three finite components');
  }
}
function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError('Expected a finite, representable quantity');
  return x;
}
function checked(v) {
  if (!v.every(Number.isFinite)) throw new RangeError('Vector outside the numerical range');
  return v;
}
function motion(velocity) {
  vector(velocity,'Velocity');
  const beta = [velocity[0]/c,velocity[1]/c,velocity[2]/c];
  const inverseSquare = 1-dot(beta,beta);
  if (!(inverseSquare>8*Number.EPSILON)) throw new RangeError('Velocity must be resolvably subluminal');
  const gamma = 1/Math.sqrt(inverseSquare);
  return {beta,inverseSquare,gamma,alpha:gamma/(gamma+1)};
}
function separation(r) {
  const distance=finite(Math.hypot(...r));
  if (!distance) throw new RangeError('The field is singular at the point charge');
  return {distance,direction:checked(scale(r,1/distance))};
}

/** Passive boost at one event. E in V/m, B in tesla, velocity in m/s. */
export function boostFields(E,B,velocity) {
  vector(E,'Electric field'); vector(B,'Magnetic field');
  const {beta,gamma,alpha}=motion(velocity);
  if (gamma===1 && beta.every(x=>x===0)) return {E:Array.from(E),B:Array.from(B)};
  // The nested cross products leave parallel components untouched in
  // exact arithmetic, avoiding subtraction of two large parallel terms.
  const F=scale(B,c);
  const electric=cross(beta,sub(F,scale(cross(beta,E),alpha)));
  const magnetic=cross(beta,add(E,scale(cross(beta,F),alpha)));
  return {
    E:checked(add(E,scale(electric,gamma))),
    B:checked(scale(sub(F,scale(magnetic,gamma)),1/c))
  };
}

/** Events measured from coincident origins. Time in seconds, position in metres. */
export function boostEvent({time,position},velocity) {
  vector(position,'Position'); finite(time);
  const {beta,gamma,alpha}=motion(velocity);
  const projection=dot(beta,position);
  return {
    time:finite(gamma*(time-projection/c)),
    position:checked(add(position,scale(beta,gamma*(alpha*projection-c*time))))
  };
}

/** E² − c² B² in (V/m)², and E·B in V T/m. */
export function fieldInvariants(E,B) {
  vector(E,'Electric field'); vector(B,'Magnetic field');
  const F=scale(B,c);
  return {electricMinusMagnetic:finite(dot(E,E)-dot(F,F)),dot:finite(dot(E,B))};
}

// Relative displacement at the observation time. Source motion is uniform
// for all time. Store the light-travel interval separately from absolute time.
function history({position,velocity,epoch=0},point,time) {
  vector(position,'Source position'); vector(point,'Observer position');
  const {beta,inverseSquare}=motion(velocity);
  const now=add(position,scale(velocity,finite(time)-finite(epoch)));
  const {distance,direction}=separation(sub(point,now));
  const z=dot(direction,beta);
  const root=Math.hypot(z,Math.sqrt(inverseSquare));
  // Solve (1−β²)L² − 2(r·β)L − |r|² = 0 for L = c(t−tᵣ)>0.
  // Rationalise the positive root for a receding source.
  const L=finite(distance*(z<0 ? 1/(root-z) : (root+z)/inverseSquare));
  const delay=L/c;
  if (!delay) throw new RangeError('Unresolved light-travel interval');
  const event={
    time:finite(time-delay), delay, distance:L,
    position:checked(sub(now,scale(beta,L))),
    direction:checked(add(beta,scale(direction,distance/L))),
    velocity:Array.from(velocity)
  };
  return {event,distance,direction,root,beta,inverseSquare};
}

/** Intersect the past light cone with a uniformly moving worldline. */
export function retardedEvent(source,point,time) {
  return history(source,point,time).event;
}

/** Uniformly moving point charge. Use the instantaneous separation form of
 * the exact retarded field to avoid subtracting nearly coincident directions. */
export function movingChargeField(source,point,time) {
  const {event,distance,direction,root,beta,inverseSquare}=history(source,point,time);
  const amplitude=coulomb*finite(source.charge)*inverseSquare/root**3/distance/distance;
  const E=checked(scale(direction,amplitude));
  return {E,B:checked(scale(cross(beta,E),1/c)),event};
}

// Geometry shared by the potentials and fields at the light-cone arrival.
function lightCone({charge,position,velocity,time},point) {
  vector(position,'Retarded position'); vector(point,'Observer position');
  const {beta,inverseSquare}=motion(velocity);
  const {distance:R,direction:n}=separation(sub(point,position));
  const delta=sub(n,beta);
  // κ = 1−n·β, rearranged to stay positive near forward beaming.
  const kappa=(inverseSquare+dot(delta,delta))/2;
  const delay=R/c;
  if (!delay) throw new RangeError('Unresolved light-travel interval');
  const arrivalTime=finite(finite(time)+delay);
  return {beta,inverseSquare,R,n,delta,kappa,delay,arrivalTime,weight:coulomb*finite(charge)};
}

/** Retarded potentials in the Lorenz gauge. φ in V and A in T m. */
export function lienardWiechertPotentials(event,point) {
  const {beta,R,kappa,delay,arrivalTime,weight}=lightCone(event,point);
  const phi=finite(weight/kappa/R);
  return {phi,A:checked(scale(beta,phi/c)),delay,arrivalTime};
}

/** Fields from a supplied retarded source state, at its light-cone arrival.
 * The caller supplies coordinate acceleration, in m/s² in the same frame. */
export function lienardWiechert(event,point) {
  const {acceleration}=event;
  vector(acceleration,'Retarded acceleration');
  const {inverseSquare,R,n,delta,kappa,delay,arrivalTime,weight}=lightCone(event,point);
  const common=weight/kappa**3/R;
  const velocityField=checked(scale(delta,common*inverseSquare/R));
  const radiationField=checked(scale(cross(n,cross(delta,acceleration)),common/(c*c)));
  const E=checked(add(velocityField,radiationField));
  const B=checked(scale(cross(n,E),1/c));
  return {E,B,velocityField,radiationField,delay,arrivalTime};
}
