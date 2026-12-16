import u1 from './unit1.mjs';
import u2 from './unit2.mjs';
import u3 from './unit3.mjs';
import u4 from './unit4.mjs';
import u5 from './unit5.mjs';
import u6 from './unit6.mjs';
export const ced='https://apcentral.collegeboard.org/media/pdf/ap-calculus-ab-and-bc-course-and-exam-description.pdf';
export const glance='https://apcentral.collegeboard.org/media/pdf/ap-calculus-ab-bc-course-at-a-glance.pdf';
export const slug = text => text.normalize('NFKD').replace(/[\u0300-\u036f’']/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const units = [
  ['Limits and Continuity','Limits & continuity','Start with nearby values, compare one-sided behavior, and explain what continuity guarantees.',u1],
  ['Differentiation: Definition and Fundamental Properties','The derivative','Find slopes from first principles and build a reliable toolkit of derivative rules.',u2],
  ['Differentiation: Composite, Implicit, and Inverse Functions','Advanced derivatives','Differentiate nested functions, implicit curves, inverse functions, and higher-order derivatives.',u3],
  ['Contextual Applications of Differentiation','Rates in context','Interpret derivatives in real models, from motion and changing geometry to local estimates.',u4],
  ['Analytical Applications of Differentiation','Analyze functions','Use derivative signs and theorems to reason about shape, extrema, and optimization.',u5],
  ['Integration and Accumulation of Change','Integration','Accumulate signed change, connect sums to integrals, and evaluate with the Fundamental Theorem of Calculus.',u6]
].map(([title,short,desc,lessons],i)=>({id:i+1,title,short,desc,path:`/units/${i+1}/`,lessons:lessons.map((lesson,j)=>({...lesson,no:j+1,slug:slug(lesson.title),path:`/units/${i+1}/${slug(lesson.title)}/`}))}));
export const examSelection=[[2,5,6,11],[1,4,8,9],[0,4,6,10],[0,2,7,11],[0,3,8,10],[2,4,7,9]];
export const exam = Array.from({length:4},(_,round)=>units.map((unit,i)=>{
  const lesson=unit.lessons[examSelection[i][round]];
  return {...lesson.make(12+round),unit:unit.id,skill:lesson.skill};
})).flat();
