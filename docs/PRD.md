# PRD — Orbe (MVP: aba "Aprender")

## 1. Objetivo
Validar que alunos do ensino médio estudam matemática com mais autonomia usando um professor de IA que explica em voz alta e escreve na lousa. Sucesso do MVP: **20 alunos usando o Orbe toda semana por 4 semanas** e custo de IA abaixo do orçamento.

## 2. Usuário
Aluno do 1º ao 3º ano do ensino médio, no celular ou notebook, estudando para prova ou reforçando conteúdo. Lê em português do Brasil.

## 3. Telas (referência visual em `docs/design-reference/screens/`)

| Tela | Arquivo de referência | O que faz |
|---|---|---|
| Início | `Main.dc.html` | Saudação, "continuar de onde parou", sugestões do Orbe, estatísticas, trilha, agenda |
| Aula ao vivo | `Aula.dc.html` | Orbe + plano da aula + lousa animada + legenda + controles |
| Chat com o Orbe | `Chat.dc.html` | Conversa, matemática renderizada, atalhos (gerar flashcards/questões/resumo), "ver na lousa" |
| Flashcards | `Flashcards.dc.html` | Baralhos, revisão com virar cartão e 4 respostas (Errei, Difícil, Bom, Fácil) |
| Questões | `Questoes.dc.html` | Conjunto de questões, correção e explicação do Orbe, domínio por tema |
| Materiais | `Materiais.dc.html` | Biblioteca, filtros, gerar material novo |
| Progresso | `Progresso.dc.html` | Trilha, tempo de estudo, conquistas |
| Menu lateral | `Nav.dc.html` | Navegação (no MVP só o grupo "Aprender") |
| Mascote | `Mascot.dc.html` + `assets/orbe-3d.png` | Imagem do Orbe em vários tamanhos |

As telas `Canais`, `Voz`, `Sugestoes` e `Professor` são **fase 2**. Não construir.

## 4. Requisitos funcionais

### 4.1 Conta e acesso
- Cadastro e login com e-mail e senha via Supabase Auth (sem confirmação por e-mail no MVP).
- Perfil com nome, ano escolar. Menor de idade: guardar a aceitação dos termos (`consents`) e exibir aviso de privacidade.
- Cada aluno só vê os próprios dados (RLS).

### 4.2 Aula ao vivo (núcleo do produto)
- **Formato principal: call de voz com o Orbe** (LiveKit, decidido em 2026-12-03). O aluno entra na aula, o Orbe cumprimenta brevemente, o aluno diz o que quer aprender (de "1 + 1" até cálculo ou Monte Carlo) e o Orbe explica conversando. O aluno interrompe falando ou escrevendo. Tempo máximo por aula para controlar custo. Etapas: call por voz → lousa sincronizada com a fala → limites e custo de voz.
- Alternativa por texto (e fallback): o aluno escolhe um tema ou pergunta algo ("me explica Bhaskara").
- O servidor pede ao Claude um **roteiro JSON** (seção 6). O front reproduz passo a passo: o Orbe **fala** a frase `say` enquanto a lousa executa as ações `do`.
- Controles: Explicar/Pausar/Continuar, passo anterior/próximo, clicar em um passo da lista, velocidade (0,75x, 1x, 1,5x), voz ligada/desligada.
- Plano da aula na lateral (etapas geradas junto com o roteiro).
- O aluno pode interromper com uma pergunta (texto ou voz). O Orbe responde e retoma.
- Aulas já geradas ficam em cache (`lessons`) e podem ser repetidas sem custo de IA.
- Matemática de cada aula é **conferida no servidor** antes de ir ao aluno.

### 4.3 Chat
- Streaming de resposta, matemática com KaTeX.
- Atalhos no fim da resposta: "Ver na lousa", "Gerar flashcards", "Criar 5 questões", "Resumo de 1 página", "Explicar de outro jeito".
- Histórico de conversas na lateral.
- Método socrático: em questão avaliativa o Orbe dá pistas, não a resposta pronta.

