import { buildTree } from './tree'

test('monta a árvore pelos "::"', () => {
  const t = buildTree(['GO::Obstetrícia::Pré-natal', 'GO::Obstetrícia::Puerpério', 'CM::Gastro'])
  expect(t.map((n) => n.name)).toEqual(['CM', 'GO'])
  const go = t[1]
  expect(go.children[0].name).toBe('Obstetrícia')
  expect(go.children[0].children.map((c) => c.path)).toEqual(['GO::Obstetrícia::Pré-natal', 'GO::Obstetrícia::Puerpério'])
})
test('ordem natural com prefixo numérico e "_" exibido como espaço', () => {
  const t = buildTree(['R::10 Z', 'R::2 Y', 'R::1 X', 'Fonte::Erros_provas'])
  expect(t[1].children.map((c) => c.name)).toEqual(['1 X', '2 Y', '10 Z'])
  expect(t[0].children[0].name).toBe('Erros provas')
})
test('pai declarado e filhos não duplicam', () => {
  const t = buildTree(['A', 'A::B', 'A::B'])
  expect(t).toHaveLength(1)
  expect(t[0].children).toHaveLength(1)
})
