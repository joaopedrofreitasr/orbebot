/**
 * Compila a expressão de um gráfico (ex.: "x^2 - 4", "2sin(x)") numa função
 * de x, SEM eval nem new Function: tokenizador + parser recursivo + árvore.
 *
 * Gramática (da menor para a maior precedência):
 *   expr    := term (("+" | "-") term)*
 *   term    := unary (("*" | "/" | implícito) unary)*
 *   unary   := ("+" | "-") unary | power
 *   power   := primary ("^" unary)?          (associa à direita: 2^3^2 = 2^9)
 *   primary := número | "x" | constante | função "(" expr ")" | "(" expr ")"
 *
 * Multiplicação implícita: "2x", "3(x+1)", "x(x-1)", "(x+1)(x-1)", "2pi", "2sin(x)".
 * Note que -x^2 = -(x^2), como na matemática.
 */

export class PlotFnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlotFnError";
  }
}

const FUNCTIONS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
} as const satisfies Record<string, (v: number) => number>;

const CONSTANTS = { pi: Math.PI, e: Math.E } as const;

type FunctionName = keyof typeof FUNCTIONS;
type ConstantName = keyof typeof CONSTANTS;

const MAX_LENGTH = 120;
const MAX_DEPTH = 40;

type Token =
  | { kind: "num"; value: number }
  | { kind: "x" }
  | { kind: "const"; name: ConstantName }
  | { kind: "fn"; name: FunctionName }
  | { kind: "op"; op: "+" | "-" | "*" | "/" | "^" }
  | { kind: "lparen" }
  | { kind: "rparen" };

type Node =
  | { kind: "num"; value: number }
  | { kind: "x" }
  | { kind: "neg"; arg: Node }
  | { kind: "bin"; op: "+" | "-" | "*" | "/" | "^"; left: Node; right: Node }
  | { kind: "call"; name: FunctionName; arg: Node };

function isFunctionName(s: string): s is FunctionName {
  return Object.hasOwn(FUNCTIONS, s);
}

function isConstantName(s: string): s is ConstantName {
  return Object.hasOwn(CONSTANTS, s);
}

