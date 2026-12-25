import katex from 'katex';

const CURSOR_TOKEN = '@@CURSOR@@';
const CURSOR_LATEX = '\\textcolor{#34d399}{\\htmlClass{lcd-cursor}{\\mathbf{|}}}';

/**
 * Find matching closing paren index starting after '('.
 * Returns -1 if unclosed.
 */
function findMatchingParen(s: string, openIdx: number): number {
  let depth = 1;
  for (let i = openIdx + 1; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Convert calculator expression string into Natural Textbook LaTeX.
 * Handles incomplete expressions gracefully so live typing always renders cleanly.
 */
export function exprToLatex(expr: string, cursorPos?: number): string {
  let s = expr;
  if (cursorPos !== undefined && cursorPos >= 0 && cursorPos <= s.length) {
    s = s.slice(0, cursorPos) + CURSOR_TOKEN + s.slice(cursorPos);
  }

  if (!s) return CURSOR_LATEX;

  // Replace sqrt(...) / √(...) and cbrt(...) / ∛(...) recursively when closed
  s = replaceFuncWithBraces(s, '√(', '\\sqrt{', '}');
  s = replaceFuncWithBraces(s, 'sqrt(', '\\sqrt{', '}');
  s = replaceFuncWithBraces(s, '∛(', '\\sqrt[3]{', '}');
  s = replaceFuncWithBraces(s, 'cbrt(', '\\sqrt[3]{', '}');

  // Replace ×10^(...) or ×10^token
  s = s.replace(/×10\^\(([^()]*)\)/g, '\\times 10^{$1}');
  s = s.replace(/×10\^([0-9+\-a-zA-Z.]+)/g, '\\times 10^{$1}');
  s = s.replace(/×10\^/g, '\\times 10^{}');

  // Replace ^(expr) with ^{expr}
  s = replacePowerBraces(s);

  // Replace simple fractions a/b (where a and b don't contain spaces/operators)
  s = s.replace(/([a-zA-Z0-9.π]+(?:@@CURSOR@@)?)\/([a-zA-Z0-9.π]+(?:@@CURSOR@@)?)/g, '\\frac{$1}{$2}');

  // Replace remaining operators and symbols
  s = s
    .replace(/∫\(/g, '\\int(')
    .replace(/Σ\(/g, '\\sum(')
    .replace(/d\/dx\(/g, '\\frac{d}{dx}(')
    .replace(/×/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/−/g, ' - ')
    .replace(/∠/g, ' \\angle ')
    .replace(/</g, ' \\angle ')
    .replace(/▸\s*r\s*\\angle\s*θ/g, ' \\triangleright r\\angle\\theta ')
    .replace(/▸\s*a\s*\+\s*bi/g, ' \\triangleright a+bi ')
    .replace(/▸/g, ' \\triangleright ')
    .replace(/°/g, '^\\circ ')
    .replace(/\bto\b/g, ' \\rightarrow ')
    .replace(/π/g, '\\pi ')
    .replace(/⁻¹/g, '^{-1}')
    .replace(/²/g, '^{2}')
    .replace(/³/g, '^{3}')
    .replace(/\*/g, ' \\cdot ')
    .replace(/sin⁻¹\(/g, '\\sin^{-1}(')
    .replace(/cos⁻¹\(/g, '\\cos^{-1}(')
    .replace(/tan⁻¹\(/g, '\\tan^{-1}(')
    .replace(/\bsin\(/g, '\\sin(')
    .replace(/\bcos\(/g, '\\cos(')
    .replace(/\btan\(/g, '\\tan(')
    .replace(/\blog\(/g, '\\log(')
    .replace(/\bln\(/g, '\\ln(')
    .replace(/\b[Aa]rg\(/g, '\\arg(')
    .replace(/\bConjg\(/g, '\\text{Conjg}(')
    .replace(/\bconj\(/g, '\\text{conj}(')
    .replace(/\bReP\(/g, '\\text{ReP}(')
    .replace(/\bre\(/g, '\\text{Re}(')
    .replace(/\bImP\(/g, '\\text{ImP}(')
    .replace(/\bim\(/g, '\\text{Im}(')
    .replace(/\b[Aa]bs\(/g, '\\text{Abs}(')
    .replace(/\bAns\b/g, '\\text{Ans}');

  // Replace cursor token last
  s = s.replaceAll(CURSOR_TOKEN, CURSOR_LATEX);

  return s;
}

function replaceFuncWithBraces(s: string, prefix: string, openLatex: string, closeLatex: string): string {
  let out = s;
  let idx = out.indexOf(prefix);
  let guard = 0;
  while (idx !== -1 && guard++ < 50) {
    const openParen = idx + prefix.length - 1;
    const closeParen = findMatchingParen(out, openParen);
    if (closeParen === -1) {
      // Incomplete: show open radical/root with remaining text
      const rest = out.slice(openParen + 1);
      out = out.slice(0, idx) + `${openLatex}${rest}${closeLatex}`;
      break;
    }
    const inner = out.slice(openParen + 1, closeParen);
    out = out.slice(0, idx) + `${openLatex}${inner}${closeLatex}` + out.slice(closeParen + 1);
    idx = out.indexOf(prefix, idx + openLatex.length);
  }
  return out;
}

function replacePowerBraces(s: string): string {
  let out = s;
  let idx = out.indexOf('^(');
  let guard = 0;
  while (idx !== -1 && guard++ < 50) {
    const openParen = idx + 1;
    const closeParen = findMatchingParen(out, openParen);
    if (closeParen === -1) {
      const rest = out.slice(openParen + 1);
      out = out.slice(0, idx) + `^{${rest}}`;
      break;
    }
    const inner = out.slice(openParen + 1, closeParen);
    out = out.slice(0, idx) + `^{${inner}}` + out.slice(closeParen + 1);
    idx = out.indexOf('^(', idx + 2);
  }
  // Simple ^token
  out = out.replace(/\^([a-zA-Z0-9.-]+)/g, '^{$1}');
  return out;
}

export function renderKatexHtml(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: (ctx) => ctx.command === '\\htmlClass',
    });
  } catch {
    return latex;
  }
}
