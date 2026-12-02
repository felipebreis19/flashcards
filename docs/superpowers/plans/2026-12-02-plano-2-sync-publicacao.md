# Plano 2 — Sincronização automática e publicação Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** O app publicado em `https://felipebreis19.github.io/flashcards/`, instalável no celular, no tablet e no Windows, com a coleção sincronizando sozinha pelo Supabase e funcionando 100% offline.

**Architecture:** O IndexedDB continua sendo a fonte da verdade em cada aparelho. Cada gravação local também entra numa fila (`outbox`). Um motor de sincronização envia a fila e baixa as mudanças dos outros aparelhos, usando `updated_at` do servidor como cursor. Isso acontece ao abrir o app, quando a rede volta, a cada 60 s com o app aberto e 2 s depois de cada resposta ou edição. O Supabase guarda as mesmas tabelas, com Row Level Security por usuário. As imagens ficam no Storage (bucket privado `media`). O login é por link mágico no e-mail, feito uma vez por aparelho. A publicação acontece pelo GitHub Pages via GitHub Actions a cada push em `main`.

**Tech Stack:** @supabase/supabase-js 2, Supabase (Postgres 17, Auth, Storage) no plano gratuito, região `sa-east-1`; GitHub Actions + Pages.

**Spec:** `docs/superpowers/specs/2026-12-02-app-flashcards-design.md` §6.9 e §3

## Global Constraints
- Custo zero. Projeto Supabase gratuito chamado `flashcards`, região São Paulo; o custo tem de ser confirmado como US$ 0 antes de criar.
- Revisões nunca conflitam: o revlog só cresce (insert com id único, `on conflict do nothing`).
- Edição do mesmo card ou nota em dois aparelhos: vence o `mtime` mais recente, e a versão perdedora é guardada em `note_history`. Nada se perde (spec §6.9).
- RLS em todas as tabelas: `user_id = auth.uid()`. Nenhuma chave secreta no código; só a URL do projeto e a chave publicável.
- A chave publicável e a URL entram no build por variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`.
- O app continua funcionando sem login e sem rede; a sincronização só liga depois do login.
- Despertador: um workflow agendado do GitHub Actions faz uma consulta simples ao banco a cada 3 dias, para o Supabase não pausar o projeto.
- `vite.config.ts` com `base: '/flashcards/'`.

## Review Focus
1. Card respondido offline em dois aparelhos antes de sincronizar: os dois revlogs sobem, e o card final fica com o estado da resposta mais recente.
2. Conexão cai no meio de um envio: nada some da fila até o servidor confirmar.
3. Primeiro login num aparelho novo com a coleção já na nuvem: baixa tudo, inclusive as imagens, sem duplicar.
4. Imagem com nome com espaço ou acento sobe e desce com o mesmo nome.
5. Sessão expirada: o app continua funcionando offline e pede login de novo sem perder a fila.

---

### Task 1: Projeto Supabase e esquema
- [ ] `get_cost`/`confirm_cost` (gratuito) → `create_project` (`flashcards`, `sa-east-1`, org do Felipe).
- [ ] Migração `0001_schema`: tabelas `notetypes, notes, cards, decks, deck_configs, revlog, note_history`, com colunas espelhando `src/core/model.ts` (tipos JSON em `jsonb`) + `user_id uuid default auth.uid()`, `updated_at timestamptz default now()` com trigger, `deleted boolean default false`; PK `(user_id, id)`; índice em `(user_id, updated_at)`; RLS com políticas select/insert/update para `auth.uid() = user_id`; bucket privado `media` com política por pasta `<uid>/`.
- [ ] `get_advisors` (security) sem alertas críticos.

### Task 2: Fila local e motor de sincronização
**Files:** `src/data/sync/outbox.ts`, `src/data/sync/engine.ts`, `src/data/sync/remote.ts` (interface `Remote` com `push(changes)`, `pull(since)`, `uploadMedia`, `downloadMedia`), `src/data/sync/supabaseRemote.ts`; Dexie versão 2 com as tabelas `outbox` e `note_history` e a meta `syncCursor`.
- [ ] Testes com um `Remote` em memória: Review Focus 1, 2, 3 e 4; LWW guarda o perdedor em `note_history`; revlog duplicado ignorado.
- [ ] `study.ts`, `importBundle.ts` e `setDesiredRetention` passam a gravar via funções que também enfileiram.
- [ ] Gatilhos: abrir, `online`, intervalo de 60 s, 2 s depois de cada mudança.

### Task 3: Login e indicador de sincronização
**Files:** `src/ui/AccountScreen.tsx` (dentro de Ajustes), indicador discreto no topo do início ("sincronizado agora", "offline — 12 alterações na fila").
- [ ] Testes: sem login o app funciona; com sessão expirada (Review Focus 5) a fila é mantida e aparece "Entrar de novo".
- [ ] Link mágico com redirecionamento para `https://felipebreis19.github.io/flashcards/`.

### Task 4: Migração para a nuvem
- [ ] Na primeira sincronização de uma coleção importada, sobe tudo em lotes de 500, com progresso, imagens incluídas.
- [ ] Alternativa: o Claude sobe a coleção direto do pacote pelo conector (SQL em lotes), para o primeiro aparelho só baixar.

### Task 5: Publicação
- [ ] `.github/workflows/deploy.yml` (build com as variáveis públicas → GitHub Pages) e `.github/workflows/keepalive.yml` (a cada 3 dias).
- [ ] Ativar o Pages (fonte: GitHub Actions) nas configurações do repositório.
- [ ] Testar em `https://felipebreis19.github.io/flashcards/`: instala, abre offline, sincroniza entre duas abas com o mesmo login.
