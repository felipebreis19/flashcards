import type { Note, Notetype } from '../model'
import { renderCloze } from './cloze'
import { renderOcclusion } from './occlusion'
import { renderSubstitution } from './substitution'

const extra = (note: Note, nt: Notetype) => {
  const i = nt.extraFieldIndex
  const v = i === undefined ? '' : note.fields[i] ?? ''
  return v.trim() ? `<div class="fc-extra">${v}</div>` : ''
}

/** HTML do card. No verso, o conteúdo da frente é substituído no mesmo lugar (não repetido acima). */
export function renderCard(note: Note, notetype: Notetype, ord: number, side: 'front' | 'back'): string {
  const f = note.fields
  switch (notetype.kind) {
    case 'cloze':
      return renderCloze(f[0] ?? '', ord, side) + (side === 'back' ? extra(note, notetype) : '')
    case 'substitution':
      return renderSubstitution(f[0] ?? '', side) + (side === 'back' ? extra(note, notetype) : '')
    case 'image-occlusion': {
      const header = f[2]?.trim() ? `<div class="fc-io-header">${f[2]}</div>` : ''
      return header + renderOcclusion(f[0] ?? '', f[1] ?? '', ord, side) + (side === 'back' ? extra(note, notetype) : '')
    }
    default: {
      const front = `<div class="fc-q">${f[0] ?? ''}</div>`
      return side === 'front' ? front : `${front}<hr class="fc-divider"><div class="fc-a">${f[1] ?? ''}</div>`
    }
  }
}
