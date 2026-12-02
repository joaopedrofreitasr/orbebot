# DESIGN — Orbe

Direção: **lousa de giz**. Interface escura e monocromática (preto, grafite, branco), com um único toque de cor semântica. O Orbe é um robô 3D prateado com capelo. Títulos da lousa em letra manuscrita; matemática em serifa itálica.

## Tokens

### Cores
| Token | Valor | Uso |
|---|---|---|
| `bg` | `#09090a` | fundo da aplicação |
| `panel` | `#111113` | cartões e painéis |
| `panel-2` | `#17171a` | itens dentro de cartões |
| `panel-3` | `#1d1d21` | item ativo, hover forte |
| `border` | `#26262b` | bordas padrão |
| `border-strong` | `#3a3a41` | bordas de destaque |
| `text` | `#f4f4f5` | texto principal |
| `text-soft` | `#c9c9cf` | texto secundário forte |
| `muted` | `#8e8e96` | legendas, metadados |
| `faint` | `#6b6b72` | rótulos de seção |
| `success` | `#3ddc84` | ao vivo, acerto, concluído |
| `warning` | `#f5b942` | atenção, domínio baixo |
| `danger` | `#ff6b6b` | erro |
| `primary-bg` / `primary-fg` | `#f4f4f5` / `#0a0a0a` | botão principal |

Cor nunca é o único sinal: acompanhe com texto, ícone ou forma.

### Tipografia
| Uso | Fonte |
|---|---|
| Interface | **Inter** 400, 500, 600, 700 |
| Títulos da lousa e destaques manuscritos | **Caveat** 500, 700 |
| Matemática | **STIX Two Text** itálico (ou KaTeX com fonte equivalente) |
Escala: 12 / 13 / 14 / 15 / 17 / 20 / 28 / 44 (título da lousa 52).

### Forma e espaço
- Raio: cartões grandes 24 a 28 px, cartões 18 a 22 px, botões e chips 999 px (pílula), campos 12 px.
- Menu lateral: 248 px. Espaço entre blocos: 18 a 22 px. Padding de página: 28 × 32 px.
- Alvos de toque mínimos de 44 px.

## Componentes (construir uma vez, reutilizar)
- **Nav**: logo "Orbe" com ícone de rosto, grupo "Aprender", item ativo com fundo `panel-3`, contador no Flashcards, cartão do aluno no rodapé. No celular vira barra inferior.
- **Mascot**: imagem `orbe-3d.png`, prop `size`, `object-fit: cover`, `object-position: 50% 0`. A borda é suavizada para fundos escuros.
- **Pill / Chip**: borda `border`, fundo `panel`; selecionado = fundo `primary-bg`.
- **Card**: `panel`, borda `border`, raio 22.
- **PrimaryButton**: `primary-bg`, texto `primary-fg`, pílula, semibold.
- **Progress**: trilho `border`, preenchimento `text`.
- **Whiteboard**: ver `docs/PRD.md` seção 6. Fundo `#0a0a0c`, giz `text`, anotações em verde-menta, destaque âmbar, caneta com brilho.
- **Message bubble**: aluno = pílula clara; Orbe = cartão `panel-2` com avatar.
- **Flashcard**: cartão grande central, chip "Pergunta/Resposta", quatro botões com intervalo previsto.

## Mapeamento telas → referência
Ver tabela em `docs/PRD.md` seção 3. Os arquivos `.dc.html` são desenhos para consulta. **Reconstrua em React + Tailwind**; não copie o markup.

## Mobile
As telas foram desenhadas em 1440 px. Para 390 px:
- Menu lateral → barra inferior com 5 atalhos (Início, Aula, Chat, Cartões, Mais).
- Aula ao vivo: lousa em tela cheia, Orbe e plano da aula em um painel recolhível, controles fixos embaixo.
- Grades de 4 colunas → 2 colunas ou lista.
- Chat: histórico em gaveta.

## Movimento
- Escrita na lousa: revelação da esquerda para a direita com a caneta.
- Destaque: fundo que cresce atrás do termo. Risco: linha que se desenha.
- Respeite `prefers-reduced-motion`: reduza ou elimine a animação.

## Conteúdo
Português do Brasil, tom acolhedor e direto. Sem emoji como ícone. Mensagens de erro dizem o que houve e como resolver.
