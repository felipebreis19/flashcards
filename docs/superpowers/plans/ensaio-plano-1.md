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
