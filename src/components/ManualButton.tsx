import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, Search, X } from 'lucide-react';
import type { CalcMode } from '../engine/types';

type Guide = [title: string, steps: string[], example: string];

const modes: Record<CalcMode, Guide> = {
  CALCULATE: [
    '1 · Calculate',
    [
      'Tap MENU, then Calculate. Enter a calculation with the keypad. Use parentheses to group terms, then tap =.',
      'For a stacked fraction, tap a/b, enter 90+10, tap ↓, enter 30+45 and tap = for 4/3. Use ↑ and ↓ to switch rows. Tap → at the end of the denominator to continue outside the fraction.',
      'Already entered 90+30? Tap a/b once to put 30 above the bar. Tap it again before entering the denominator to put the entire sum above the bar.',
      'Tap Ans to reuse the last answer. S⇔D cycles through available exact, mixed and decimal forms. ENG displays powers of ten in steps of three.',
      'For a positive component value, tap E24 to compare nearby standard resistor or capacitor values. Check the percentage error before choosing.',
    ],
    '(15 + 7) ÷ (3² − 5) = 5.5',
  ],
  COMPLEX: [
    '2 · Complex',
    [
      'Tap ALPHA then ENG to enter i. Put each complex number in parentheses before multiplying or dividing.',
      'Tap = to see rectangular and polar forms. Tap Phasor to plot the result. Tap the arrow for its magnitude and angle.',
      'For a polar input, select the angle unit first. The phasor plot labels angles in degrees.',
    ],
    '(3 + 4i) ÷ (2 − i) = 0.4 + 2.2i',
  ],
  BASE_N: [
    '3 · Base-N',
    [
      'Choose BIN for binary, OCT for octal, DEC for decimal or HEX for hexadecimal.',
      'Use a prefix to specify the input base independently of the display. Use b, o, d or h before the digits. Enter whole numbers and tap =.',
      'Leading zeros pad the display. Negative values use two’s complement.',
    ],
    'Choose HEX and enter b1010010. The result is 52 in hexadecimal, or 82 in decimal.',
  ],
  MATRIX: [
    '4 · Matrix',
    [
      'Choose MatA, set its rows and columns, then fill the cells. Define MatB the same way for a product. Matrices can be up to 4 × 4.',
      'In the calculation view, insert MatA × MatB and tap =. The column count of MatA must equal the row count of MatB.',
      'For a determinant, use Det(MatA). Only square matrices have determinants. A zero determinant means there is no inverse.',
    ],
    'MatA with rows [1, 2] and [3, 4] times the column [5, 6] gives the column [17, 39].',
  ],
  COMPLEX_MATRIX: [
    '5 · Complex Matrix',
    [
      'For a circuit written as A × x = b, enter the complex coefficients in the square matrix and the right side in a single column. Keep the unknowns in the same order in each row.',
      'Open Phasor, choose the system size and fill A and b. Tap Solve Ax=b. Read x in the same order. Tap Phasor Plot to compare the solutions. Explain sends the phasor values to Gemini.',
    ],
    'With A = [[1, 0], [0, 2]] and b = [[3 + i], [8]], the solution is x₁ = 3 + i and x₂ = 4.',
  ],
  VECTOR: [
    '6 · Vector',
    [
      'Choose VctA and enter two or three components. Set up VctB with the same dimension.',
      'In the calculation view, use · for a scalar dot product or × for a cross product of two 3D vectors. Use Angle(VctA,VctB) for the angle between nonzero vectors.',
    ],
    'For (1, 0, 0) and (0, 1, 0), the dot product is 0 and the cross product is (0, 0, 1).',
  ],
  EQUATION: [
    '7 · Equation',
    [
      'Tap Polynomial and choose the degree. Move every term to the left so the right side is zero. Enter coefficients from highest power to constant, including zeros for missing powers. Tap Solve Roots.',
      'Tap Simul Linear and select the number of unknowns. Enter one row per equation, ending each row with the right-hand side. Tap Solve System.',
    ],
    'For 2x² − 7x + 3 = 0 enter 2, −7, 3. The roots are 3 and 0.5. For 2x + 3y = 13 and 3x − 2y = 0 enter rows [2, 3, 13] and [3, −2, 0]. You get x = 2 and y = 3.',
  ],
  FORMULAS: [
    '8 · Formulas',
    [
      'Tap New. Enter a short name, comma-separated parameters and an expression using those parameters. Tap Save, then Insert to start a new calculation. Enter arguments in the same order, using SHIFT then ) for each comma. Close with ) and tap =.',
      'For Smart Formula Finder, type a concept and tap Find. Review the units, enter values or paste from history, then use the result or save the formula for offline use.',
    ],
    'Name vdiv, parameters vin,r1,r2, expression vin*r2/(r1+r2). With 12 V and two equal resistors, vdiv(12,1000,1000) gives 6 V.',
  ],
  STATISTICS: [
    '9 · Statistics',
    [
      'Choose 1-Var. Enter each observation in its own row. With Freq on, use 1 for each single observation. Tap Summary. Read x̄ for the mean, σx for population spread or sx for sample spread.',
      'For regression, select a model and enter each x and its corresponding y on the same row.',
    ],
    'For 2, 4, 6 the mean is 4 and the sample standard deviation is 2.',
  ],
  DISTRIBUTION: [
    'A · Distribution',
    [
      'Choose Normal for continuous measurements, Binomial for successes in a fixed number of trials or Poisson for event counts.',
      'For discrete distributions, PD gives the probability of exactly x events and CD gives the probability of at most x. Enter probabilities from 0 to 1. For a normal interval use CD with lower and upper limits.',
    ],
    'For exactly two heads in three fair tosses, choose Binom PD → Variable with x = 2, N = 3 and p = 0.5. The probability is 0.375.',
  ],
  SPREADSHEET: [
    'B · Spreadsheet',
    [
      'Tap a cell in the 5 × 45 grid and enter a number. Start a formula with = and use column letters and row numbers for references.',
      'When filling a range, use $A$1 to keep a reference fixed. A1 changes relative to the destination.',
    ],
    'Put 2, 4 and 6 in A1 through A3. Enter =Sum(A1:A3) in B1 to get 12.',
  ],
  TABLE: [
    'C · Table',
    [
      'Enter an expression in x for f(x). Add g(x) to compare two functions. Enter the start, end and step, then tap Gen.',
      'Use a larger step if the range produces too many rows. Table and Graph share f and g.',
    ],
    'For x^2 with start −1, end 1 and step 1, the values are 1, 0, 1.',
  ],
  INEQUALITY: [
    'D · Inequality',
    [
      'Move all terms to the left. Choose degree 2, 3 or 4 and the comparison sign. Enter coefficients in descending order.',
      'Use ≤ or ≥ when the endpoints count. A strict < or > excludes roots.',
    ],
    'For x² − 4 < 0 choose degree 2 and <. Enter 1, 0, −4. The answer is −2 < x < 2.',
  ],
  RATIO: [
    'E · Ratio',
    [
      'Select the form that places X in the missing position. Enter the three known values in the displayed order.',
      'Convert matching quantities to the same units before entering them.',
    ],
    'For 2 ∶ 3 = X ∶ 12, the second quantity grew by a factor of 4, so X = 8.',
  ],
  GRAPH: [
    'F · Graph',
    [
      'Enter up to four expressions in x using f, g, h and k. Enter only the right side. Clear unused fields.',
      'Try ∫(x^2,0,1) for the shaded region and signed area, or d/dx(x^2,1) for the dashed tangent. Edit the limits or point to recalculate. Plot value shows the constant answer. Explain graph sends the expressions and graph details to Gemini only when tapped.',
      'For trigonometric curves, select RAD for radians. Drag to pan and adjust zoom to see the range you need. Use trace to read coordinates and look for roots or intersections.',
    ],
    'Plot sin(x) and cos(x) in RAD. Near x = 0.7854 both have y ≈ 0.7071. In DEG the same crossing is at x = 45.',
  ],
  MATH_BOX: [
    'G · Math Box',
    [
      'Choose dice or coins. Set the number of trials and run the simulation. Compare the counts for each outcome.',
      'Repeat with more trials to compare observed frequencies with theoretical probabilities.',
    ],
    'Choose Coin Toss and 1 coin. Type 100 in the Tosses field and tap Toss 1 Coin × 100. Heads and tails should total 100. The chance of heads is 50% on each toss, so the count can vary.',
  ],
};

