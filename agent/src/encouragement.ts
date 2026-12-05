/**
 * Frases de incentivo que o Orbe fala enquanto prepara a aula (o roteiro leva
 * uns 10 segundos, às vezes mais). Para trocar ou acrescentar frases, edite a
 * lista: frases curtas (até uns 5 segundos de fala), sem perguntas ao aluno.
 */
export const ENCOURAGEMENTS = [
  "Enquanto eu preparo a lousa, um lembrete: matemática não é um bicho de sete cabeças.",
  "Já já fica pronto. E pode ficar tranquilo: a gente vai passo a passo.",
  "Errar faz parte de aprender: todo matemático já errou muita conta.",
  "Estou organizando tudo aqui. Você vai ver que é mais simples do que parece.",
  "Um passo de cada vez, e no fim tudo se encaixa.",
  "Quase lá! Quem treina sempre aprende, e você está treinando agora.",
  "Ninguém nasce sabendo matemática. A gente aprende praticando, e é isso que vamos fazer.",
  "Respira fundo: hoje a gente vai entender isso juntos.",
  "Estou caprichando nos exemplos. Matemática fica fácil quando a gente vê funcionando.",
  "Se em algum momento não entender, é só me interromper. Pergunta boba não existe.",
  "Só mais um pouquinho. Cada conteúdo que você aprende deixa o próximo mais fácil.",
  "Estou montando a lousa. Ter dúvida é sinal de que você está pensando, e isso é ótimo.",
  "Quase pronto. Lembre: entender o porquê vale mais do que decorar fórmula.",
  "Enquanto isso, um segredo: quem aprende de verdade é quem não desiste na primeira tentativa.",
  "Já vou começar. Você vai sair daqui sabendo mais do que entrou.",
] as const;

/** Primeira frase sai se o roteiro não ficar pronto logo (aula do cache não precisa). */
export const FIRST_ENCOURAGEMENT_MS = 1_500;
/** Próximas frases, se a espera continuar (uma frase dura uns 5 s). */
export const NEXT_ENCOURAGEMENT_MS = 10_000;
/** No máximo algumas frases por espera, para não virar monólogo. */
export const MAX_ENCOURAGEMENTS = 4;

/**
 * Sorteia frases sem repetir até usar todas (por call).
 * `random` entra por parâmetro para os testes.
 */
export class EncouragementDeck {
  private left: string[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  next(): string {
    if (this.left.length === 0) this.left = [...ENCOURAGEMENTS];
    const i = Math.floor(this.random() * this.left.length);
    const [phrase] = this.left.splice(i, 1);
    return phrase ?? ENCOURAGEMENTS[0];
  }
}

/**
 * Fala frases enquanto `work` não termina. Devolve o resultado de `work`.
 * `say` não espera a fala acabar (dentro de uma ferramenta, esperar trava o agente).
 */
export async function withEncouragement<T>(
  work: Promise<T>,
  say: (text: string) => void,
  deck: EncouragementDeck,
  timing = { first: FIRST_ENCOURAGEMENT_MS, next: NEXT_ENCOURAGEMENT_MS, max: MAX_ENCOURAGEMENTS },
): Promise<T> {
  let spoken = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    if (spoken >= timing.max) return;
    spoken++;
    say(deck.next());
    timer = setTimeout(tick, timing.next);
  };
  timer = setTimeout(tick, timing.first);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
  }
}
