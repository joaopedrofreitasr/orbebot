/**
 * Catálogo de aulas prontas (fonte da verdade da lista de temas).
 * O script `scripts/catalog/build.ts` gera, confere e grava o roteiro e o
 * áudio de cada tema na tabela `catalog_lessons`. Para incluir um tema:
 * acrescente aqui e rode o workflow "Catálogo de aulas".
 * `request` é o pedido mandado ao gerador (mais específico que o título).
 */

export type CatalogTrack = { slug: string; title: string };

export const CATALOG_TRACKS = [
  { slug: "numeros", title: "Números e operações" },
  { slug: "algebra", title: "Álgebra" },
  { slug: "funcoes", title: "Funções" },
  { slug: "sequencias", title: "Sequências" },
  { slug: "financeira", title: "Matemática financeira" },
  { slug: "geometria-plana", title: "Geometria plana" },
  { slug: "trigonometria", title: "Trigonometria" },
  { slug: "geometria-espacial", title: "Geometria espacial" },
  { slug: "analitica", title: "Geometria analítica" },
  { slug: "matrizes", title: "Matrizes e sistemas" },
  { slug: "contagem", title: "Contagem e probabilidade" },
  { slug: "estatistica", title: "Estatística" },
] as const satisfies readonly CatalogTrack[];

export type CatalogTrackSlug = (typeof CATALOG_TRACKS)[number]["slug"];

/** Duração alvo da aula (curta ≈ 3 min, média ≈ 5, longa ≈ 8). Sem: formato antigo (~2 min). */
export type CatalogLength = "short" | "medium" | "long";

export type CatalogTopic = {
  slug: string;
  track: CatalogTrackSlug;
  grade: 1 | 2 | 3;
  title: string;
  request: string;
  /** Tema que agrupa os subtemas (ex.: "Frações"). */
  theme?: string;
  length?: CatalogLength;
};

const t = (
  track: CatalogTrackSlug,
  grade: 1 | 2 | 3,
  slug: string,
  title: string,
  request: string,
): CatalogTopic => ({ slug, track, grade, title, request });

/** Subtema do catálogo novo (tema + duração). */
const sub = (
  track: CatalogTrackSlug,
  grade: 1 | 2 | 3,
  theme: string,
  length: CatalogLength,
  slug: string,
  title: string,
  request: string,
): CatalogTopic => ({ slug, track, grade, title, request, theme, length });

