# Ensaio do plano 1 com a coleção real (02/12/2026)

Fonte: cópia do perfil IAMSPE do Anki (`collection.anki2`), exportada com `tools/import_anki/export_bundle.py` e importada no app em ambiente de teste (`src/test/rehearsal.test.ts`).

| Verificação | App | Anki |
|---|---|---|
| Cards / notas importados | 2.352 / 1.919 | 2.352 / 1.919 |
| Revisões no histórico | 11.991 | 11.991 (+2 reagendamentos manuais, ignorados) |
| Reviews vencidos hoje, baralho 3 🤰 GO | 393 | 393 |
| Reviews vencidos hoje, tag GO::Obstetrícia | 215 | 215 |
| Reviews vencidos hoje, 🏆 Cards do Sucesso | 1.686 | 1.686 |
| Vencimentos por dia, próximos 30 dias (`verify.py`) | OK | — |
| Cards com selo do Claude | 138 | 138 (tag `Claude`) |
| Erros de renderização (frente e verso de todos os cards) | 0 | — |

Amostras renderizadas de cada tipo usado (Básico+, Omissão+, Básico digite+, Oclusão+, IAMSPE P&R, IAMSPE Omissão): conteúdo correto, lacuna `[…]` na frente e resposta em `fc-resolved` no verso.

Divergências: nenhuma.

Pendente para o dia da troca: pacote com as 810 imagens (109 MB), gerado a partir de um backup `.colpkg` exportado pelo Anki; teste offline e visual no celular, no tablet e no computador.

## Plano 1b — FSRS (02/12/2026)

- Parâmetros FSRS-6 pessoais calculados pelo Anki a partir de 5.488 itens do histórico dele (21 valores, gravados no pacote).
- Estado de memória (estabilidade e dificuldade) calculado para 1.782 de 1.782 cards já estudados.
- Vencimentos preservados: `verify.py` OK; ensaio igual ao Anki (393 / 215 / 1.686 reviews vencidos).
- Retenção desejada inicial: 90%. Botões: 2 (Errei / Acertei) por padrão.

## Migração final (02/12/2026, 19h)

- Fonte: `anki-iamspe-2026-12-02.colpkg` exportado pelo Anki do Felipe (perfil IAMSPE, com mídia), desempacotado com o backend do Anki.
- `export_bundle.py` → 2.352 cards, 1.919 notas, 11.991 revisões, 810 imagens; `verify.py` OK.
- Ensaio no app (`rehearsal.test.ts`): vencidos 393 (GO) / 215 (tag GO::Obstetrícia) / 1.686 (Cards do Sucesso), iguais ao Anki; 0 erros de renderização; 138 com selo; 193 notas com link da Medway; 113 com comentário.
- Atrasados: 1.686 reviews espalhados em 10 dias (03/12 a 12/12, 168–170 por dia), importantes (★) primeiro, depois os mais atrasados, áreas intercaladas. Pacote entregue: `flashcards-iamspe-2026-12-02.zip`.