### 4.4 Flashcards
- Gerar baralho a partir de um tema, de uma aula ou de uma conversa (10 a 24 cartões, JSON validado).
- Revisão: frente → virar → Errei / Difícil / Bom / Fácil.
- **Repetição espaçada SM-2** (ou similar) em `/lib/srs`, com intervalos exibidos nos botões.
- Contador "para hoje" no menu e no Início.

### 4.5 Questões
- Gerar conjunto (tema, nível fácil/médio/difícil, 5 a 10 questões de múltipla escolha) com gabarito conferido pelo servidor.
- Ao responder: mostrar correta/errada e **explicação do Orbe** (gerada junto, não em nova chamada).
- Botões: "Ver na lousa", "Criar flashcard deste erro".
- Domínio por tema atualizado a cada tentativa.

### 4.6 Materiais
- Gerar resumo, lista de exercícios ou mapa de tópicos por tema, no nível do aluno.
- Estado: `draft` → `published`. No MVP, quem aprova é o administrador (você). O aluno vê a etiqueta "Revisado" só em `published`.
- Videoaulas e áudios: **fora do MVP** (a aula ao vivo cumpre esse papel).

### 4.7 Progresso
- Trilha de álgebra (tópicos fixos no MVP), % de domínio por tema, tempo de estudo da semana, sequência de dias, conquistas simples.
- Tudo calculado a partir de `attempts`, `reviews` e `study_sessions`.

### 4.8 Início
- Pega o último tema em andamento, mostra sugestões do Orbe (flashcards vencendo, questões erradas, resumo recomendado), estatísticas e trilha.

## 5. Requisitos não funcionais
- **Custo:** limite diário por aluno; cache de conteúdo; modelo menor por padrão.
- **Desempenho:** aula começa em até 6 s (mostrar o primeiro passo assim que válido, se usar streaming de JSON; senão, estado de carregamento claro).
- **Acessibilidade:** teclado, foco visível, contraste AA, `prefers-reduced-motion`, legendas (a fala também aparece em texto).
- **Segurança:** RLS, chave só no servidor, validação Zod, rate limit nas rotas de IA.
- **Privacidade:** LGPD, minimização de dados, nada de dados pessoais no prompt.
- **Mobile first:** o Orbe será usado no celular. As telas de referência são desktop; adaptar para 390 px (menu vira barra inferior, lousa ocupa a largura toda).

## 6. Contrato do roteiro da lousa (JSON)

```json
{
  "title": "Equação do 1º grau",
  "plan": ["O que é uma equação", "Isolar o x", "Conferir"],
  "steps": [
    { "say": "Vamos descobrir quanto vale x.",
      "plan_index": 0,
      "do": [{ "type": "write", "latex": "2x + [[3]] = 11" }] },
    { "say": "Primeiro eliminamos este 3.",
      "plan_index": 1,
      "do": [{ "type": "highlight", "target": "3" }] }
  ]
}
```

**Ações** (todas com validação Zod):
| `type` | Campos | Efeito |
|---|---|---|
| `write` | `latex`, `emphasis?` | Escreve uma linha. `[[...]]` marca um termo endereçável |
| `highlight` | `target`, `color?` (`amber`, `coral`, `mint`) | Destaca um termo marcado |
| `strike` | `target` | Risca um termo marcado |
| `annotate` | `text` | Anotação manuscrita ao lado da última linha |
| `plot` | `fn`, `xmin?`, `xmax?`, `ymin?`, `ymax?` | Gráfico de função (expressão segura, sem `eval`) |
| `point` | `x`, `y`, `text?` | Ponto rotulado no último gráfico |
| `triangle` | `a`, `b`, `labels?` | Triângulo retângulo |
| `label` | `target` (`c`), `text` | Troca o rótulo no triângulo |
| `title` | `text` | Título escrito à mão no topo da lousa (um por lousa) |
| `text` | `text` (matemática entre `$...$`) | Frase curta de explicação; a matemática dela também é conferida |
| `example` | `text?` | Abre a coluna "Exemplo" (à direita), com o enunciado; o que vem depois vai para ela |
| `figure` | `kind`, medidas do tipo (`side`, `radius`, `height`, `n`...), `labels?` | Desenha figura plana ou sólido 3D (cubo, prisma, pirâmide, cilindro, cone, esfera), com arestas escondidas tracejadas. Rótulos numéricos são conferidos com a geometria |
| `reveal` | `element`, `text?`, `color?` | Destaca um elemento da última figura (altura, apótema, raio...) |
| `clear` | | Limpa a lousa |
| `pause` | `ms?` | Pausa |

