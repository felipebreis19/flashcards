// O Anki salva muitos espaços como &nbsp;, que colam palavras e criam trechos
// longos que não quebram no celular (ex.: "comorbidade → betalactâmico").
// Só para exibição: um &nbsp; isolado vira espaço comum; sequências (&nbsp;&nbsp;),
// usadas de propósito para recuo, ficam como estão.
const NBSP = '(?:&nbsp;|&#160;|&#xa0;| )'
const LONE = new RegExp(`(?<!${NBSP})${NBSP}(?!${NBSP})`, 'gi')

export function softWrap(html: string): string {
  // não mexe dentro das tags (atributos)
  return html.split(/(<[^>]*>)/).map((part) => (part.startsWith('<') ? part : part.replace(LONE, ' '))).join('')
}
