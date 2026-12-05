/**
 * Converte o LaTeX das linhas da lousa (subconjunto do ensino médio) em
 * expressões que o mathjs entende. Não executa nada: só gera texto a partir
 * de uma lista fechada de tokens (números, letras, operadores, funções
 * conhecidas). O que não reconhece vira erro ("não deu para converter").
 *
 * Também separa a linha em "partes" independentes:
 *   "9 + 16 = c^2 \Rightarrow 25 = c^2"      -> 2 partes
 *   "x = 2 \quad\text{ou}\quad x = 3"        -> 2 partes
 *   "a = 1, b = -5, c = 6"                   -> 3 partes
 */

export class LatexConvertError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LatexConvertError";
  }
}

/** Funções aceitas (nome no mathjs). */
const FUNCTIONS = new Set(["sqrt", "nthRoot", "abs", "sin", "cos", "tan", "log10", "log", "exp"]);

/** Comandos LaTeX que viram funções. */
const COMMAND_FUNCTIONS: Record<string, string> = {
  sin: "sin",
  cos: "cos",
  tan: "tan",
  ln: "log",
  log: "log10",
  exp: "exp",
};

/** Letras gregas viram variáveis com nome (ex.: \Delta -> Delta). */
const GREEK = new Set([
  "alpha",
  "beta",
  "gamma",
  "delta",
  "Delta",
  "theta",
  "lambda",
  "mu",
  "sigma",
  "omega",
  "phi",
]);

/** Comandos que só ocupam espaço ou enfeitam. */
const IGNORED = new Set([
  "left",
  "right",
  "displaystyle",
  "checkmark",
  "boxed",
  "underbrace",
  "overbrace",
  "cancel",
  "bcancel",
  "xcancel",
  "color",
  "mathrm",
  "mathbf",
  "mathit",
]);

const SPACES = new Set([",", ";", ":", "!", " ", "quad", "qquad", "enspace", "thinspace"]);

/** Separam partes independentes da linha. */
const SEPARATORS = new Set([
  "Rightarrow",
  "Leftrightarrow",
  "implies",
  "iff",
  "therefore",
  "to",
  "rightarrow",
  "longrightarrow",
  "Longrightarrow",
]);

/**
 * Nome da variável no mathjs. Prefixo "v_" para não colidir com constantes e
 * funções do mathjs (e = 2,718…, i = imaginário). π continua sendo pi.
 */
export function varName(name: string): string {
  return name === "pi" ? "pi" : `v_${name.replace(/^\\/, "")}`;
}

export type Relation = "=" | "≈" | "≠" | "<" | ">" | "≤" | "≥";

type Tok =
  | { t: "num"; v: string }
  | { t: "id"; v: string }
  | { t: "fn"; v: string }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" }
  | { t: "pm" }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "comma" }
  | { t: "rel"; v: Relation }
  | { t: "sep" };

/** Lê um grupo {...} começando em s[i] === "{"; devolve conteúdo e posição depois do "}". */
function readGroup(s: string, i: number): { body: string; end: number } {
  if (s[i] !== "{") {
    // Argumento sem chaves: um caractere (\frac12) ou um comando (\sqrt\pi).
    if (s[i] === "\\") {
      const m = /^\\[a-zA-Z]+/.exec(s.slice(i));
      if (m) return { body: m[0], end: i + m[0].length };
    }
    if (i >= s.length) throw new LatexConvertError("Falta um argumento.");
    return { body: s[i] as string, end: i + 1 };
  }
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "{") depth++;
    else if (s[j] === "}") {
      depth--;
      if (depth === 0) return { body: s.slice(i + 1, j), end: j + 1 };
    }
  }
  throw new LatexConvertError("Chave sem fechar.");
}

function skipSpaces(s: string, i: number): number {
  while (s[i] === " ") i++;
  return i;
}

function normalize(latex: string): string {
  return latex
    .replace(/\[\[|\]\]/g, "") // marcas da lousa
    .replace(/\{,\}/g, ".") // decimal brasileiro em LaTeX: 2{,}5
    .replace(/[−–]/g, "-")
    .replace(/[·×⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/≈/g, "\\approx ")
    .replace(/≠/g, "\\neq ")
    .replace(/≤/g, "\\leq ")
    .replace(/≥/g, "\\geq ")
    .replace(/±/g, "\\pm ")
    .replace(/Δ/g, "\\Delta ")
    .replace(/π/g, "\\pi ")
    .replace(/√/g, "\\sqrt")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\s+/g, " ");
}

