import { provaLabels } from '../core/prova'

/**
 * Canto superior esquerdo do card: a primeira prova é a de ORIGEM (o card
 * nasceu dela) e aparece em destaque; as demais são provas em que o mesmo
 * conceito também cai, mais discretas. Sem prova, mostra "cai no IAMSPE"
 * quando o card tem a tag IAMSPE::alta.
 */
export function ProvaMeta({ tags }: { tags: string[] }) {
  const [origem, ...outras] = provaLabels(tags)
  if (!origem) {
    const hot = tags.some((t) => t.toLowerCase() === 'iamspe::alta')
    return hot ? <span className="hot">cai no IAMSPE</span> : null
  }
  return (
    <span className="prova-meta">
      <span className="hot prova-origem" title="Prova de origem">{origem}</span>
      {outras.length > 0 && (
        <span className="prova-outras" title="Também cai em">também {outras.join(' · ')}</span>
      )}
    </span>
  )
}
