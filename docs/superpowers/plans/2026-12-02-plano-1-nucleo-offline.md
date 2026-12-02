# Plano 1 — Núcleo offline (estudar a coleção migrada) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um app web instalável que importa a coleção do Anki do Felipe (perfil IAMSPE) com agendamento e histórico intactos e permite estudá-la offline, por baralho ou por tag, na tela "Clínico editorial" com o card de substituição.

**Architecture:** React + TypeScript (Vite) como PWA; todo o estado mora no IndexedDB (Dexie). O núcleo (`src/core`) é TypeScript puro e testável: modelo, dias, SM-2, fila e renderização dos cards. A migração é um script Python que usa o pacote oficial `anki` para ler a coleção e gera um pacote `.zip` (JSON + imagens) que o app importa. Sincronização, editor, busca, estatísticas e integração com o Claude ficam para os planos 2 a 5.

**Tech Stack:** Vite 6, React 19, TypeScript 5 (strict), Dexie 4, Vitest + @testing-library/react + fake-indexeddb, vite-plugin-pwa, JSZip; Python 3.11+ com `anki` (pip) e pytest para o importador. Fonte Fraunces (self-hosted via @fontsource/fraunces, para funcionar offline).

**Spec:** `docs/superpowers/specs/2026-12-02-app-flashcards-design.md`

**Roadmap dos próximos planos (fora deste):** 2) Supabase, login e sincronização automática + despertador; 3) Editor (texto rico, cores, tabelas), editor de imagem, criação de oclusão, rascunho com caneta, selo "editado por você"; 4) Navegador/busca (texto + aproximada offline), estatísticas, painel inicial (contagem regressiva, meta, sequência); 5) Integração com o Claude via conector Supabase e atualização do /checkin.

## Global Constraints

- Custo zero; nada de API paga.
- Funciona 100% offline depois de instalado (fontes, código e imagens locais).
- Tema "Clínico editorial" claro: fundo `#F6F1E7`, cartão `#FFFDF8`, linha `#E4DCCB`, tinta `#1E1B16`, texto suave `#7A6F60`, acento `#C2502A`, etiqueta de substituição fundo `#F3E6D8` / borda `#D9B49A` / texto `#7A3519`, pílula fundo `#EFE4D2` / texto `#8A3D1E`. Escuro: fundo `#17140F`, cartão `#211D17`, linha `#3A332A`, tinta `#EDE6D8`, suave `#A39985`, acento `#E07A52`, etiqueta `#3A271D`/`#7A4A33`/`#F2C2A8`, pílula `#2E261D`/`#E9A27F`. Fonte: Fraunces.
- Modo de cor padrão segue o aparelho; o usuário pode fixar claro ou escuro.
- Interface em português do Brasil, frases curtas, sem "por favor", sem exclamação.
- Todo botão de apagar exige um segundo toque de confirmação.
- Dia de estudo vira às 4h (rollover 4) no fuso do aparelho (o do Felipe é UTC−3).
- Estudar por tag ou por baralho atualiza o mesmo card; não existem cópias.
- Migra só o perfil `IAMSPE`.

## Review Focus

1. Revisão feita entre 0h e 4h conta para o dia anterior (rollover 4) — teste em Task 3.
2. Opções de substituição com HTML dentro (`<b>`, `&nbsp;`) ou com "/" escapado — teste em Task 5.
3. Cards que estavam no baralho filtrado "🎯 Sprint IAMSPE + SUS-SP" (58 cards com `odid`) voltam para o baralho de origem com o vencimento original (`odue`) — teste em Task 6.
4. Imagens com nome contendo espaço, acento ou `%` referenciadas no HTML dos cards aparecem no app — teste em Task 6 (empacotamento) e Task 7 (resolução da URL).
5. Card de oclusão com vários retângulos do mesmo `cN` e com `oi=1` (esconder todos vs. só o ativo) — teste em Task 5.