/** Normaliza variações que o Claude ou o aluno podem escrever. */
function normalize(src: string): string {
  return src
    .toLowerCase()
    .replace(/[−–—]/g, "-") // − – —
    .replace(/[·×⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/,/g, ".") // vírgula decimal brasileira
    .replace(/\s+/g, "");
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i] as string;

    if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+\.?\d*|\.\d+)/.exec(src.slice(i));
      if (!m) throw new PlotFnError(`Número inválido perto de "${src.slice(i, i + 6)}".`);
      tokens.push({ kind: "num", value: Number(m[0]) });
      i += m[0].length;
      continue;
    }

    if (/[a-z]/.test(ch)) {
      const word = (/^[a-z]+/.exec(src.slice(i)) as RegExpExecArray)[0];
      // Separa palavras coladas: "xsin" -> x, sin ; "pix" -> pi, x.
      let rest = word;
      while (rest.length > 0) {
        const fn = Object.keys(FUNCTIONS).find((f) => rest.startsWith(f));
        const cn = Object.keys(CONSTANTS).find((c) => rest.startsWith(c));
        if (fn && isFunctionName(fn)) {
          tokens.push({ kind: "fn", name: fn });
          rest = rest.slice(fn.length);
        } else if (cn && isConstantName(cn)) {
          tokens.push({ kind: "const", name: cn });
          rest = rest.slice(cn.length);
        } else if (rest.startsWith("x")) {
          tokens.push({ kind: "x" });
          rest = rest.slice(1);
        } else {
          throw new PlotFnError(`Termo não permitido na função: "${word}".`);
        }
      }
      i += word.length;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ kind: "op", op: ch });
    } else if (ch === "(") {
      tokens.push({ kind: "lparen" });
    } else if (ch === ")") {
      tokens.push({ kind: "rparen" });
    } else {
      throw new PlotFnError(`Caractere não permitido na função: "${ch}".`);
    }
    i += 1;
  }
  return tokens;
}

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    if (this.tokens.length === 0) throw new PlotFnError("A função está vazia.");
    const node = this.expr();
    if (this.pos < this.tokens.length) {
      throw new PlotFnError("A função tem algo sobrando no final (confira os parênteses).");
    }
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private enter(): void {
    if (++this.depth > MAX_DEPTH) throw new PlotFnError("Função aninhada demais.");
  }

  private leave(): void {
    this.depth -= 1;
  }

  private expr(): Node {
    this.enter();
    let left = this.term();
    for (let t = this.peek(); t?.kind === "op" && (t.op === "+" || t.op === "-"); t = this.peek()) {
      this.pos += 1;
      left = { kind: "bin", op: t.op, left, right: this.term() };
    }
    this.leave();
    return left;
  }

  /** Começa um fator? (para multiplicação implícita) */
  private startsFactor(t: Token | undefined): boolean {
    return (
      t !== undefined &&
      (t.kind === "num" ||
        t.kind === "x" ||
        t.kind === "const" ||
        t.kind === "fn" ||
        t.kind === "lparen")
    );
  }

  private term(): Node {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (t?.kind === "op" && (t.op === "*" || t.op === "/")) {
        this.pos += 1;
        left = { kind: "bin", op: t.op, left, right: this.unary() };
      } else if (this.startsFactor(t)) {
        // Implícita: só entre fatores (nunca antes de sinal), ex.: 2x, x(x+1).
        left = { kind: "bin", op: "*", left, right: this.power() };
      } else {
        return left;
      }
    }
  }

  private unary(): Node {
    const t = this.peek();
    if (t?.kind === "op" && (t.op === "-" || t.op === "+")) {
      this.pos += 1;
      this.enter();
      const arg = this.unary();
      this.leave();
      return t.op === "-" ? { kind: "neg", arg } : arg;
    }
    return this.power();
  }

  private power(): Node {
    const base = this.primary();
    const t = this.peek();
    if (t?.kind === "op" && t.op === "^") {
      this.pos += 1;
      this.enter();
      const exponent = this.unary();
      this.leave();
      return { kind: "bin", op: "^", left: base, right: exponent };
    }
    return base;
  }

  private primary(): Node {
    const t = this.peek();
    if (!t) throw new PlotFnError("A função termina no meio de uma conta.");
    this.pos += 1;
    switch (t.kind) {
      case "num":
        return { kind: "num", value: t.value };
      case "x":
        return { kind: "x" };
      case "const":
        return { kind: "num", value: CONSTANTS[t.name] };
      case "fn": {
        if (this.peek()?.kind !== "lparen") {
          throw new PlotFnError(`Use parênteses depois de "${t.name}", como ${t.name}(x).`);
        }
        this.pos += 1;
        const arg = this.expr();
        this.expectRParen();
        return { kind: "call", name: t.name, arg };
      }
      case "lparen": {
        const inner = this.expr();
        this.expectRParen();
        return inner;
      }
      default:
        throw new PlotFnError("A função tem um operador fora do lugar.");
    }
  }

  private expectRParen(): void {
    if (this.peek()?.kind !== "rparen") throw new PlotFnError("Falta fechar um parêntese.");
    this.pos += 1;
  }
}

function evaluate(node: Node, x: number): number {
  switch (node.kind) {
    case "num":
      return node.value;
    case "x":
      return x;
    case "neg":
      return -evaluate(node.arg, x);
    case "call":
      return FUNCTIONS[node.name](evaluate(node.arg, x));
    case "bin": {
      const a = evaluate(node.left, x);
      const b = evaluate(node.right, x);
      switch (node.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return a / b;
        case "^":
          return a ** b;
      }
    }
  }
}

export type PlotFn = (x: number) => number;

/**
 * Compila a expressão. Lança PlotFnError (mensagem em pt-BR) se for inválida.
 * Pontos fora do domínio (ex.: sqrt(-1), 1/0) devolvem NaN/Infinity: o gráfico
 * simplesmente "levanta a caneta" ali.
 */
export function compilePlotFn(src: string): PlotFn {
  if (typeof src !== "string") throw new PlotFnError("A função precisa ser um texto.");
  if (src.length > MAX_LENGTH) throw new PlotFnError(`A função passa de ${MAX_LENGTH} caracteres.`);
  const ast = new Parser(tokenize(normalize(src))).parse();
  return (x: number) => evaluate(ast, x);
}

/** Versão que não lança: útil no validador. */
export function checkPlotFn(src: string): { ok: true } | { ok: false; message: string } {
  try {
    compilePlotFn(src);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof PlotFnError ? err.message : "Função inválida.",
    };
  }
}
