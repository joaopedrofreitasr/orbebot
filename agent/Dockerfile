# syntax=docker/dockerfile:1
# Imagem do agente de voz do Orbe para o LiveKit Cloud.
# Baseada no modelo oficial do CLI do LiveKit (Node 22), usando npm em vez de pnpm.
ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-slim AS base
# Certificados do sistema: o núcleo nativo do LiveKit lê a cadeia de confiança do SO.
RUN apt-get update -qq && apt-get install --no-install-recommends -y ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Baixa arquivos de modelos dos plugins (camada em cache entre mudanças de código).
RUN npx livekit-agents download-files
COPY . .
RUN npm run build && npm prune --omit=dev

FROM base
ARG UID=10001
RUN adduser --disabled-password --gecos "" --home "/app" --shell "/sbin/nologin" --uid "${UID}" appuser
WORKDIR /app
COPY --from=build --chown=appuser:appuser /app /app
USER appuser
ENV NODE_ENV=production
# "start" conecta o worker ao LiveKit e espera alunos entrarem nas aulas.
CMD ["node", "dist/main.js", "start"]