---

### Task 1: Projeto, tema e casca do app

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/ui/theme.css`, `src/ui/settings.ts`, `src/test/setup.ts`
- Test: `src/ui/settings.test.ts`, `src/App.test.tsx`

**Interfaces:**
- Produces: `type ColorMode = 'system'|'light'|'dark'`; `type CounterMode = 'numbers'|'remaining'`; `interface UiSettings { colorMode: ColorMode; counterMode: CounterMode; showProgressBar: boolean }`; `loadSettings(): UiSettings`, `saveSettings(s: UiSettings): void` (localStorage chave `fc.settings`, padrão `{colorMode:'system',counterMode:'numbers',showProgressBar:true}`); `applyColorMode(mode: ColorMode): void` (define `data-mode="light|dark"` em `<html>` resolvendo `system` por `matchMedia('(prefers-color-scheme: dark)')`). CSS variables em `theme.css`: `--bg --card --line --ink --mute --acc --chip --chip-border --chip-ink --pill --pill-ink` com os valores das Global Constraints para `[data-mode=light]` e `[data-mode=dark]`.

- [ ] **Step 1:** Scaffold com `npm create vite@latest . -- --template react-ts`; adicionar dependências `dexie jszip @fontsource/fraunces` e dev `vitest jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb vite-plugin-pwa`; `vitest` com `environment: 'jsdom'` e `setupFiles: ['src/test/setup.ts']` (importa `fake-indexeddb/auto` e `@testing-library/jest-dom`).
- [ ] **Step 2: Escrever testes que falham**

```ts
test('padrões quando não há nada salvo', () => {
  localStorage.clear()
  expect(loadSettings()).toEqual({ colorMode: 'system', counterMode: 'numbers', showProgressBar: true })
})
test('salva e recarrega', () => {
  saveSettings({ colorMode: 'dark', counterMode: 'remaining', showProgressBar: false })
  expect(loadSettings().counterMode).toBe('remaining')
})
test('JSON corrompido volta ao padrão', () => {
  localStorage.setItem('fc.settings', '{oops'); expect(loadSettings().colorMode).toBe('system')
})
test('applyColorMode dark marca o html', () => {
  applyColorMode('dark'); expect(document.documentElement.dataset.mode).toBe('dark')
})
```
`App.test.tsx`: renderiza `<App/>` e espera o texto `Baralhos`.
- [ ] **Step 3:** Rodar `npx vitest run` → FAIL (módulos inexistentes).
- [ ] **Step 4:** Implementar `settings.ts`, `theme.css` e `App.tsx` mínimo (cabeçalho "Baralhos").
- [ ] **Step 5:** `npx vitest run` → PASS. `npx tsc --noEmit` → sem erros.
- [ ] **Step 6:** Commit `feat: casca do app com tema clínico editorial`.

---

### Task 2: Modelo de dados e banco local

**Files:**
- Create: `src/core/model.ts`, `src/data/db.ts`
- Test: `src/data/db.test.ts`

**Interfaces:**
- Produces (`model.ts`):
```ts
export type NotetypeKind = 'basic' | 'cloze' | 'image-occlusion' | 'substitution' | 'template'
export interface Template { name: string; front: string; back: string }   // sintaxe de template do Anki
export interface Notetype { id: string; name: string; kind: NotetypeKind; fieldNames: string[]; templates: Template[]; css: string }
export interface Note { id: string; notetypeId: string; fields: string[]; tags: string[]; claudeSeal: boolean; comment: string; mtime: number }
export type CardState = 'new' | 'learning' | 'review' | 'relearning'
export interface Card {
  id: string; noteId: string; ord: number; deckId: string
  state: CardState; suspended: boolean; buried: boolean
  dueDay: number | null      // dia de estudo (ver days.ts) para review
  dueAt: number | null       // epoch ms para learning/relearning
  newPosition: number | null // ordem dos novos
  ivl: number; ease: number; reps: number; lapses: number; stepIndex: number
  flag: 0|1|2|3|4|5|6|7; mtime: number
}
export interface Deck { id: string; name: string; configId: string }   // name com '::' para hierarquia
export interface DeckConfig { id: string; learnSteps: number[]; relearnSteps: number[]; newPerDay: number; reviewsPerDay: number;
  graduatingIvl: number; easyIvl: number; startingEase: number; easyBonus: number; hardFactor: number; ivlFactor: number;
  maxIvl: number; lapseMult: number; minLapseIvl: number; leechThreshold: number }