export const CATALOG_TOPICS: readonly CatalogTopic[] = [
  // Números e operações
  t(
    "numeros",
    1,
    "conjuntos-numericos",
    "Conjuntos numéricos",
    "conjuntos numéricos: naturais, inteiros, racionais, irracionais e reais",
  ),
  t(
    "numeros",
    1,
    "potenciacao",
    "Potenciação e suas propriedades",
    "potenciação e propriedades das potências, incluindo expoente negativo e zero",
  ),
  t(
    "numeros",
    1,
    "radiciacao",
    "Radiciação e simplificação de raízes",
    "radiciação: simplificar raízes e racionalizar denominadores",
  ),
  t(
    "numeros",
    1,
    "notacao-cientifica",
    "Notação científica",
    "notação científica: escrever e operar números muito grandes e muito pequenos",
  ),
  t(
    "numeros",
    1,
    "razao-proporcao",
    "Razão e proporção",
    "razão, proporção e propriedade fundamental das proporções",
  ),
  t(
    "numeros",
    1,
    "regra-de-tres",
    "Regra de três simples e composta",
    "regra de três simples e composta, grandezas diretamente e inversamente proporcionais",
  ),
  t("numeros", 1, "porcentagem", "Porcentagem", "porcentagem: calcular, aumentos e descontos"),
  // Álgebra
  t(
    "algebra",
    1,
    "expressoes-algebricas",
    "Expressões algébricas",
    "expressões algébricas: valor numérico e redução de termos semelhantes",
  ),
  t(
    "algebra",
    1,
    "produtos-notaveis",
    "Produtos notáveis",
    "produtos notáveis: quadrado da soma, quadrado da diferença e produto da soma pela diferença",
  ),
  t(
    "algebra",
    1,
    "fatoracao",
    "Fatoração",
    "fatoração: fator comum, agrupamento, diferença de quadrados e trinômio quadrado perfeito",
  ),
  t(
    "algebra",
    1,
    "equacao-1-grau",
    "Equação do 1º grau",
    "equação do 1º grau: resolver e montar a partir de um problema",
  ),
  t(
    "algebra",
    1,
    "inequacao-1-grau",
    "Inequação do 1º grau",
    "inequação do 1º grau e o cuidado ao multiplicar por número negativo",
  ),
  t(
    "algebra",
    1,
    "sistemas-2x2",
    "Sistemas de equações do 1º grau",
    "sistemas de duas equações do 1º grau: substituição e adição",
  ),
  t(
    "algebra",
    1,
    "equacao-2-grau",
    "Equação do 2º grau",
    "equação do 2º grau e fórmula de Bhaskara",
  ),
  t(
    "algebra",
    1,
    "soma-produto",
    "Soma e produto das raízes",
    "soma e produto das raízes da equação do 2º grau",
  ),
  // Funções
  t(
    "funcoes",
    1,
    "conceito-de-funcao",
    "O que é uma função",
    "conceito de função: domínio, contradomínio, imagem e lei de formação",
  ),
  t(
    "funcoes",
    1,
    "funcao-afim",
    "Função afim",
    "função afim: coeficiente angular, coeficiente linear, gráfico e zero da função",
  ),
  t(
    "funcoes",
    1,
    "funcao-quadratica",
    "Função quadrática",
    "função quadrática: gráfico, concavidade, raízes e vértice da parábola",
  ),
  t(
    "funcoes",
    1,
    "maximo-minimo",
    "Máximo e mínimo da função quadrática",
    "valor máximo e mínimo da função quadrática em problemas",
  ),
  t("funcoes", 1, "funcao-modular", "Função modular", "módulo de um número e função modular"),
  t(
    "funcoes",
    1,
    "funcao-exponencial",
    "Função exponencial",
    "função exponencial: gráfico, crescimento e decrescimento",
  ),
  t(
    "funcoes",
    1,
    "equacao-exponencial",
    "Equação exponencial",
    "equação exponencial: igualar as bases",
  ),
  t("funcoes", 1, "logaritmo", "Logaritmo", "definição de logaritmo e condições de existência"),
  t(
    "funcoes",
    1,
    "propriedades-log",
    "Propriedades dos logaritmos",
    "propriedades dos logaritmos: produto, quociente, potência e mudança de base",
  ),
  t("funcoes", 1, "funcao-logaritmica", "Função logarítmica", "função logarítmica e seu gráfico"),
  // Sequências
  t(
    "sequencias",
    1,
    "progressao-aritmetica",
    "Progressão aritmética (PA)",
    "progressão aritmética: termo geral e soma dos termos",
  ),
  t(
    "sequencias",
    1,
    "progressao-geometrica",
    "Progressão geométrica (PG)",
    "progressão geométrica: termo geral e soma dos termos",
  ),
  // Matemática financeira
  t(
    "financeira",
    1,
    "juros-simples",
    "Juros simples",
    "juros simples: capital, taxa, tempo e montante",
  ),
  t(
    "financeira",
    1,
    "juros-compostos",
    "Juros compostos",
    "juros compostos e comparação com juros simples",
  ),
  // Geometria plana
  t(
    "geometria-plana",
    1,
    "angulos-retas",
    "Ângulos e retas paralelas",
    "ângulos formados por duas retas paralelas e uma transversal",
  ),
  t(
    "geometria-plana",
    1,
    "triangulos",
    "Triângulos: classificação e ângulos",
    "triângulos: classificação e soma dos ângulos internos",
  ),
  t(
    "geometria-plana",
    1,
    "semelhanca",
    "Semelhança de triângulos",
    "semelhança de triângulos e razão de semelhança",
  ),
  t(
    "geometria-plana",
    1,
    "teorema-tales",
    "Teorema de Tales",
    "teorema de Tales e feixe de retas paralelas",
  ),
  t("geometria-plana", 1, "pitagoras", "Teorema de Pitágoras", "teorema de Pitágoras e aplicações"),
  t(
    "geometria-plana",
    1,
    "areas",
    "Áreas de figuras planas",
    "áreas de retângulo, triângulo, paralelogramo, trapézio e losango",
  ),
  t(
    "geometria-plana",
    1,
    "circulo",
    "Círculo e circunferência",
    "comprimento da circunferência e área do círculo",
  ),
  t(
    "geometria-plana",
    1,
    "poligonos",
    "Polígonos regulares",
    "polígonos: soma dos ângulos internos e número de diagonais",
  ),
  // Trigonometria
  t(
    "trigonometria",
    2,
    "trigonometria-triangulo",
    "Trigonometria no triângulo retângulo",
    "seno, cosseno e tangente no triângulo retângulo",
  ),
  t(
    "trigonometria",
    2,
    "angulos-notaveis",
    "Ângulos notáveis",
    "valores de seno, cosseno e tangente de 30, 45 e 60 graus",
  ),
  t(
    "trigonometria",
    2,
    "lei-senos-cossenos",
    "Lei dos senos e lei dos cossenos",
    "lei dos senos e lei dos cossenos em triângulos quaisquer",
  ),
  t(
    "trigonometria",
    2,
    "radianos",
    "Radianos e ciclo trigonométrico",
    "medida de ângulos em radianos e o ciclo trigonométrico",
  ),
  t(
    "trigonometria",
    2,
    "funcoes-trigonometricas",
    "Funções seno e cosseno",
    "funções seno e cosseno: gráfico, período e imagem",
  ),
  // Geometria espacial
  t("geometria-espacial", 2, "prismas", "Prismas", "prismas: área da superfície e volume"),
  t("geometria-espacial", 2, "piramides", "Pirâmides", "pirâmides: área e volume"),
  t("geometria-espacial", 2, "cilindro", "Cilindro", "cilindro: área e volume"),
  t("geometria-espacial", 2, "cone", "Cone", "cone: área e volume"),
  t("geometria-espacial", 2, "esfera", "Esfera", "esfera: área da superfície e volume"),
  // Matrizes e sistemas
  t("matrizes", 2, "matrizes", "Matrizes e operações", "matrizes: tipos, soma e multiplicação"),
  t(
    "matrizes",
    2,
    "determinantes",
    "Determinantes",
    "determinante de matrizes 2x2 e 3x3 (regra de Sarrus)",
  ),
  t(
    "matrizes",
    2,
    "sistemas-lineares",
    "Sistemas lineares",
    "sistemas lineares 3x3: escalonamento e classificação",
  ),
  // Contagem e probabilidade
  t(
    "contagem",
    2,
    "principio-fundamental",
    "Princípio fundamental da contagem",
    "princípio fundamental da contagem",
  ),
  t(
    "contagem",
    2,
    "fatorial-permutacao",
    "Fatorial e permutação",
    "fatorial, permutação simples e permutação com repetição",
  ),
  t(
    "contagem",
    2,
    "arranjo-combinacao",
    "Arranjo e combinação",
    "arranjo e combinação: quando a ordem importa e quando não importa",
  ),
  t(
    "contagem",
    2,
    "probabilidade",
    "Probabilidade",
    "probabilidade: espaço amostral, evento e cálculo de probabilidade",
  ),
  t(
    "contagem",
    2,
    "probabilidade-condicional",
    "Probabilidade condicional",
    "probabilidade da união, eventos independentes e probabilidade condicional",
  ),
  // Estatística
  t(
    "estatistica",
    3,
    "media-moda-mediana",
    "Média, moda e mediana",
    "medidas de tendência central: média, moda e mediana",
  ),
  t(
    "estatistica",
    3,
    "dispersao",
    "Variância e desvio padrão",
    "medidas de dispersão: amplitude, variância e desvio padrão",
  ),
  t(
    "estatistica",
    3,
    "graficos",
    "Leitura de gráficos e tabelas",
    "leitura e interpretação de gráficos e tabelas estatísticas",
  ),
  // Geometria analítica
  t(
    "analitica",
    3,
    "distancia-pontos",
    "Distância entre dois pontos",
    "plano cartesiano, ponto médio e distância entre dois pontos",
  ),
  t(
    "analitica",
    3,
    "equacao-reta",
    "Equação da reta",
    "equação da reta: coeficiente angular e equação reduzida",
  ),
  t(
    "analitica",
    3,
    "retas-paralelas-perpendiculares",
    "Retas paralelas e perpendiculares",
    "posição relativa de retas: paralelas e perpendiculares",
  ),
  t(
    "analitica",
    3,
    "circunferencia",
    "Equação da circunferência",
    "equação reduzida da circunferência: centro e raio",
  ),
  // Piloto do catálogo de 300 subtemas (docs/catalogo-300.md): duração variável.
  sub(
    "numeros",
    1,
    "Frações",
    "medium",
    "soma-subtracao-fracoes",
    "Soma e subtração de frações",
    "soma e subtração de frações com denominadores iguais e diferentes, usando o MMC",
  ),
  sub(
    "numeros",
    1,
    "Divisibilidade",
    "medium",
    "mmc-mdc",
    "MMC e MDC",
    "mínimo múltiplo comum e máximo divisor comum: cálculo pela decomposição em primos e problemas",
  ),
  sub(
    "numeros",
    1,
    "Potências e raízes",
    "medium",
    "racionalizacao",
    "Racionalização de denominadores",
    "racionalização de denominadores com raiz quadrada simples e com binômio (conjugado)",
  ),
  sub(
    "numeros",
    1,
    "Porcentagem",
    "medium",
    "aumentos-descontos-sucessivos",
    "Aumentos e descontos sucessivos",
    "aumentos e descontos percentuais sucessivos com fator multiplicativo",
  ),
  sub(
    "algebra",
    1,
    "Produtos e fatoração",
    "medium",
    "completar-quadrado",
    "Completar quadrado",
    "método de completar quadrado e sua relação com a equação do 2º grau",
  ),
  sub(
    "algebra",
    1,
    "Inequações",
    "long",
    "inequacoes-produto-quociente",
    "Inequações produto e quociente",
    "inequações produto e quociente resolvidas com o quadro de sinais",
  ),
  sub(
    "funcoes",
    1,
    "Conceitos",
    "medium",
    "dominio-imagem",
    "Domínio, contradomínio e imagem",
    "domínio, contradomínio e imagem de uma função, inclusive domínio de funções com frações e raízes",
  ),
  sub(
    "funcoes",
    1,
    "Conceitos",
    "medium",
    "funcao-composta",
    "Função composta",
    "função composta: cálculo de f(g(x)) e g(f(x)) e valores numéricos",
  ),
  sub(
    "funcoes",
    1,
    "Função quadrática",
    "medium",
    "vertice-parabola",
    "Vértice da parábola",
    "coordenadas do vértice da parábola: xv = -b/2a e yv = -Δ/4a, com interpretação no gráfico",
  ),
  sub(
    "funcoes",
    1,
    "Logaritmos",
    "short",
    "mudanca-de-base",
    "Mudança de base",
    "mudança de base de logaritmos e uso na calculadora",
  ),
  sub(
    "funcoes",
    1,
    "Logaritmos",
    "medium",
    "equacao-logaritmica",
    "Equação logarítmica",
    "equações logarítmicas com condição de existência",
  ),
  sub(
    "sequencias",
    1,
    "PA",
    "medium",
    "soma-pa",
    "Soma dos termos da PA",
    "fórmula da soma dos termos de uma progressão aritmética finita e problemas",
  ),
  sub(
    "financeira",
    1,
    "Dia a dia",
    "long",
    "parcelamento-financiamento",
    "Parcelamento e financiamento",
    "parcelamento e financiamento com juros compostos: comparar à vista e a prazo e entender o custo total",
  ),
  sub(
    "geometria-plana",
    1,
    "Triângulos",
    "short",
    "desigualdade-triangular",
    "Desigualdade triangular",
    "condição de existência de um triângulo (desigualdade triangular)",
  ),
  sub(
    "geometria-plana",
    1,
    "Áreas",
    "medium",
    "area-circulo-setor",
    "Área do círculo e do setor circular",
    "área do círculo, da coroa circular e do setor circular",
  ),
  sub(
    "trigonometria",
    2,
    "No ciclo",
    "medium",
    "relacao-fundamental",
    "Relação fundamental",
    "relação fundamental da trigonometria: sen² x + cos² x = 1 e aplicações",
  ),
  sub(
    "trigonometria",
    2,
    "Funções e equações",
    "long",
    "equacoes-trigonometricas",
    "Equações trigonométricas",
    "equações trigonométricas em seno, cosseno e tangente no intervalo de 0 a 2π e solução geral",
  ),
  sub(
    "geometria-espacial",
    2,
    "Sólidos",
    "long",
    "tronco-de-cone",
    "Tronco de cone",
    "tronco de cone: geratriz, área lateral, área total e volume",
  ),
  sub(
    "analitica",
    3,
    "Reta",
    "medium",
    "distancia-ponto-reta",
    "Distância de ponto a reta",
    "distância de um ponto a uma reta na geometria analítica",
  ),
  sub(
    "contagem",
    2,
    "Contagem",
    "short",
    "permutacao-repeticao",
    "Permutação com repetição",
    "permutação com elementos repetidos (anagramas com letras repetidas)",
  ),
];

export function catalogTopic(slug: string): CatalogTopic | undefined {
  return CATALOG_TOPICS.find((x) => x.slug === slug);
}

/** Título sem acento, caixa ou pontuação (para comparar temas). */
export function normalizeTitle(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9º° ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
