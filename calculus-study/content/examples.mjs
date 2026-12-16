import {t,n} from './shared.mjs';
// Additional worked examples connect skills the lesson generators teach separately.
export default {
 '/units/1/factoring-and-conjugates/': [n(
  t`Choose a method for $\lim_{x\to 2}(x^2-4)/(x-2)$ and evaluate it. Why would direct substitution fail?`,4,
  t`Substitution gives $0/0$, which is indeterminate, not the value of the limit.`,
  t`The numerator is a difference of squares, so factor rather than looking for a radical conjugate. When $x\ne2$, the quotient equals $x+2$.`,
  t`The simplified expression is continuous at $2$, so the limit is $4$.`
 )],
 '/units/1/continuity-at-a-point-and-on-an-interval/':[n(
  t`Let $f(x)=\sqrt{x-2}$ for $2\le x\le6$. How many points of discontinuity does $f$ have on $[2,6]$?`,0,
  t`At an interior point, the input of the square root is positive and the composition is continuous.`,
  t`At $x=2$, the right-hand limit is $0=f(2)$. At $x=6$, the left-hand limit is $2=f(6)$.`,
  `Continuity on the closed interval calls for one-sided limits at the endpoints. Both match the function values.`
 )],
 '/units/5/connect-the-graphs-of-f-f-and-f/':[n(
  t`A function satisfies $f'(x)=2x$ and $f(0)=1$. Sketch a possible $f$ and find $f(2)$.`,5,
  t`The slopes are negative to the left of zero, zero at zero, and positive to the right. The sketch should fall, flatten at $(0,1)$, and rise.`,
  t`Because $f''(x)=2$, the sketch must stay concave up. The curve $f(x)=x^2+1$ satisfies both given conditions.`,
  t`To check uniqueness, subtract $x^2+1$ from $f$. The difference has derivative zero everywhere and is zero at zero, so the Mean Value Theorem makes the difference identically zero. Thus $f(2)=5$.`
 )],
 '/units/6/complete-the-square-and-choose-a-technique/':[n(
  t`Choose a method to evaluate $\int_0^2 2x/(x^2+4)\,dx$. Enter the integer $N$ such that the result is $\ln N$.`,2,
  t`The numerator is the derivative of the denominator, so start with substitution instead of completing the square.`,
  t`Let $u=x^2+4$ so $du=2x\,dx$. The new bounds are $4$ and $8$.`,
  t`The transformed integral is $\int_4^8 du/u=\ln 8-\ln 4=\ln 2$.`
 )]
};