export interface RevlogEntry { id: number; cardId: string; ease: 1|2|3|4; ivl: number; lastIvl: number; ease_factor: number; timeMs: number; kind: 'learn'|'review'|'relearn'|'filtered'|'manual' }
```
- Produces (`db.ts`): `class FcDb extends Dexie` com tabelas `notetypes`, `notes` (índices `id, *tags`), `cards` (`id, noteId, deckId, state, dueDay, dueAt`), `decks` (`id, name`), `deckConfigs`, `revlog` (`id, cardId`), `media` (`name` → `{name: string; blob: Blob}`), `meta` (`key`). Exporta `db: FcDb` e `resetDb(): Promise<void>`.

- [ ] **Step 1: Teste que falha**
```ts
test('guarda e busca card por deck e nota por tag', async () => {
  await resetDb()
  await db.notes.put({ id:'n1', notetypeId:'t', fields:['a'], tags:['GO::Obstetrícia::Puerpério'], claudeSeal:false, comment:'', mtime:1 })
  await db.cards.put({ id:'c1', noteId:'n1', ord:0, deckId:'d1', state:'review', suspended:false, buried:false, dueDay:10, dueAt:null, newPosition:null, ivl:5, ease:2500, reps:3, lapses:0, stepIndex:0, flag:0, mtime:1 })
  expect(await db.cards.where('deckId').equals('d1').count()).toBe(1)
  expect(await db.notes.where('tags').equals('GO::Obstetrícia::Puerpério').count()).toBe(1)
})
```
- [ ] **Step 2:** `npx vitest run src/data` → FAIL.
- [ ] **Step 3:** Implementar `model.ts` e `db.ts` (ease em permil, como no Anki: 2500 = 2,5).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: modelo de dados e IndexedDB`.

---

### Task 3: Dias de estudo e agendador SM-2

**Files:**
- Create: `src/core/days.ts`, `src/core/sm2.ts`
- Test: `src/core/days.test.ts`, `src/core/sm2.test.ts`

**Interfaces:**
- Produces: `studyDay(epochMs: number, rolloverHour = 4): number` — número de dias desde 1970-01-01 no fuso local, considerando que o dia começa às `rolloverHour`. `answerCard(card: Card, ease: 1|2|3|4, cfg: DeckConfig, now: number, fuzz?: (ivl:number)=>number): { card: Card; log: RevlogEntry }` — puro, sem acesso ao banco; `fuzz` padrão = fuzz do Anki, nos testes passe `x=>x`.
- Comportamento = agendador v3 do Anki (SM-2): passos em minutos; Bom no último passo de aprendizado → review com `graduatingIvl`; Fácil em new/learning → `easyIvl`; review: Difícil `max(ivl+1, ivl*hardFactor)`, Bom `max(hard+1, (ivl + atraso/2)*ease*ivlFactor)`, Fácil `max(good+1, (ivl+atraso)*ease*easyBonus)`; ease −200 (De novo), −150 (Difícil), +150 (Fácil), mínimo 1300; De novo em review → relearning, `lapses+1`, novo ivl = `max(minLapseIvl, ivl*lapseMult)`; tudo limitado a `maxIvl`.

