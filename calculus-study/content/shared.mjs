export const t = String.raw;
export const n = (q,a,...steps) => ({q,a,steps});
export const c = (q,a,wrong,...steps) => ({q,a,steps,wrong});
export const lesson = (title,objective,notes,mistakes,make,skill='Calculate') => ({title,objective,notes,mistakes,make,skill});
export const mistakes = (...pairs) => pairs;
export const w = (...pairs) => pairs;
// Exact arithmetic shown as a reduced integer or rational where appropriate.
export function r(a,b=1){
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!b) throw Error('Invalid rational');
  if(b<0){a=-a;b=-b;}
  let x=Math.abs(a), y=b;
  while(y){[x,y]=[y,x%y];}
  return b===x ? String(a/x) : `${a/x}/${b/x}`;
}
export function plus(x){return x<0?`- ${-x}`:`+ ${x}`;}
