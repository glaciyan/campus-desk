/**
 * Small arithmetic evaluator for the search bar's quick answers. A recursive
 * descent parser (no eval): numbers, + - * / ^ %, parentheses, unary minus,
 * a few functions and constants. `evaluate` returns null for anything that is
 * not a calculation, so ordinary searches never produce an answer.
 */

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  ln: Math.log,
  log: Math.log10,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Token[] | null {
  const tokens: Token[] = [];
  const re = /\s*(?:(\d+(?:[.,]\d+)?|[.,]\d+)|([a-zπ]+)|([-+*/^%()×÷·]))/giy;
  let at = 0;
  while (at < src.trim().length + (src.length - src.trimStart().length)) {
    re.lastIndex = at;
    const m = re.exec(src);
    if (!m) return src.slice(at).trim() === '' ? tokens : null;
    at = re.lastIndex;
    if (m[1] !== undefined) tokens.push({ t: 'num', v: Number(m[1].replace(',', '.')) });
    else if (m[2] !== undefined) tokens.push({ t: 'id', v: m[2].toLowerCase() });
    else tokens.push({ t: 'op', v: m[3] === '×' || m[3] === '·' ? '*' : m[3] === '÷' ? '/' : m[3] });
  }
  return tokens;
}

class Parser {
  private i = 0;
  /** True once the input used an operator, function or parentheses (a bare number is not a calculation). */
  sawOperation = false;

  constructor(private tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private isOp(v: string): boolean {
    const t = this.peek();
    return t?.t === 'op' && t.v === v;
  }

  parse(): number | null {
    const v = this.expr();
    return v !== null && this.i === this.tokens.length ? v : null;
  }

  private expr(): number | null {
    let left = this.term();
    while (left !== null && (this.isOp('+') || this.isOp('-'))) {
      const op = (this.tokens[this.i++] as { v: string }).v;
      const right = this.term();
      if (right === null) return null;
      this.sawOperation = true;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private term(): number | null {
    let left = this.unary();
    while (left !== null && (this.isOp('*') || this.isOp('/'))) {
      const op = (this.tokens[this.i++] as { v: string }).v;
      const right = this.unary();
      if (right === null) return null;
      this.sawOperation = true;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  private unary(): number | null {
    if (this.isOp('-')) {
      this.i++;
      const v = this.unary();
      return v === null ? null : -v;
    }
    if (this.isOp('+')) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  private power(): number | null {
    const base = this.postfix();
    if (base !== null && this.isOp('^')) {
      this.i++;
      const exp = this.unary(); // right-associative
      if (exp === null) return null;
      this.sawOperation = true;
      return base ** exp;
    }
    return base;
  }

  /** `50%` means 0.5. */
  private postfix(): number | null {
    let v = this.atom();
    while (v !== null && this.isOp('%')) {
      this.i++;
      this.sawOperation = true;
      v /= 100;
    }
    return v;
  }

  private atom(): number | null {
    const t = this.tokens[this.i++];
    if (!t) return null;
    if (t.t === 'num') return t.v;
    if (t.t === 'id') {
      const name = t.v === 'π' ? 'pi' : t.v;
      if (name in CONSTANTS) return CONSTANTS[name];
      const fn = FUNCTIONS[name];
      if (!fn || !this.isOp('(')) return null;
      this.sawOperation = true;
      const arg = this.atom();
      return arg === null ? null : fn(arg);
    }
    if (t.v === '(') {
      const v = this.expr();
      if (v === null || !this.isOp(')')) return null;
      this.i++;
      this.sawOperation = true;
      return v;
    }
    return null;
  }
}

export function evaluate(src: string): number | null {
  if (!/\d|pi|π/i.test(src)) return null;
  const tokens = tokenize(src);
  if (!tokens || tokens.length === 0) return null;
  const parser = new Parser(tokens);
  const value = parser.parse();
  if (value === null || !parser.sawOperation || !Number.isFinite(value)) return null;
  return value;
}

/** 10 significant digits, no trailing zeros, thousands untouched (it gets copied). */
export function formatNumber(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  return String(Number(n.toPrecision(10)));
}