function tokenize(src: string): Tok[] {
  const s = src;
  const out: Tok[] = [];
  let i = 0;

  const pushGroup = (body: string) => {
    out.push({ t: "lp" });
    out.push(...tokenize(body));
    out.push({ t: "rp" });
  };

  while (i < s.length) {
    const ch = s[i] as string;

    if (ch === " ") {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(i));
      if (!m) throw new LatexConvertError(`Número inválido perto de "${s.slice(i, i + 6)}".`);
      out.push({ t: "num", v: m[0] });
      i += m[0].length;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      // Cada letra é uma variável (2ab = 2·a·b). Índice: x_1, x_{12}.
      let name = ch;
      i++;
      if (s[i] === "_") {
        const g = readGroup(s, i + 1);
        if (!/^[a-zA-Z0-9]+$/.test(g.body)) throw new LatexConvertError("Índice não suportado.");
        name = `${name}_${g.body}`;
        i = g.end;
      }
      out.push({ t: "id", v: name });
      continue;
    }

    if (ch === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
      if (!m) throw new LatexConvertError("Comando LaTeX inválido.");
      const cmd = m[1] as string;
      i += m[0].length;

      if (SPACES.has(cmd) || IGNORED.has(cmd)) {
        if (cmd === "color") i = readGroup(s, skipSpaces(s, i)).end; // \color{red}
        continue;
      }
      if (cmd === "{" || cmd === "}") continue; // \{ \} decorativos
      if (SEPARATORS.has(cmd)) {
        out.push({ t: "sep" });
        continue;
      }
      if (cmd === "text" || cmd === "textrm" || cmd === "mbox") {
        // Texto ("ou", "e", "logo") separa partes.
        i = readGroup(s, skipSpaces(s, i)).end;
        out.push({ t: "sep" });
        continue;
      }
      if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
        const a = readGroup(s, skipSpaces(s, i));
        const b = readGroup(s, skipSpaces(s, a.end));
        i = b.end;
        out.push({ t: "lp" });
        pushGroup(a.body);
        out.push({ t: "op", v: "/" });
        pushGroup(b.body);
        out.push({ t: "rp" });
        continue;
      }
      if (cmd === "sqrt") {
        let j = skipSpaces(s, i);
        let index: string | null = null;
        if (s[j] === "[") {
          const close = s.indexOf("]", j);
          if (close < 0) throw new LatexConvertError("Colchete sem fechar.");
          index = s.slice(j + 1, close);
          j = skipSpaces(s, close + 1);
        }
        const g = readGroup(s, j);
        i = g.end;
        if (index === null) {
          out.push({ t: "fn", v: "sqrt" });
          pushGroup(g.body);
        } else {
          out.push({ t: "fn", v: "nthRoot" });
          out.push({ t: "lp" });
          out.push(...tokenize(g.body));
          out.push({ t: "comma" });
          out.push(...tokenize(index));
          out.push({ t: "rp" });
        }
        continue;
      }
      const fn = COMMAND_FUNCTIONS[cmd];
      if (fn) {
        out.push({ t: "fn", v: fn });
        // \sin x -> sin(x): sem parênteses, pega o próximo átomo.
        const j = skipSpaces(s, i);
        if (s[j] !== "(" && s[j] !== "{" && !s.startsWith("\\left", j)) {
          const g = readGroup(s, j);
          i = g.end;
          pushGroup(g.body);
        }
        continue;
      }
      if (cmd === "pi") {
        out.push({ t: "id", v: "pi" });
        continue;
      }
      if (GREEK.has(cmd)) {
        out.push({ t: "id", v: cmd });
        continue;
      }
      if (cmd === "cdot" || cmd === "times") {
        out.push({ t: "op", v: "*" });
        continue;
      }
      if (cmd === "div") {
        out.push({ t: "op", v: "/" });
        continue;
      }
      if (cmd === "pm" || cmd === "mp") {
        out.push({ t: "pm" });
        continue;
      }
      if (cmd === "approx") {
        out.push({ t: "rel", v: "≈" });
        continue;
      }
      if (cmd === "neq" || cmd === "ne") {
        out.push({ t: "rel", v: "≠" });
        continue;
      }
      if (cmd === "leq" || cmd === "le") {
        out.push({ t: "rel", v: "≤" });
        continue;
      }
      if (cmd === "geq" || cmd === "ge") {
        out.push({ t: "rel", v: "≥" });
        continue;
      }
      throw new LatexConvertError(`Comando não suportado: \\${cmd}.`);
    }

    if (ch === "{") {
      const g = readGroup(s, i);
      i = g.end;
      if (g.body.trim() === "") continue; // {} vazio (espaçamento)
      pushGroup(g.body);
      continue;
    }
    if (ch === "^") {
      i++;
      const g = readGroup(s, skipSpaces(s, i));
      i = g.end;
      out.push({ t: "op", v: "^" });
      pushGroup(g.body);
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      out.push({ t: "op", v: ch });
      i++;
      continue;
    }
    if (ch === "(" || ch === "[") {
      out.push({ t: "lp" });
      i++;
      continue;
    }
    if (ch === ")" || ch === "]") {
      out.push({ t: "rp" });
      i++;
      continue;
    }
    if (ch === "=") {
      out.push({ t: "rel", v: "=" });
      i++;
      continue;
    }
    if (ch === "<" || ch === ">") {
      out.push({ t: "rel", v: ch });
      i++;
      continue;
    }
    if (ch === "," || ch === ";") {
      out.push({ t: "comma" });
      i++;
      continue;
    }
    throw new LatexConvertError(`Caractere não suportado: "${ch}".`);
  }
  return out;
}