- [ ] **Step 1: Testes que falham** (TZ fixo: rodar com `TZ=America/Fortaleza`)
```ts
test('3h59 ainda é o dia anterior; 4h00 é o novo dia', () => {
  expect(studyDay(new Date('2026-12-03T03:59:00-03:00').getTime())).toBe(studyDay(new Date('2026-12-02T12:00:00-03:00').getTime()))
  expect(studyDay(new Date('2026-12-03T04:00:00-03:00').getTime())).toBe(studyDay(new Date('2026-12-02T12:00:00-03:00').getTime()) + 1)
})
const cfg: DeckConfig = { id:'c', learnSteps:[1,10], relearnSteps:[10], newPerDay:20, reviewsPerDay:200, graduatingIvl:1, easyIvl:4,
  startingEase:2.5, easyBonus:1.3, hardFactor:1.2, ivlFactor:1, maxIvl:36500, lapseMult:0, minLapseIvl:1, leechThreshold:8 }
test('novo + Bom vai para o passo de 10 min', ...)          // state 'learning', stepIndex 1, dueAt = now + 10*60_000
test('learning no último passo + Bom gradua com 1 dia', ...)  // state 'review', ivl 1, ease 2500
test('novo + Fácil gradua com 4 dias', ...)                   // ivl 4
test('review ivl 10 ease 2500 no dia: Difícil 12, Bom 25, Fácil 32', ...)
test('review com 4 dias de atraso: Bom = (10+2)*2.5 = 30', ...)
test('De novo em review: relearning, lapses+1, ease 2300, ivl 1', ...)
test('ease nunca fica abaixo de 1300', ...)
test('revlog registra ease, ivl, lastIvl e kind', ...)
```
- [ ] **Step 2:** `TZ=America/Fortaleza npx vitest run src/core` → FAIL.
- [ ] **Step 3:** Implementar `days.ts` e `sm2.ts`. Fuzz padrão igual ao do Anki (faixas: <2,5 dias sem fuzz; até 7 dias ±15%; até 20 ±10%; acima ±5%).
- [ ] **Step 4:** PASS. Adicionar `"test": "TZ=America/Fortaleza vitest run"` no `package.json`.
- [ ] **Step 5:** Commit `feat: dias de estudo com rollover e agendador SM-2`.

---

### Task 4: Fila de estudo por baralho ou por tag

**Files:**
- Create: `src/core/queue.ts`, `src/data/study.ts`
- Test: `src/core/queue.test.ts`, `src/data/study.test.ts`

**Interfaces:**
- Consumes: `Card`, `Note`, `Deck`, `DeckConfig` (Task 2); `studyDay`, `answerCard` (Task 3).
- Produces:
  - `type Scope = { kind: 'deck'; deckName: string } | { kind: 'tag'; tag: string }` — `deckName` inclui sub-baralhos (prefixo `nome::`); `tag` inclui sub-tags (`GO::Obstetrícia` casa `GO::Obstetrícia::Puerpério`).
  - `buildQueue(cards: Card[], notes: Map<string, Note>, decks: Deck[], configs: Map<string, DeckConfig>, scope: Scope, today: number, now: number, doneToday: Map<string, {newDone: number; revDone: number}>): { next: Card | null; counts: { new: number; learning: number; review: number } }` — ordem: learning vencido → review vencido (por `dueDay`) → novos (por `newPosition`); ignora suspensos/enterrados; limites diários por baralho de origem do card (o limite do baralho vale mesmo quando estudado pela tag).
  - `startSession(scope: Scope): Promise<Session>` e `Session.answer(ease): Promise<void>` em `study.ts`: grava o card atualizado e o revlog numa transação Dexie e recalcula a fila. `Session.current: Card | null`, `Session.counts`, `Session.doneInSession: number`.

