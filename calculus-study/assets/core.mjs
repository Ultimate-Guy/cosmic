const frac=/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/;
const normalize=input=>String(input).trim().replaceAll('−','-');
export function parseNumber(input){
  const text=normalize(input);
  if(text.length>64)return NaN;
  const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  if(decimal.test(text))return Number(text);
  const m=frac.exec(text);
  if(m&&Number(m[2])!==0)return Number(m[1])/Number(m[2]);
  return NaN;
}
export function correct(input,expected,type){
  if(type==='choice')return input===expected;
  const value=parseNumber(input), target=parseNumber(expected);
  if(!Number.isFinite(value)||!Number.isFinite(target))return false;
  const given=frac.exec(normalize(input)), exact=frac.exec(normalize(expected));
  if(given&&exact)return BigInt(given[1])*BigInt(exact[2])===BigInt(exact[1])*BigInt(given[2]);
  if(given&&Number.isSafeInteger(target))return BigInt(given[1])===BigInt(target)*BigInt(given[2]);
  if(Number.isInteger(target))return value===target;
  return Math.abs(value-target)<=0.00005+Number.EPSILON*Math.abs(target);
}
export function breakdown(items){
  const result={score:0,total:items.length,units:{},skills:{}};
  for(const {ok,unit,skill} of items){
    result.score+=Number(ok);
    for(const [bucket,key] of [[result.units,unit],[result.skills,skill]]){
      const row=bucket[key]??={score:0,total:0};row.total++;row.score+=Number(ok);
    }
  }
  return result;
}
