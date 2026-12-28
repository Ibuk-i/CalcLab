# CalcLab

[Open CalcLab in your browser](https://ibuk-i.github.io/CalcLab/). Tap **Install** to add the calculator to your device. Open it online once before using it offline. Tap **Manual** for worked examples.

### Android updates

Open **Install → Download APK** on the website or [download the latest signed CalcLab Live APK](https://github.com/Ibuk-i/CalcLab/releases/latest/download/CalcLab-Live.apk). No GitHub account is needed. This edition runs alongside earlier debug builds with separate storage. Keep the original app until you have copied any saved work you need.

To scan a problem, configure Gemini and tap the scan icon, then Camera. Allow camera access when prompted. Upload uses Android’s file picker instead. It only gives CalcLab the photo you choose.

While online, CalcLab Live checks for signed calculator files on startup and resume, at most once every 15 minutes. A downloaded update takes effect the next time the calculator starts. The current calculation is never interrupted. Offline launches use local files. If a new version fails to start, the app retries with the previous version.

Android permissions, native libraries and the updater itself still require a new APK. The content channel uses the Git history count on main as its version. Keep that history intact and retain the signing secret for existing installations.

CalcLab is a web/PWA scientific calculator with a Natural Textbook-style display. It supports advanced math modes (complex numbers, matrices/vectors, statistics, graphing, units, formulas, and more) in a fast, keyboard-friendly interface.

## Features

- **Natural textbook input/output** with KaTeX-rendered expressions
- **Live as-you-type preview** (silent for incomplete/invalid input)
- **Dual-format results**
  - Fractions/surds: exact + decimal (and mixed form when available)
  - Complex numbers: rectangular (`a + bi`) and polar (`r ∠ θ`) side-by-side
- **Angle modes:** DEG / RAD
- **Persistent history drawer**
  - Swipe/click to open
  - Tap expression/result to paste back into input
  - Inline labels/tags (e.g. `Z_th`, `I_load`)
  - Delete/clear entries (saved in localStorage)
- **Unit-aware calculations**
  - Supports SI/electrical units and prefixes (`p, n, u, m, k, M, G`)
  - Conversions with `to` (e.g. `12 V / 4.7 kohm to mA`)
  - Unit chip bar (SHIFT + OPTN)
- **Custom formulas**
  - Save/edit/delete named formulas
  - Defaults: `par(a,b) = (a*b)/(a+b)`, `xc(f,C) = 1/(2*pi*f*C)`
  - Formula calls work in calculator scope with parameter hints
- **Graph mode**
  - Plot up to 3 functions: `f(x)`, `g(x)`, `h(x)`
  - Pan/zoom/reset view
  - Trace crosshair with exact coordinates
  - Auto-detected roots, y-intercepts, intersections, and extrema
- **Math Box**
  - Dice roll (1–3 dice, custom roll counts, frequency summary)
  - Coin toss (1–3 coins, custom toss counts, heads/tails percentages)
- **More modes:** Base-N, Matrix, Complex Matrix, Vector, Equation, Inequality, Ratio, Statistics, Distribution, Spreadsheet, Table, CALC/SOLVE, CONST/CONV
- **Physical keyboard support:** Enter/`=` evaluate, Backspace delete, Escape AC, arrows navigate, `Ctrl/Cmd+Z` undo, and standard math input
- **PWA support** (installable/offline-capable after load) + Capacitor Android scaffold

## User Manual

- In-repo manual: [`CalcLab-User-Manual.pdf`](./CalcLab-User-Manual.pdf)

## Tech Stack

- React 19 + TypeScript + Vite
- mathjs (calculation engine)
- KaTeX (math rendering)
- Tailwind CSS
- vite-plugin-pwa / Workbox
- Capacitor (Android scaffold)

## Getting Started

### Prerequisites
- Node.js (LTS recommended)
- npm

### Install
```bash
npm install
```

### Run locally
```bash
npm run dev
```

### Lint
```bash
npm run lint
```

### Build
```bash
npm run build
```

### Preview production build
```bash
npm run preview
```

## Project Notes

- Main app state/UI lives in `src/App.tsx` and `src/components/`.
- Calculation/engine logic lives in `src/engine/`.
- Mode panels live in `src/modes/`.
- PWA config is in `vite.config.ts`; Capacitor config is in `capacitor.config.ts`.

## License

MIT (see [`LICENSE`](./LICENSE)).
