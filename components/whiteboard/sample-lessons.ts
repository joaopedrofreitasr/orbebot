import type { LessonScript } from "./schema";

/** Aulas de exemplo (portadas do protótipo). No produto, o roteiro vem do Claude. */
export type SampleLesson = { id: string; label: string; script: LessonScript };

export const SAMPLE_LESSONS: readonly SampleLesson[] = [
  {
    id: "linear",
    label: "Equação do 1º grau",
    script: {
      title: "Equação do 1º grau",
      plan: ["A equação", "Isolar o x", "Conferir"],
      steps: [
        {
          say: "Vamos descobrir quanto vale x. Esta é a nossa equação.",
          plan_index: 0,
          do: [{ type: "write", latex: "2x + [[3]] = 11" }],
        },
        {
          say: "O objetivo é deixar o x sozinho. Então primeiro vamos eliminar este 3 que está somando.",
          plan_index: 1,
          do: [{ type: "highlight", target: "3" }],
        },
        {
          say: "Para tirar o 3, subtraímos 3 dos dois lados da igualdade. O que fazemos de um lado, fazemos do outro.",
          plan_index: 1,
          do: [
            { type: "annotate", text: "subtrai 3 dos dois lados" },
            { type: "write", latex: "2x + [[3 - 3]] = 11 - 3" },
          ],
        },
        {
          say: "Três menos três é zero, então ele some. E onze menos três dá oito.",
          plan_index: 1,
          do: [
            { type: "strike", target: "3 - 3" },
            { type: "write", latex: "2x = 8" },
          ],
        },
        {
          say: "Agora o x está multiplicado por 2. Para desfazer, dividimos os dois lados por 2.",
          plan_index: 1,
          do: [
            { type: "annotate", text: "divide os dois lados por 2" },
            { type: "write", latex: "\\dfrac{2x}{2} = \\dfrac{8}{2}" },
          ],
        },
        {
          say: "Dois x dividido por dois é x, e oito dividido por dois é quatro.",
          plan_index: 1,
          do: [{ type: "write", latex: "x = 4", emphasis: true }],
        },
        {
          say: "Vamos conferir: dois vezes quatro, mais três, dá onze. Confere!",
          plan_index: 2,
          do: [
            { type: "annotate", text: "prova real" },
            { type: "write", latex: "2 \\cdot 4 + 3 = 11 \\;\\checkmark" },
          ],
        },
      ],
    },
  },
  {
    id: "fatoracao",
    label: "Fatoração",
    script: {
      title: "Equação do 2º grau por fatoração",
      plan: ["A equação", "Soma e produto", "Fatorar", "As raízes"],
      steps: [
        {
          say: "Queremos achar os valores de x que resolvem esta equação do segundo grau.",
          plan_index: 0,
          do: [{ type: "write", latex: "x^2 - 5x + 6 = 0" }],
        },
        {
          say: "Procuramos dois números que somam menos cinco e multiplicam seis.",
          plan_index: 1,
          do: [{ type: "annotate", text: "soma = −5 e produto = 6" }],
        },
        {
          say: "Os números são menos dois e menos três. Então a equação se fatora assim.",
          plan_index: 2,
          do: [{ type: "write", latex: "(x - 2)(x - 3) = 0" }],
        },
        {
          say: "Para um produto ser zero, pelo menos um dos fatores precisa ser zero.",
          plan_index: 3,
          do: [{ type: "write", latex: "x - 2 = 0 \\quad\\text{ou}\\quad x - 3 = 0" }],
        },
        {
          say: "Então x vale dois, ou x vale três.",
          plan_index: 3,
          do: [
            { type: "write", latex: "[[x = 2]] \\quad\\text{ou}\\quad [[x = 3]]", emphasis: true },
            { type: "highlight", target: "x = 2", color: "mint" },
            { type: "highlight", target: "x = 3", color: "coral" },
          ],
        },
      ],
    },
  },
  {
    id: "parabola",
    label: "Gráfico da parábola",
    script: {
      title: "Gráfico de y = x² − 4",
      plan: ["A função", "Desenhar a curva", "Raízes e vértice"],
      steps: [
        {
          say: "Vamos desenhar o gráfico desta função. Ela é uma parábola.",
          plan_index: 0,
          do: [{ type: "write", latex: "y = x^2 - 4" }],
        },
        {
          say: "Cada ponto da curva é um par x e y que obedece à função.",
          plan_index: 1,
          do: [{ type: "plot", fn: "x^2 - 4", xmin: -4, xmax: 4, ymin: -5, ymax: 6 }],
        },
        {
          say: "Onde a curva cruza o eixo x, y vale zero. Isso acontece em x igual a menos dois e em x igual a dois.",
          plan_index: 2,
          do: [
            { type: "point", x: -2, y: 0, text: "(−2, 0)" },
            { type: "point", x: 2, y: 0, text: "(2, 0)" },
            { type: "write", latex: "x^2 - 4 = 0 \\Rightarrow [[x = \\pm 2]]" },
            { type: "highlight", target: "x = \\pm 2", color: "mint" },
          ],
        },
        {
          say: "E o ponto mais baixo, o vértice, fica em zero, menos quatro.",
          plan_index: 2,
          do: [{ type: "point", x: 0, y: -4, text: "(0, −4)" }],
        },
      ],
    },
  },
  {
    id: "pitagoras",
    label: "Pitágoras",
    script: {
      title: "Teorema de Pitágoras",
      plan: ["O triângulo", "O teorema", "Calcular a hipotenusa"],
      steps: [
        {
          say: "Temos um triângulo retângulo. Os catetos medem três e quatro. Quanto mede a hipotenusa?",
          plan_index: 0,
          do: [{ type: "triangle", a: 3, b: 4, labels: { a: "3", b: "4", c: "?" } }],
        },
        {
          say: "O teorema de Pitágoras diz que a soma dos quadrados dos catetos é igual ao quadrado da hipotenusa.",
          plan_index: 1,
          do: [{ type: "write", latex: "a^2 + b^2 = c^2" }],
        },
        {
          say: "Trocando pelos valores: três ao quadrado mais quatro ao quadrado.",
          plan_index: 2,
          do: [{ type: "write", latex: "3^2 + 4^2 = c^2" }],
        },
        {
          say: "Nove mais dezesseis dá vinte e cinco.",
          plan_index: 2,
          do: [{ type: "write", latex: "9 + 16 = c^2 \\Rightarrow 25 = c^2" }],
        },
        {
          say: "A raiz quadrada de vinte e cinco é cinco. A hipotenusa mede cinco.",
          plan_index: 2,
          do: [
            { type: "write", latex: "c = \\sqrt{25} = [[5]]", emphasis: true },
            { type: "label", target: "c", text: "5" },
            { type: "highlight", target: "5", color: "mint" },
          ],
        },
      ],
    },
  },
];
