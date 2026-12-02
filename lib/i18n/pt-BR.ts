// Textos da interface em pt-BR, centralizados para facilitar i18n no futuro.
export const messages = {
  app: {
    name: "Orbe",
    skipToContent: "Pular para o conteúdo",
  },
  nav: {
    label: "Navegação principal",
    mobileLabel: "Navegação",
    groupLearn: "Aprender",
    home: "Início",
    lesson: "Aula ao vivo",
    lessonShort: "Aula",
    chat: "Chat com o Orbe",
    chatShort: "Chat",
    flashcards: "Flashcards",
    flashcardsShort: "Cartões",
    questions: "Questões",
    materials: "Materiais",
    progress: "Progresso",
    more: "Mais",
    moreMenu: "Mais opções",
    dueToday: (n: number) => `${n} para revisar hoje`,
  },
  mascot: {
    alt: "Orbe, o robô professor 3D, de capelo",
  },
} as const;