**Regras de layout:** o Claude nunca envia coordenadas. A lousa é uma pilha vertical com rolagem automática. `[[...]]` é a única forma de apontar um termo; `target` precisa ser exatamente o texto marcado.

**Referência funcionando:** `docs/design-reference/whiteboard-prototype.html` implementa o motor (animação de escrita com caneta, destaques, riscos, anotações, gráfico, triângulo, voz do navegador, validação do JSON). **Porte para React/TypeScript** em `components/whiteboard`, separando: parser, validador (Zod), executor de passos e renderização. Mantenha o modo "instantâneo" (reconstruir o estado até o passo N) para navegar entre passos.

## 7. Dados (tabelas principais)

Todas com `school_id`, `created_at`, RLS por `user_id`.

- `schools`, `profiles` (nome, ano, `role` = `student` | `admin`), `consents`
- `conversations`, `messages` (role, content, `model`, tokens)
- `lessons` (tema, nível, `script jsonb`, `verified bool`, hash do pedido para cache)
- `study_sessions` (tipo: aula, chat, flashcards, questões; duração)
- `decks`, `cards` (frente, verso, origem) e `card_states` (`ease`, `interval_days`, `due_at`, `reps`, `lapses`) por aluno
- `reviews` (card, resposta, quando)
- `question_sets`, `questions` (enunciado, alternativas, `correct`, explicação, tema), `attempts` (resposta, correta, tempo)
- `materials` (tipo, tema, conteúdo, `status` = `draft` | `published`)
- `topics` (trilha fixa) e `topic_mastery` (calculado)
- `ai_usage` (usuário, função, modelo, tokens in/out, custo estimado)

Peça ao Claude Code para propor o SQL das migrações e revisar com você antes de aplicar.

## 8. Rotas de API (servidor)

| Rota | Faz |
|---|---|
| `POST /api/orbe/lesson` | Gera ou recupera do cache um roteiro de aula (Zod + mathjs) |
| `POST /api/orbe/chat` | Resposta em streaming |
| `POST /api/orbe/flashcards` | Gera baralho (JSON validado) |
| `POST /api/orbe/questions` | Gera conjunto com explicações e gabarito conferido |
| `POST /api/orbe/material` | Gera resumo ou lista |
Todas: autenticação, limite diário, validação de entrada, registro em `ai_usage`, erros amigáveis.

## 9. Fora do escopo do MVP
Campus, salas de voz entre alunos, sugestões da escola, painel do professor, portal dos pais, videoaulas e áudios, app nativo, multi-escola ativa.

## 10. Riscos e mitigação
| Risco | Mitigação |
|---|---|
| IA erra a conta | Conferência com `mathjs`, refazer se falhar, banco de casos de teste |
| Custo estoura | Haiku por padrão, cache, limites diários, painel de gasto |
| Voz do navegador ruim ou ausente | Call com voz natural (LiveKit); legenda sempre visível; fallback para texto |
| Custo da call de voz | Haiku na conversa, tempo máximo por aula, uso em `ai_usage` (`call`), limite diário |
| Menores de idade | Consentimento, minimização de dados, moderação, sem DM |
| Latência da aula | Estado de carregamento, cache, modelo adequado, JSON enxuto |
