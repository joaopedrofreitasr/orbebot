# PROMPTS — ordem de construção para o Claude Code

Cole um de cada vez. **Só avance quando o critério de aceite do anterior estiver cumprido.**
Antes de começar: leia `CLAUDE.md`, `docs/PRD.md` e `docs/DESIGN.md`.

---

## 0. Preparação do projeto
```
Leia CLAUDE.md, docs/PRD.md e docs/DESIGN.md. Crie o projeto Next.js (App Router, TypeScript strict, Tailwind, shadcn/ui) na raiz. Configure ESLint, Prettier, Vitest e um .env.example com as variáveis do CLAUDE.md. Copie assets/orbe-3d.png para public/. Carregue as fontes Inter, Caveat e STIX Two Text. Defina os tokens de cor e raio do DESIGN.md no Tailwind. Não crie telas ainda. Liste o que instalou e por quê.
```
**Aceite:** `npm run dev` abre uma página vazia no fundo `#09090a`; testes e lint rodam.

## 1. Layout e componentes base
```
Construa o layout autenticado com o menu lateral (Nav) e os componentes Mascot, Card, Pill, PrimaryButton e Progress, seguindo docs/DESIGN.md e docs/design-reference/screens/Nav.dc.html e Mascot.dc.html. No celular, o menu vira barra inferior. Crie uma página /design temporária que mostra todos os componentes.
```
**Aceite:** menu funciona em 1440 px e 390 px; foco visível por teclado.

## 2. Banco, autenticação e permissões
```
Proponha primeiro (sem aplicar) as migrações SQL do Supabase para as tabelas da seção 7 do docs/PRD.md, com school_id e RLS. Espere minha aprovação. Depois de aprovado: aplique, implemente login com link mágico, perfil e consentimento, e escreva testes de RLS provando que um aluno não lê nem escreve dados de outro.
```
**Aceite:** testes de RLS passam; sem `service_role` no cliente.

## 3. Motor da lousa (o coração do produto)
```
Porte o motor da lousa de docs/design-reference/whiteboard-prototype.html para React/TypeScript em components/whiteboard. Separe: schema Zod do roteiro (PRD seção 6), parser de [[marcas]], executor de passos (com modo instantâneo para reconstruir o estado até o passo N) e renderização. Inclua escrita com caneta, highlight, strike, annotate, plot (sem eval), point, triangle, label, clear e pause. Crie a página /lousa-demo com as 4 aulas de exemplo e controles (explicar, pausar, anterior, próximo, velocidade). Voz do navegador atrás de uma interface VoiceProvider. Escreva testes para o validador e para a função que compila expressões de gráfico.
```
**Aceite:** as 4 aulas de exemplo rodam; JSON inválido mostra erro claro; testes passam.

## 4. Aula ao vivo com o Claude
```
Implemente /lib/ai (client, models, personas) e a rota POST /api/orbe/lesson: recebe tema e nível, pede ao Claude um roteiro JSON no contrato do PRD seção 6, valida com Zod, confere a matemática com mathjs (equivalência de cada linha e resultado final) e refaz uma vez se falhar. Grave em lessons (cache por hash do pedido) e em ai_usage. Aplique o limite diário. Construa a tela /aula conforme docs/design-reference/screens/Aula.dc.html: Orbe, plano da aula, lousa, legenda, controles e botão para perguntar durante a aula (texto primeiro, voz depois).
```
**Aceite:** pedir "equação do 2º grau" gera uma aula correta, repetir o pedido usa o cache sem chamar a API, uso aparece em `ai_usage`.

## 5. Chat com o Orbe
```
Construa /chat conforme Chat.dc.html: lista de conversas, streaming da resposta pela rota /api/orbe/chat, KaTeX, método socrático, atalhos ("Ver na lousa", "Gerar flashcards", "Criar 5 questões", "Resumo de 1 página"). "Ver na lousa" deve abrir /aula com o tema da conversa.
```
**Aceite:** resposta em streaming; atalhos funcionam; histórico persiste por usuário.

## 6. Flashcards com repetição espaçada
```
Implemente /lib/srs (SM-2 com testes), a rota /api/orbe/flashcards (JSON validado) e a tela /flashcards conforme Flashcards.dc.html: lista de baralhos, revisão com virar cartão e os quatro botões mostrando o intervalo previsto, contador "para hoje" no menu.
```
**Aceite:** os intervalos mudam conforme a resposta; contador correto; testes do SRS passam.

## 7. Questões
```
Implemente a rota /api/orbe/questions (múltipla escolha, gabarito conferido pelo servidor, explicação gerada junto) e a tela /questoes conforme Questoes.dc.html. Ao responder, mostre correta/errada, a explicação do Orbe, "Ver na lousa" e "Criar flashcard deste erro". Atualize topic_mastery a cada tentativa.
```
**Aceite:** gabarito sempre confere; domínio por tema muda após responder.

## 8. Materiais
```
Implemente /api/orbe/material (resumo e lista de exercícios) e /materiais conforme Materiais.dc.html. Estado draft → published; no MVP a aprovação é do admin (crie uma tela simples em /admin/materiais, protegida por role).
```
**Aceite:** aluno só vê `published`; admin aprova.

## 9. Progresso e Início
```
Construa /progresso (trilha de álgebra fixa, domínio por tema, tempo de estudo da semana, sequência e conquistas simples) e o Início (/) conforme Progresso.dc.html e Main.dc.html, tudo a partir de attempts, reviews e study_sessions. Sem números inventados.
```
**Aceite:** com dados reais zerados, as telas mostram estados vazios claros e convidam a começar.

## 10. Segurança, moderação e custos
```
Adicione: moderação de entrada e saída com Haiku (autolesão, bullying, conteúdo impróprio) gravando em moderation_events e respondendo com acolhimento; rate limit nas rotas de IA; painel simples de gasto em /admin/uso (por função, modelo e dia); prompt caching no system prompt; degradação para Haiku ao atingir o limite diário. Escreva testes para os limites.
```
**Aceite:** limite funciona; mensagens sensíveis geram evento e resposta adequada.

## 11. Mobile, acessibilidade e deploy
```
Revise todas as telas em 390 px e com teclado e leitor de tela. Corrija contraste e foco. Crie testes Playwright para: cadastro, abrir uma aula, responder uma questão e revisar um flashcard. Faça o deploy na Vercel com as variáveis de ambiente e documente os passos no README.
```
**Aceite:** checklist de "pronto" do CLAUDE.md cumprido; 3 alunos de teste usam do começo ao fim.

---

## Dicas
- Faça commit a cada etapa que funciona.
- Se o Claude Code propuser algo fora do MVP, diga "fora do escopo, volte ao PRD".
- Em qualquer mudança no banco: migração, RLS e teste.
- Meça o custo real nos primeiros testes (`ai_usage`) antes de convidar mais alunos.