const endsValue = (t: Tok | undefined) =>
  t !== undefined && (t.t === "num" || t.t === "id" || t.t === "rp");
const startsValue = (t: Tok | undefined) =>
  t !== undefined && (t.t === "num" || t.t === "id" || t.t === "fn" || t.t === "lp");

/** Junta tokens numa expressão do mathjs, com "*" explícito na multiplicação implícita. */
function render(tokens: Tok[], pmSign: "+" | "-"): string {
  let out = "";
  let prev: Tok | undefined;
  for (const tok of tokens) {
    if (endsValue(prev) && startsValue(tok)) out += "*";
    switch (tok.t) {
      case "num":
        out += tok.v;
        break;
      case "id":
        out += varName(tok.v);
        break;
      case "fn":
        out += tok.v;
        break;
      case "op":
        out += tok.v;
        break;
      case "pm":
        out += pmSign;
        break;
      case "lp":
        out += "(";
        break;
      case "rp":
        out += ")";
        break;
      case "comma":
        out += ",";
        break;
      default:
        throw new LatexConvertError("Token inesperado.");
    }
    prev = tok;
  }
  return out;
}

export type Part = {
  /** Lados da relação, já em sintaxe mathjs. Uma variante por escolha de ± (+ e −). */
  variants: string[][];
  /** Relações entre lados consecutivos. Vazio = expressão sem relação. */
  relations: Relation[];
};

/** Divide em partes pelos separadores e pelas vírgulas fora de parênteses. */
function splitParts(tokens: Tok[]): Tok[][] {
  const parts: Tok[][] = [];
  let cur: Tok[] = [];
  let depth = 0;
  for (const tok of tokens) {
    if (tok.t === "lp") depth++;
    if (tok.t === "rp") depth--;
    const isComma = tok.t === "comma" && depth === 0;
    if (tok.t === "sep" || isComma) {
      if (cur.length) parts.push(cur);
      cur = [];
      continue;
    }
    cur.push(tok);
  }
  if (cur.length) parts.push(cur);
  return parts;
}

function checkFunctions(tokens: Tok[]): void {
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k];
    if (tok?.t === "fn") {
      if (!FUNCTIONS.has(tok.v)) throw new LatexConvertError(`Função não suportada: ${tok.v}.`);
      if (tokens[k + 1]?.t !== "lp") throw new LatexConvertError(`Faltam parênteses em ${tok.v}.`);
    }
  }
}

/** Converte uma linha da lousa em partes verificáveis. Lança LatexConvertError. */
export function latexToParts(latex: string): Part[] {
  const tokens = tokenize(normalize(latex));
  checkFunctions(tokens);
  return splitParts(tokens).map((partTokens) => {
    const sides: Tok[][] = [[]];
    const relations: Relation[] = [];
    for (const tok of partTokens) {
      if (tok.t === "rel") {
        relations.push(tok.v);
        sides.push([]);
      } else {
        (sides[sides.length - 1] as Tok[]).push(tok);
      }
    }
    if (sides.some((side) => side.length === 0)) {
      throw new LatexConvertError("Relação com um lado vazio.");
    }
    const hasPm = partTokens.some((t) => t.t === "pm");
    const signs: Array<"+" | "-"> = hasPm ? ["+", "-"] : ["+"];
    return {
      variants: signs.map((sign) => sides.map((side) => render(side, sign))),
      relations,
    };
  });
}

/** Converte uma expressão única (sem relação) para mathjs. */
export function latexToExpression(latex: string): string {
  const parts = latexToParts(latex);
  const only = parts[0];
  if (parts.length !== 1 || !only || only.relations.length > 0 || only.variants.length !== 1) {
    throw new LatexConvertError("Esperava uma expressão só.");
  }
  return only.variants[0]?.[0] as string;
}
