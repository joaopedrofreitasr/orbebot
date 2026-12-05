# Aula por voz (LiveKit) — configuração

A call com o Orbe tem três peças:

| Peça | Onde roda | O que faz |
|---|---|---|
| Site (`/aula`) | Vercel | Tela da call. Pede o "ingresso" em `POST /api/orbe/call` |
| Sala de voz | LiveKit Cloud | Leva o áudio entre o aluno e o Orbe |
| Agente Orbe (`/agent`) | LiveKit Cloud | Ouve (voz → texto), pensa (Claude Sonnet) e fala (texto → voz), em pt-BR |

## 1. Projeto no LiveKit Cloud
1. Crie uma conta em https://cloud.livekit.io (plano gratuito "Build").
2. Crie um projeto (ex.: `orbe`).
3. Em **Settings → API Keys**, crie uma chave e anote: **URL** (`wss://....livekit.cloud`), **API Key** e **API Secret**.

## 2. Vercel (o site)
Em **Settings → Environment Variables** (Production e Preview), tipo secreto:
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`

Depois, **Redeploy**.

## 3. GitHub (publica o agente)
Em **Settings → Secrets and variables → Actions → New repository secret**:

| Segredo | Valor |
|---|---|
| `LIVEKIT_URL` | URL do projeto LiveKit |
| `LIVEKIT_API_KEY` | API Key do LiveKit |
| `LIVEKIT_API_SECRET` | API Secret do LiveKit |
| `ANTHROPIC_API_KEY` | chave da Anthropic (pode ser a mesma do Vercel) |
| `SUPABASE_URL` | Project URL do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | chave `service_role` (ou `secret`) do Supabase |

O workflow `.github/workflows/agent-deploy.yml` roda sozinho a cada push que mexa em `agent/`:
- na primeira vez **cria** o agente e salva `agent/livekit.toml` no branch;
- depois **publica** uma nova versão.

Se rodou antes de os segredos existirem, abra **Actions → Agente de voz (LiveKit Cloud)**, clique na execução que falhou e em **Re-run jobs**.

Região: padrão `us-east`. Para trocar, crie a variável de repositório `LIVEKIT_AGENT_REGION`
(Settings → Secrets and variables → Actions → Variables) antes da primeira criação. Se a região
não existir, o log do workflow mostra a lista das disponíveis.

## 4. Banco
Rode `supabase/migrations/20261203000400_ai_usage_call.sql` (SQL Editor ou `npx supabase db push`).
Ela adiciona a função `call` e a coluna `audio_seconds` em `ai_usage`.

## Ajustes do agente (segredos opcionais no LiveKit Cloud)
| Variável | Padrão | Para quê |
|---|---|---|
| `AI_MODEL_CALL` | `claude-sonnet-5-5` | Modelo do Claude na conversa (Haiku: `claude-haiku-5-5`, mais barato) |
| `ORBE_TTS` | `google/gemini-3.8-flash-lite-tts:Charon` | Voz do Orbe (`provedor/modelo:voz`) |
| `ORBE_TTS_FALLBACK` | `inworld/inworld-tts-1.5-mini:Heitor,inworld/inworld-tts-2:Heitor` | Vozes reserva, em ordem (separadas por vírgula) |
| `ORBE_TTS_SPEED` | `0.85` | Velocidade da fala (1 = normal; menor = mais devagar) |
| `ORBE_STT` | `deepgram/nova-3` | Transcrição da fala do aluno |
| `ORBE_CALL_MAX_MINUTES` | `20` | Tempo máximo de uma aula |

## Aula com roteiro
- O aluno pede um conteúdo → o Orbe chama `preparar_aula` → o navegador busca o roteiro em `POST /api/orbe/lesson` (o mesmo da aula por texto: Sonnet, conferido com `mathjs`, guardado em cache e gravado em `ai_usage`).
- O agente apresenta um passo por vez (RPC `orbe.aula.passo`): o navegador desenha o passo, depois que o anterior termina, e devolve a frase; o Orbe fala a frase. Assim a fala e a lousa andam juntas.
- Interrupção: o Orbe responde à dúvida e chama `continuar_aula`. Um tema novo leva alguns segundos para ficar pronto; um tema já pedido sai do cache na hora.
- Enquanto o roteiro é gerado, o Orbe fala frases de incentivo sorteadas de `agent/src/encouragement.ts` (15 frases, no máximo 4 por espera). Para mudar as frases, edite essa lista.
- Ao fim de cada call, o registro do agente mostra o custo estimado do Claude (`custo da call: US$ ...`), só com números.

## Privacidade
- O ingresso leva só `schoolId` e ano do aluno. Sem nome nem e-mail.
- O agente não grava a conversa (`record: false`) e só registra números em `ai_usage`.
- O aluno só pode publicar o microfone (sem câmera nem tela).

## Voz do Orbe
- Voz definitiva: Google Gemini (Charon), em `ORBE_TTS`, 15% mais devagar (`ORBE_TTS_SPEED`). Se ela falhar, entra a reserva (`ORBE_TTS_FALLBACK`).
- Ao fim de toda aula, o log do agente mostra só números: caracteres falados, segundos de voz, duração e número de falas.
- Para trocar a voz de todos: mude `ORBE_TTS` nos segredos do agente no LiveKit Cloud.