const help: Guide[] = [
  [
    'Keypad, editing and history',
    [
      'Tap MENU to change modes. SHIFT selects the secondary label above a key. ALPHA enters its letter or symbol. In a form, tap the field you want to edit first.',
      'Move with ◀ and ▶. DEL removes a character. SHIFT then DEL undoes an edit. AC clears the current entry.',
      'In Calculate or Complex, use ▲ for older calculations and ▼ for newer ones. Edit a recalled expression and tap = to calculate again.',
    ],
    'To square a sum, tap ( 2 + 3 ) then x² and =. You should see 25.',
  ],
  [
    'Angles, units and constants',
    [
      'Tap DEG or RAD to switch between degrees and radians. One full turn is 360 degrees or 2π radians. Tapping a suggested switch recalculates the expression.',
      'Use SHIFT then OPTN for units, SHIFT then 7 for constants and SHIFT then 8 for conversions. Use compatible units on both sides.',
    ],
    'sin(30) in DEG and sin(π ÷ 6) in RAD both give 0.5.',
  ],
  [
    'Memory, CALC and SOLVE',
    [
      'Calculate a value, tap STO and select a variable. Use SHIFT then STO for RCL to recall it. M+ adds to memory and SHIFT then M+ subtracts.',
      'Use ALPHA then ) for x. Enter an expression with a variable and tap CALC to substitute values. Use SHIFT then CALC for SOLVE. Give a starting value near the root you want.',
    ],
    'Enter x² − 9, tap SHIFT then CALC, set the guess to 2 and tap Solve x to find 3. Repeat with −2 to find −3. Use Equation for all polynomial roots.',
  ],
  [
    'Calculus and scientific notation',
    [
      'In Calculate, tap ∫ for an integral or SHIFT then ∫ for d/dx. Use ◀, ▶ and DEL to edit the example already filled in. Keep the commas. Enter the function first, then both limits for an integral or the evaluation point for a derivative. Use RAD for standard trigonometric calculus.',
      'For powers of ten, enter the significant digits, tap ×10ˣ and enter the signed exponent.',
    ],
    '∫(x^3,0,2) gives 4. d/dx(x^3+2*x,3) gives 29. The number 3.6 × 10⁻⁵ equals 0.000036.',
  ],
  [
    'Camera and photo upload',
    [
      'Set up Gemini first. In Calculate, tap the camera icon. Take a picture or choose an image. Include just one problem, keep fractions and exponents clear and rotate sideways uploads before sending.',
      'Check every digit, sign and angle unit in the editable result or review. Tap = for a calculation or confirm the suggested mode. Opening a scanned graph replaces the current curves.',
      'Scanned matrices are temporary. Only transpose a row if you intended a column. For symbolic integrals, check the answer by differentiating. Numerical checks cannot prove an identity.',
    ],
    'Try a photo of 2x² − 7x + 3 = 0. Open Equation and check the coefficients 2, −7, 3 before solving.',
  ],
  [
    'Gemini, Steps and reports',
    [
      'Tap the sparkles beside Manual. Follow Get a free API key, sign in to Google and create a key. Paste it into CalcLab and tap Save & Test. Clear removes the saved key from this installation.',
      'The manual and regular calculations work offline. Smart requests use the internet and send relevant inputs or images to Google with your key. Keep your key private and crop out personal information.',
      'Tap Steps for a derivation or Fix to apply a suggested correction. Verify the math. Use Copy for Report to copy Markdown and LaTeX, including loaded steps when open.',
    ],
    'For a report without AI, calculate 12 + 30, copy the report and paste it into your document. Check that the result is 42.',
  ],
  [
    'Troubleshooting and saved data',
    [
      'Syntax Error often means a missing bracket, operator or argument. For Math Error check for division by zero or a value outside the function’s domain. Use Complex for imaginary answers.',
      'If a graph looks flat, check the angle unit and zoom. If a scan fails, check the connection and photo orientation. If camera permission is blocked, allow it in Android app settings or choose an existing photo.',
      'History, saved formulas and settings live on this device. Copy important work before clearing app data or uninstalling. If Gemini is busy or rate limited, wait before trying again.',
    ],
    '√(−1) gives i in both Calculate and Complex. To plot it, open MENU → Complex, evaluate it and tap Phasor.',
  ],
];

