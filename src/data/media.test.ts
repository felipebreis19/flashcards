import { db, resetDb } from './db'
import { resolveMedia } from './media'

beforeEach(async () => {
  await resetDb()
  let n = 0
  URL.createObjectURL = () => `blob:fake/${++n}`
  await db.media.put({ name: 'exame 1%.png', data: new Uint8Array([1]).buffer, type: 'image/png' })
})

test('casa nome codificado com %20 e %25', async () => {
  expect(await resolveMedia('<img src="exame%201%25.png">')).toMatch(/src="blob:fake\/\d+"/)
})
test('casa nome cru com espaço', async () => {
  expect(await resolveMedia('<img src="exame 1%.png">')).toMatch(/src="blob:/)
})
test('imagem inexistente fica como está', async () => {
  expect(await resolveMedia('<img src="nada.png">')).toBe('<img src="nada.png">')
})
