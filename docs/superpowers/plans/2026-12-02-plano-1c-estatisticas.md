# Plano 1c — Aba de estatísticas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Aba de estatísticas com dominados/aprendendo/esquecidos/novos e as métricas do spec §6.7.
**Architecture:** Cálculos puros em `src/core/stats.ts` sobre cards, notas e revlog; tela `src/ui/StatsScreen.tsx` com gráficos SVG próprios (sem biblioteca) no tema clínico editorial; tempo de resposta medido na tela de estudo.
**Spec:** `docs/superpowers/specs/2026-12-02-app-flashcards-design.md` §6.7

## Global Constraints
- Paleta categórica (validada: `validate_palette.js` PASS nos dois modos), sempre nesta ordem — claro: novo `#3A6FC0`, aprendendo `#D99A2B`, dominado `#109580`, esquecido `#C2502A`; escuro: `#6E9BE0`, `#C48A2A`, `#2FB39C`, `#E07A52`.
- Gráficos de série única usam `--acc`; barras ≤ 24 px, ponta arredondada de 4 px, grade de 1 px, rótulos com as cores de texto, legenda sempre presente com 2 ou mais séries, dica ao passar o dedo ou o mouse em cada barra ou célula.
- Áreas: GO, CIR, CM, PED, PREV, pelo primeiro nível da tag Medway da nota.

## Review Focus
1. Card em revisão cuja última resposta foi "Errei" mas que já saiu do reaprendizado conta como esquecido — Task 1.
2. Dias sem revisão aparecem como zero nas séries (não somem) — Task 1.
3. Vencidos atrasados entram na previsão de hoje — Task 1.
4. Coleção vazia não quebra a tela — Task 2.
5. Nota sem tag de área fica fora do quadro por área, mas entra no total — Task 1.

### Task 1: Cálculos (`src/core/stats.ts` + testes)
**Produces:** `type CardCategory = 'new' | 'learning' | 'mature' | 'forgotten'`; `categorize(card: Card, lastEase: Ease | undefined): CardCategory`; `lastEaseByCard(revlog: RevlogEntry[]): Map<string, Ease>`; `reviewsPerDay(revlog, today, days): number[]`; `forecast(cards, today, days): number[]`; `trueRetention(revlog, today, days): { passed: number; total: number }`; `streak(revlog, today): number`; `areaOf(note: Note): string | null`; `byArea(cards, notes, lastEase): Record<string, Record<CardCategory, number>>`; `hardest(cards, n): Card[]`; `minutesOn(revlog, day): number`.
- [ ] Testes com valores exatos para cada função, incluindo os itens 1, 2, 3 e 5 do Review Focus → FAIL → implementar → PASS → commit `feat: cálculos das estatísticas`.

### Task 2: Tela e tempo de resposta
**Files:** `src/ui/StatsScreen.tsx`, `src/ui/stats.css`, `src/ui/charts.tsx` (Bars, Heatmap, SegmentBar); modificar `HomeScreen.tsx` (botão "Estatísticas"), `App.tsx`, `StudyScreen.tsx` e `study.ts` (`answer(ease, timeMs?)`, limite 60 000).
- [ ] Testes: a tela mostra os quatro números com rótulos; o filtro de área muda os números; coleção vazia mostra "Ainda não há revisões"; responder um card grava `timeMs` > 0 e ≤ 60 000 → FAIL → implementar → PASS → commit `feat: aba de estatísticas`.
- [ ] Ensaio com a coleção real (contagens por categoria somam o total de cards).