export function ManualButton({ mode }: { mode: CalcMode }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex cursor-pointer items-center gap-1 rounded-lg border border-lab-border px-2 py-2 text-xs font-semibold cl-brand-name"
        onClick={() => setVisible(true)}
      >
        <BookOpen size={15} /> Manual
      </button>
      {visible && <Manual mode={mode} onClose={() => setVisible(false)} />}
    </>
  );
}

function Manual({ mode, onClose }: { mode: CalcMode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(modes[mode][0]);
  const current = modes[mode];
  const groups: [string, Guide[]][] = [
    ['Current mode', [current]],
    ['How to', help],
    ['Other modes', Object.values(modes).filter((entry) => entry !== current)],
  ];
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = (entry: Guide) =>
    terms.every((term) => entry.flat().join(' ').toLowerCase().includes(term));
  function search(value: string) {
    setQuery(value);
    setOpen('');
    list.current?.scrollTo(0, 0);
  }
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="manual-title"
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[min(32rem,94vw)] rounded-2xl border border-lab-border bg-lab-screen text-sm text-lab-soft shadow-2xl backdrop:bg-lab-deep/70"
    >
      <div className="flex h-[86dvh] max-h-[44rem] flex-col">
        <div className="shrink-0 border-b border-lab-border p-4">
          <div className="flex items-center justify-between">
            <h2 id="manual-title" className="flex items-center gap-2 text-lg font-bold text-lab-ink">
              <BookOpen size={20} /> CalcLab manual
            </h2>
            <button
              type="button"
              aria-label="Close manual"
              className="cursor-pointer rounded-lg p-2 hover:bg-lab-action"
              onClick={() => {
                dialog.current?.close();
                onClose();
              }}
            >
              <X size={20} />
            </button>
          </div>
          <label className="mt-2 flex items-center gap-2 rounded-xl border border-lab-border bg-lab-deep px-3 focus-within:border-lab-ink">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search manual"
              placeholder="Search modes, keys or examples"
              value={query}
              onChange={(event) => search(event.target.value)}
              className="min-w-0 flex-1 bg-transparent py-3 text-base text-lab-ink outline-none"
            />
          </label>
        </div>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
          {groups.map(([heading, entries]) => {
            const results = entries.filter(matches);
            return (
              results.length > 0 && (
                <section key={heading}>
                  <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-widest">{heading}</h3>
                  {results.map(([title, steps, example]) => (
                    <div key={title} className="mb-2 rounded-xl border border-lab-border">
                      <button
                        type="button"
                        aria-expanded={open === title}
                        onClick={(event) => {
                          setOpen(open === title ? '' : title);
                          const button = event.currentTarget;
                          requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }));
                        }}
                        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 px-3 text-left font-semibold text-lab-ink"
                      >
                        {title}
                        <ChevronDown size={16} className={open === title ? 'rotate-180' : ''} />
                      </button>
                      {open === title && (
                        <div className="px-3 pb-3 leading-relaxed">
                          <ol className="list-decimal space-y-2 pl-5">
                            {steps.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                          <div className="mt-3 rounded-lg bg-lab-deep p-3 text-lab-ink [overflow-wrap:anywhere]">
                            <strong className="mb-1 block text-xs uppercase tracking-wider">Try it</strong>
                            {example}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              )
            );
          })}
          {!groups.some(([, entries]) => entries.some(matches)) && (
            <p className="py-6 text-center">
              No matching topics.{' '}
              <button type="button" className="cursor-pointer underline" onClick={() => search('')}>
                Show all topics
              </button>
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
