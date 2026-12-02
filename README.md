# Pacote de entrega: Orbe (MVP)

Tudo o que o Claude Code precisa para construir o MVP do Orbe.

```
CLAUDE.md                 regras e contexto (o Claude Code lê sozinho)
docs/PRD.md               o que construir, telas, dados, rotas e contrato da lousa
docs/DESIGN.md            tokens, componentes e mobile
docs/PROMPTS.md           prompts em ordem, com critério de aceite
docs/design-reference/    telas desenhadas (.dc.html) e o protótipo funcionando da lousa
assets/orbe-3d.png        mascote
```

## Como começar
1. Crie uma pasta vazia para o projeto e copie **todo o conteúdo** deste pacote para dentro dela.
2. Abra um terminal na pasta e rode `claude`.
3. Cole o primeiro prompt de `docs/PROMPTS.md` (item 0) e siga em ordem.
4. Crie as contas necessárias: Anthropic (com crédito de API), Supabase e Vercel.

## Para abrir os arquivos de referência
- `docs/design-reference/whiteboard-prototype.html`: abra no navegador. É o protótipo da lousa com 4 aulas de exemplo e voz.
- `docs/design-reference/screens/*.dc.html`: são arquivos do editor de design. Para **ver** as telas, use o canvas publicado (link na conversa). Servem de consulta, não de código.
