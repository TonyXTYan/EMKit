// Share only model parameters; the URL marker makes even an empty delta
// explicit, rather than allowing locally stored settings to leak into it.
const same=(a,b,keys)=>keys.every(k=>a[k]===b[k]);
export function settingsDelta(demo,params,settle){
 const keys=Object.keys(demo.params),base=Object.fromEntries(keys.map(k=>[k,demo.params[k].value]));
 const full=Object.fromEntries(keys.map(k=>[k,params[k]]));
 const apply=delta=>settle(demo,delta,base);
 if(!same(apply(full),full,keys))throw Error('Current parameters cannot be represented as a settings link.');
 const delta={...full};
 // Remove a key only if reconstruction is exactly equal, including
 // preset dependencies and conditional limits. Iterate to a fixed point.
 let removed;
 do{removed=false;for(const k of Object.keys(delta)){
  const trial={...delta};delete trial[k];
  if(same(apply(trial),full,keys)){delete delta[k];removed=true}
 }}while(removed);
 return delta;
}
export function settingsURL(href,delta){
 const u=new URL(href);
 for(const k of [...u.searchParams.keys()])if(k.startsWith('p.')||['state','embed'].includes(k))u.searchParams.delete(k);
 u.hash='';u.searchParams.set('state','1');
 for(const [k,v] of Object.entries(delta))u.searchParams.set('p.'+k,String(v));
 return u.toString();
}
export function readSettings(href,demo,settle){
 const q=new URL(href).searchParams;
 if(q.get('state')!=='1')return null;
 const delta=Object.create(null);
 for(const [key,value] of q){
  if(!key.startsWith('p.'))continue;
  const name=key.slice(2);
  if(!Object.hasOwn(demo.params,name)||Object.hasOwn(delta,name))throw Error('Unknown or duplicate setting: '+name);
  delta[name]=value;
 }
 const base=Object.fromEntries(Object.entries(demo.params).map(([k,p])=>[k,p.value]));
 return settle(demo,delta,base);
}
