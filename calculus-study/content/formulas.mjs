import {t} from './shared.mjs';
export default [
 ['Limits & continuity',[
 t`$\lim_{x\to a} f(x)=L$ when both one-sided limits equal $L$. Continuity at $a$ also requires $f(a)=L$. Use the appropriate side at an endpoint.`,
 t`Squeeze: if $g\le f\le h$ near $a$ and $\lim g=\lim h=L$, then $\lim f=L$.`,
 t`IVT: if $f$ is continuous on $[a,b]$, it attains every value between $f(a)$ and $f(b)$.`]],
 ['Derivative rules',[
 t`$f'(a)=\lim_{h\to0}\frac{f(a+h)-f(a)}{h}$. For a secant, use $\frac{f(b)-f(a)}{b-a}$.`,
 t`$(x^n)'=nx^{n-1}$ where defined. $(fg)'=f'g+fg'$; $(f/g)'=(f'g-fg')/g^2$ for $g\ne0$.`,
 t`$(\sin x)'=\cos x$, $(\cos x)'=-\sin x$, $(\tan x)'=\sec^2x$, $(\cot x)'=-\csc^2x$.`,
 t`$(\sec x)'=\sec x\tan x$, $(\csc x)'=-\csc x\cot x$, $(e^x)'=e^x$, $(\ln x)'=1/x$ for $x>0$.`]],
 ['Composition & inverses',[
 t`$(f\circ g)'(x)=f'(g(x))g'(x)$. For implicit equations, multiply derivatives of expressions in $y$ by $dy/dx$.`,
 t`$(f^{-1})'(b)=1/f'(a)$ if $f(a)=b$ and a differentiable inverse exists with $f'(a)\ne0$.`,
 t`$(\arcsin u)'=u'/\sqrt{1-u^2}$ and $(\arccos u)'=-u'/\sqrt{1-u^2}$ for $|u|<1$; $(\arctan u)'=u'/(1+u^2)$.`]],
 ['Rates & approximation',[
 t`$v=s'$, $a=v'$, speed $=|v|$. At nonzero velocity, same signs of $v$ and $a$ mean speed increases; opposite signs mean it decreases.`,
 t`$L(x)=f(a)+f'(a)(x-a)$. In related rates differentiate in time before substituting changing quantities.`,
 t`L’Hospital: for $0/0$ or infinite over infinite, take $\lim(f'/g')$ when its limit exists and the rule’s derivative hypotheses hold.`]],
 ['Shape & extrema',[
 t`MVT: continuous on $[a,b]$, differentiable on $(a,b)$: $f'(c)=(f(b)-f(a))/(b-a)$ for some interior $c$.`,
 t`EVT: continuity on $[a,b]$ guarantees both absolute extrema. Compare endpoints and interior critical points.`,
 t`$f'>0$ increases; $f'<0$ decreases. At a critical point, $+\to-$ gives a local max; $-\to+$ gives a local min.`,
 t`$f''>0$ is concave up; $f''<0$ is concave down. Check for a concavity change to find an inflection point. At $f'=0$, the second derivative test is inconclusive when $f''=0$.`]],
 ['Integration & accumulation',[
 t`$\int_a^b f(x)\,dx=\lim\sum f(x_i^*)\Delta x_i$ as the mesh tends to zero, for continuous $f$. Trapezoid contribution: $\Delta x(f_L+f_R)/2$.`,
 t`$\frac{d}{dx}\int_a^{g(x)} f(t)\,dt=f(g(x))g'(x)$ for continuous $f$ and differentiable $g$. If $F'=f$, then $\int_a^b f=F(b)-F(a)$.`,
 t`$\int x^n\,dx=x^{n+1}/(n+1)+C$ on intervals where the powers are defined ($n\ne-1$); $\int dx/x=\ln|x|+C$.`,
 t`$\int \cos x\,dx=\sin x+C$; $\int\sin x\,dx=-\cos x+C$; $\int e^x\,dx=e^x+C$. Substitution: change both bounds, or switch back to $x$.`]]
];
