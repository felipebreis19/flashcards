# Plano 1b — FSRS e botões configuráveis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o agendador SM-2 pelo FSRS-6 com os parâmetros do Felipe, e oferecer 2 botões (padrão) ou 4.

**Architecture:** O exportador usa o próprio Anki (`col._backend.compute_fsrs_params` e `compute_memory_state`) para calcular os 21 parâmetros pessoais e a estabilidade/dificuldade de cada card; o pacote passa a levar esses dados. No app, `src/core/fsrs.ts` substitui `sm2.ts` com a mesma assinatura de `answerCard`, usando `ts-fsrs` (FSRS-6, 21 parâmetros). Vencimentos migrados não mudam.

**Tech Stack:** ts-fsrs 5.x (FSRS-6), anki 26.09.5 (Python).

**Spec:** `docs/superpowers/specs/2026-12-02-app-flashcards-design.md` (§6.5)

## Global Constraints
- FSRS-6, 21 parâmetros; retenção desejada padrão 0.9; passos de aprendizado `1m, 10m`; reaprendizado `10m`; intervalo máximo 36500; fuzz ligado no app.
- Botões: padrão 2 ("Errei" = nota 1, "Acertei" = nota 3); opção 4 (De novo/Difícil/Bom/Fácil = 1–4).
- Vencimentos da migração preservados (verify.py continua OK).
- Tudo das Global Constraints do plano 1 continua valendo.

## Review Focus
1. Card review migrado sem estado de memória (Anki não calculou) — usa estabilidade = intervalo atual e dificuldade 5 — teste na Task 2.
2. Card em reaprendizado ou aprendizado migrado (stepIndex) continua do passo certo — teste na Task 2.
3. Revisão atrasada (vencida há dias) usa os dias realmente decorridos desde a última revisão — teste na Task 2.
4. Teclas no modo de 2 botões: 1 = Errei; 2 ou 3 = Acertei — teste na Task 3.
5. Mudar a retenção desejada vale para os próximos agendamentos, sem mexer nos vencimentos já marcados — teste na Task 3.

---

### Task 1: Exportador com parâmetros e estado de memória

**Files:** Modify `tools/import_anki/export_bundle.py`, `tools/import_anki/tests/test_export.py`, `src/core/model.ts`

**Interfaces:**
- Produces: `DeckConfig.fsrsParams: number[]` (21), `DeckConfig.desiredRetention: number`; `Card.stability: number | null`, `Card.difficulty: number | null`, `Card.lastReview: number | null` (epoch ms da última revisão no revlog).

- [ ] Teste: `test_exporta_parametros_e_memoria` — pacote tem `deckConfigs[0].fsrsParams` com 21 números e `desiredRetention == 0.9`; card revisado tem `stability > 0`, `difficulty` entre 1 e 10 e `lastReview` igual ao maior id do revlog dele; card novo tem os três `null`.
- [ ] Rodar `python3 -m pytest tools/import_anki -q` → FAIL.
- [ ] Implementar: na cópia de trabalho, `compute_fsrs_params(search="", current_params=[], ignore_revlogs_before_ms=0, num_of_relearning_steps=1, health_check=False)`; se vier vazio (poucas revisões), usar os padrões do FSRS-6; gravar em cada preset (`fsrsParams6`) e chamar `compute_memory_state(cid)` para cards não novos.
- [ ] PASS; rodar na coleção real → `verify.py` OK. Commit `feat: exportador leva parâmetros FSRS e estado de memória`.

### Task 2: Agendador FSRS

**Files:** Create `src/core/fsrs.ts`, `src/core/fsrs.test.ts`; Modify `src/data/study.ts`, `src/core/model.ts`, `src/test/fixtures.ts`; Delete `src/core/sm2.ts`, `src/core/sm2.test.ts`

**Interfaces:**
- Produces: `answerCard(card: Card, ease: Ease, cfg: DeckConfig, now: number, opts?: { fuzz?: boolean }): { card: Card; log: RevlogEntry }` (mesma forma do sm2), `DEFAULT_FSRS_PARAMS: number[]`.

- [ ] Testes (fuzz desligado):
  - novo + Bom → `learning`, `dueAt = now + 10 min`; novo + De novo → `dueAt = now + 1 min`
  - learning no último passo + Bom → `review`, `dueDay = hoje + ivl`, `stability > 0`
  - review S=30 D=5 vencido hoje: intervalos crescem de Difícil < Bom < Fácil
  - review + De novo → `relearning`, `lapses+1`, estabilidade menor que antes, `dueAt = now + 10 min`
  - retenção 0.95 dá intervalo menor que 0.9 para o mesmo card
  - review migrado sem S/D usa S = ivl e D = 5 (não quebra)
  - revisão 10 dias atrasada: Bom dá intervalo maior que no dia certo
  - revlog com `ease`, `kind: 'review'`, `ivl` em dias
- [ ] FAIL → implementar (mapear `Card` ↔ cartão do ts-fsrs: `state`, `stepIndex` ↔ `learning_steps`, `lastReview` ↔ `last_review`, review `dueDay` ↔ `due`) → PASS.
- [ ] `study.ts` passa a usar `fsrs.answerCard`; remover sm2; suíte inteira verde. Commit `feat: agendador FSRS-6 com parâmetros pessoais`.

### Task 3: Botões e retenção nos ajustes

**Files:** Modify `src/ui/settings.ts`, `src/ui/SettingsScreen.tsx`, `src/ui/StudyScreen.tsx` e testes

**Interfaces:**
- `UiSettings.gradeButtons: 2 | 4` (padrão 2). Retenção: `setDesiredRetention(r: number): Promise<void>` em `src/data/study.ts`, grava em todos os `deckConfigs`; ajustes mostram 85% / 90% / 95%.

- [ ] Testes: modo 2 mostra só "Errei" e "Acertei"; tecla 2 responde Acertei (nota 3); modo 4 mostra os quatro; `setDesiredRetention(0.95)` muda os configs e não muda `dueDay` de nenhum card.
- [ ] FAIL → implementar → PASS. Commit `feat: 2 ou 4 botões e retenção desejada`.

### Task 4: Ensaio com a coleção real
- [ ] Reexportar a cópia real, `verify.py` OK, rodar `rehearsal.test.ts` (contagens iguais ao Anki), e registrar no `ensaio-plano-1.md` os parâmetros calculados e a quantidade de cards com estado de memória.