- [ ] **Step 1: Testes que falham**
```ts
test('ordem: learning vencido, depois review, depois novos', ...)
test('escopo de baralho inclui sub-baralhos', ...)
test('escopo de tag inclui sub-tags e cards de baralhos diferentes', ...)
test('suspensos e enterrados ficam fora', ...)
test('limite de 20 novos por dia vale por baralho, também estudando por tag', ...)
// study.test.ts — regra do Felipe:
test('responder pela tag tira o card das pendências do baralho', async () => {
  // semente: card review vencido hoje no baralho 'Cards do Sucesso::3 GO' com tag GO::Obstetrícia::Puerpério
  const s = await startSession({ kind:'tag', tag:'GO::Obstetrícia' })
  await s.answer(3)
  const deck = await startSession({ kind:'deck', deckName:'Cards do Sucesso::3 GO' })
  expect(deck.counts.review).toBe(0)
  expect(await db.revlog.count()).toBe(1)
})
```
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: fila de estudo por baralho e por tag sobre o mesmo card`.

---

### Task 5: Renderização dos cards (substituição, omissão, oclusão, templates)

**Files:**
- Create: `src/core/render/substitution.ts`, `src/core/render/cloze.ts`, `src/core/render/occlusion.ts`, `src/core/render/template.ts`, `src/core/render/index.ts`
- Test: um `*.test.ts` para cada arquivo

**Interfaces:**
- Produces: `renderCard(note: Note, notetype: Notetype, ord: number, side: 'front'|'back'): string` (HTML) em `index.ts`, despachando por `notetype.kind`. Classes CSS fixas que a UI estiliza: `.fc-sub` (etiqueta da frente), `.fc-sub-sep` (barra), `.fc-resolved` (parte resolvida no verso, terracota itálico, sem fundo, sem sublinhado), `.fc-cloze` (lacuna), `.fc-io-mask`, `.fc-io-mask.active`.
- **Sintaxe da substituição (decisão do plano):** `{{s::opção1/opção2/…}}`; a correta tem `*` antes: `{{s::*baby blues/depressão pós-parto}}`; opção vazia permitida: `autolimitado{{s::*/a}}`. `\/` é uma barra literal. A ordem de exibição é a ordem escrita.
  - Frente: se alguma opção é vazia, mostra `(<opções não vazias juntas por " / ">)` dentro de `.fc-sub`; senão as opções separadas por `<span class="fc-sub-sep">/</span>` dentro de `.fc-sub`.
  - Verso: a frase inteira trocada; a opção correta envolta em `.fc-resolved`, e o realce se estende à palavra inteira à qual o campo está colado (letras/hífens adjacentes fora de tags HTML).
- Omissão: sintaxe do Anki `{{cN::texto::dica}}`; frente: lacuna ativa vira `<span class="fc-cloze">[…]</span>` ou `[dica]`, as outras aparecem como texto; verso: lacuna ativa em `.fc-resolved`. `ord` = N−1. Vale também para `{{cloze:Campo}}` dentro de templates.
- Oclusão: campo `Oclusão` com `{{cN::image-occlusion:rect:left=..:top=..:width=..:height=..:oi=1}}` sobre o campo `Imagem`; gera `<div class="fc-io"><img…><div class="fc-io-mask" style="left:%;top:%;width:%;height:%">` por retângulo; frente: máscaras de N ativas com `.active`, demais visíveis se `oi=1` (esconde todos) e removidas se `oi` ausente; verso: remove só as ativas. Mostra `Cabeçalho` acima e `Verso Extra` no verso.
- Template (tipos "IAMSPE · …" e Básico): subconjunto do Anki — `{{Campo}}`, `{{#Campo}}…{{/Campo}}`, `{{^Campo}}…{{/Campo}}`, `{{FrontSide}}`, `{{cloze:Campo}}`, `{{text:Campo}}`; campo inexistente vira vazio.

- [ ] **Step 1: Testes que falham** (valores exatos)
```ts
const FRONT_SRC = 'O {{s::*baby blues/depressão pós-parto}} é autolimitado{{s::*/a}} e caracteriza-se por labilidade emocional.'
test('frente mostra as opções na etiqueta, sem revelar qual é a certa', () => {
  const h = renderSubstitution(FRONT_SRC, 'front')
  expect(text(h)).toBe('O baby blues/depressão pós-parto é autolimitado(a) e caracteriza-se por labilidade emocional.')
  expect(h.match(/class="fc-sub"/g)).toHaveLength(2)
})
test('verso substitui no lugar e realça a palavra inteira', () => {
  const h = renderSubstitution(FRONT_SRC, 'back')
  expect(text(h)).toBe('O baby blues é autolimitado e caracteriza-se por labilidade emocional.')
  expect(h).toContain('<span class="fc-resolved">baby blues</span>')
  expect(h).toContain('<span class="fc-resolved">autolimitado</span>')
  expect(h).not.toContain('fc-sub')
})
test('HTML dentro das opções e barra escapada', () => {
  expect(text(renderSubstitution('{{s::*<b>A\\/B</b>/C}}', 'back'))).toBe('A/B')
})
test('cloze c2 ativo com dica', ...)            // '{{c1::Pré-natal}} e {{c2::puerpério::fase}}', ord 1 → '…Pré-natal e [fase]'
test('oclusão oi=1: frente mostra todas as máscaras, ativa marcada', ...)
test('oclusão sem oi: frente só com as máscaras ativas', ...)
test('template IAMSPE com {{#Comentario}} vazio some', ...)
```
(`text()` = helper de teste que remove tags.)
- [ ] **Step 2:** FAIL. **Step 3:** Implementar (parser de substituição: varrer `{{s::…}}` respeitando `\/`; não usar regex gulosa através de `}}`). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: renderização de substituição, omissão, oclusão e templates`.

---

### Task 6: Importador do Anki (Python) e pacote de migração

**Files:**
- Create: `tools/import_anki/export_bundle.py`, `tools/import_anki/verify.py`, `tools/import_anki/requirements.txt` (`anki`, `pytest`), `tools/import_anki/tests/test_export.py`
- Formato produzido (contrato com a Task 7): `bundle.zip` com `collection.json` = `{ version: 1, exportedAt: number, rolloverHour: number, notetypes: Notetype[], notes: Note[], cards: Card[], decks: Deck[], deckConfigs: DeckConfig[], revlog: RevlogEntry[] }` (mesmos campos da Task 2) e `media/<nome original>`.

**Interfaces:**
- CLI: `python export_bundle.py <collection.anki2> <collection.media/> <saida.zip>`; `python verify.py <collection.anki2> <saida.zip>` imprime `OK` ou a lista de divergências e sai com código 1.
- Regras de conversão:
  - Abre a coleção com `anki.collection.Collection` (lê as opções de baralho pelo próprio Anki, sem decodificar protobuf à mão).
  - IDs viram strings; `ease` permil; `kind` do tipo: "Omissão de Palavras*" e "IAMSPE · Omissão (Cloze)" → `cloze`/`template`, "Oclusão de Imagem*" → `image-occlusion`, Básico* → `basic`, "IAMSPE · Pergunta e Resposta" → `template` (templates e CSS copiados).
  - Review: `dueDay = studyDay(crt) + due` convertido para o número de dias desde 1970 usado por `days.ts`; learning: `dueAt = due*1000`; novos: `newPosition = due`.
  - Card em baralho filtrado (`odid != 0`): `deckId = odid`, vencimento a partir de `odue`.
  - `queue = -1` → `suspended`; `-2/-3` → `buried`; `flags & 7` → `flag`.
  - Tag `Claude` → `claudeSeal: true` (a tag continua na lista).
  - Campo `Comentario`/`Comentário` → `comment` (o campo continua no template).
  - Ignora o baralho vazio "Padrão" e o próprio baralho filtrado.
- `verify.py`: compara, para os próximos 30 dias, a contagem de reviews vencidos por dia no Anki (`col.find_cards('prop:due=N')`) com a do pacote; compara número de cards, notas, revlog e imagens.

- [ ] **Step 1: Teste que falha** — `test_export.py` cria uma coleção temporária com `anki` (uma nota cloze com tag `Claude` e campo com `<img src="exame 1%.png">`, uma revisão, um card movido para baralho filtrado) e verifica: `claudeSeal` true; card do filtrado com `deckId` do baralho de origem e `dueDay` vindo de `odue`; `media/exame 1%.png` presente no zip; `verify.py` → código 0.
- [ ] **Step 2:** `pytest tools/import_anki -q` → FAIL.
- [ ] **Step 3:** Implementar `export_bundle.py` e `verify.py`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Rodar na cópia real (`~/anki-snap/collection.anki2` + mídia staged do perfil IAMSPE) → `verify.py` imprime `OK`; anotar contagens (esperado ≈ 2.352 cards, 1.919 notas, 11.993 revisões, 810 imagens).
- [ ] **Step 6:** Commit `feat: exportador do Anki com verificação de vencimentos`.

---

### Task 7: Importar o pacote no app

**Files:**
- Create: `src/data/importBundle.ts`, `src/data/media.ts`, `src/ui/ImportScreen.tsx`
- Test: `src/data/importBundle.test.ts`, `src/data/media.test.ts`

**Interfaces:**
- Consumes: formato da Task 6; `db` (Task 2).
- Produces: `importBundle(file: Blob, onProgress?: (p: number) => void): Promise<{ cards: number; notes: number; media: number }>` — substitui a coleção inteira numa transação (só depois de ler e validar o zip; se falhar, nada muda). `resolveMedia(html: string): Promise<string>` troca `src="nome"` por object URLs dos blobs (decodifica `%XX` e casa nomes com espaço/acento). `ImportScreen`: botão "Importar coleção do Anki" e, se já houver dados, confirmação em dois toques ("Substituir coleção" → "Confirmar substituição").
- Pede armazenamento persistente (`navigator.storage.persist()`) antes de importar.

- [ ] **Step 1: Testes que falham**: importa um zip mínimo feito no teste (1 nota, 1 card, 1 imagem `exame 1%.png`) e confere contagens; zip sem `collection.json` rejeita e mantém dados antigos; `resolveMedia('<img src="exame%201%25.png">')` devolve `src="blob:…"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar com JSZip. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: importação do pacote de migração`.

---

### Task 8: Tela de estudo "Clínico editorial"

**Files:**
- Create: `src/ui/StudyScreen.tsx`, `src/ui/study.css`, `src/ui/RobotSeal.tsx`
- Test: `src/ui/StudyScreen.test.tsx`

**Interfaces:**
- Consumes: `startSession`/`Session` (Task 4), `renderCard` (Task 5), `resolveMedia` (Task 7), `loadSettings` (Task 1).
- Produces: `<StudyScreen scope={Scope} onExit={() => void} />`.
- Layout (fiel ao mockup aprovado): pílula com o escopo (`GO · Puerpério`: último e penúltimo nível do baralho ou da tag, `::` → ` · `, `_` → espaço); contador à direita (modo `numbers`: novos em azul `#2F6FB5`, aprendendo em `--acc`, revisão em `#3E7A4A`; modo `remaining`: `faltam N`); barra de progresso de 3 px (`--acc` sobre trilho) = feitos na sessão / (feitos + restantes), oculta se `showProgressBar` false; cartão com o robô (`RobotSeal`, ícone de robô futurista em SVG próprio, cor `--acc`, `aria-label="Card criado pelo Claude"`) no canto superior direito quando `note.claudeSeal`; botão "Mostrar resposta"; depois, quatro botões "De novo / Difícil / Bom / Fácil". O verso **substitui** a frente no mesmo lugar (não aparece abaixo). Atalhos: espaço/Enter mostra a resposta; 1–4 respondem. Comentário (`note.comment`) aparece no verso recolhido: botão "Comentário" que abre/fecha. Tela de fim: "Tudo revisado por aqui" e botão "Voltar".
- Responsivo: cartão até 720 px de largura no computador/tablet; no celular ocupa a largura com botões ao alcance do polegar.

- [ ] **Step 1: Testes que falham**
```tsx
test('ao mostrar a resposta, a frase certa ocupa o lugar da errada', async () => { /* semente com nota de substituição */
  await user.click(screen.getByRole('button', { name: 'Mostrar resposta' }))
  expect(screen.queryByText(/depressão pós-parto/)).toBeNull()
  expect(screen.getByText('baby blues')).toHaveClass('fc-resolved')
})
test('modo "faltam" mostra o total restante', ...)          // 'faltam 3'
test('barra some quando desligada', ...)
test('robô aparece só em card do Claude', ...)
test('tecla 3 responde Bom e avança', ...)
```
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: tela de estudo clínico editorial`.

---

### Task 9: Início (baralhos e tags), ajustes e PWA offline

**Files:**
- Create: `src/ui/HomeScreen.tsx`, `src/ui/TreeList.tsx`, `src/ui/SettingsScreen.tsx`, `src/core/tree.ts`
- Modify: `src/App.tsx`, `vite.config.ts`
- Test: `src/core/tree.test.ts`, `src/ui/HomeScreen.test.tsx`

**Interfaces:**
- Consumes: `buildQueue` (contagens), `startSession` (Task 4), settings (Task 1), `ImportScreen` (Task 7).
- Produces: `buildTree(paths: string[]): TreeNode[]` com `interface TreeNode { name: string; path: string; children: TreeNode[] }` (separador `::`, `_` exibido como espaço, ordem natural que respeita os prefixos numéricos "1 🫀 …").
- Home com duas abas, "Baralhos" e "Tags": árvore recolhível com contagens (novos/aprendendo/revisão) por nó; tocar no nome estuda aquele escopo. Ajustes: modo de cor (Sistema/Claro/Escuro), contador (Números/Faltam), barra de progresso (Visível/Oculta), "Importar coleção do Anki".
- PWA: `vite-plugin-pwa` com `registerType: 'autoUpdate'`, precache de todo o build (inclui as fontes Fraunces), manifest `name: "Flashcards"` (nome provisório), `display: standalone`, `theme_color: #F6F1E7`, `background_color: #F6F1E7`, ícones 192/512.

- [ ] **Step 1: Testes que falham**: `buildTree(['GO::Obstetrícia::Pré-natal','GO::Obstetrícia::Puerpério','CM::Gastro'])` → 2 raízes, `GO` com filho `Obstetrícia` com 2 filhos; Home mostra as abas e tocar numa tag abre o estudo daquela tag.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** `npm run build && npx vite preview`; verificar no navegador com a rede desligada (DevTools → Offline) que o app recarrega e estuda; `npx tsc --noEmit` limpo.
- [ ] **Step 6:** Commit `feat: início com árvores de baralhos e tags, ajustes e PWA offline`.

---

### Task 10: Ensaio geral com a coleção real

**Files:**
- Create: `docs/superpowers/plans/ensaio-plano-1.md` (relatório)

- [ ] **Step 1:** Gerar `bundle.zip` da cópia real (Task 6), importar no app (preview local) e conferir: contagem de cards e notas igual ao `verify.py`; vencidos de hoje no app = vencidos de hoje no Anki (mesmo baralho e mesma tag `GO::Obstetrícia`); 3 cards de cada tipo (Básico+, Omissão+, Oclusão+, IAMSPE P&R) renderizam com imagens; um card com a tag `Claude` mostra o robô.
- [ ] **Step 2:** Registrar divergências no relatório; corrigir na task dona e repetir até zerar.
- [ ] **Step 3:** Commit `docs: ensaio do plano 1 com a coleção real`.
