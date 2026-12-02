export interface TreeNode { name: string; path: string; children: TreeNode[] }

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

export function buildTree(paths: string[]): TreeNode[] {
  const roots: TreeNode[] = []
  const index = new Map<string, TreeNode>()
  for (const full of paths) {
    const parts = full.split('::')
    let level = roots, path = ''
    for (const part of parts) {
      path = path ? `${path}::${part}` : part
      let node = index.get(path)
      if (!node) {
        node = { name: part.replace(/_/g, ' '), path, children: [] }
        index.set(path, node)
        level.push(node)
      }
      level = node.children
    }
  }
  const sort = (nodes: TreeNode[]) => { nodes.sort((a, b) => collator.compare(a.name, b.name)); nodes.forEach((n) => sort(n.children)) }
  sort(roots)
  return roots
}
