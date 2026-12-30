# Flashcards

App de flashcards em português que funciona offline e substitui o Anki. É um PWA: abre no navegador e pode ser instalado como aplicativo no celular, no tablet e no computador.

**Abrir o app:** https://felipebreis19.github.io/flashcards/

Projeto pessoal, feito para um único usuário. A interface e a documentação estão em português.

## O que ele faz

- **Tipos de card:** básico, omissão de palavras (cloze), oclusão de imagem e substituição.
- **Agendamento:** FSRS-6, com retenção desejada de 85%, 90% ou 95%.
- **Estudo:** por baralho, por tag ou por baralho filtrado, com dois botões (Errei / Acertei) ou quatro. Dá para desfazer a última resposta, editar, suspender e marcar com bandeira sem sair do estudo.
- **Procurar:** busca por texto (sem diferenciar acentos), baralho, tag, bandeira e estado do card.
- **Prova de origem:** a tag `Prova::NOME::ANO` aparece no topo do card.
- **Estatísticas:** situação dos cards, revisões por dia, previsão de 30 dias, quadro por área e cards mais esquecidos.
- **Sincronização:** automática entre aparelhos, com uma cópia completa da coleção em cada um.
- **Aparência:** modo claro, escuro ou igual ao do sistema.

### Sintaxe dos cards

| Tipo | Exemplo |
|---|---|
| Omissão | `A capital do Ceará é {{c1::Fortaleza}}.` |
| Substituição | `A água ferve a {{s::90/*100}} °C ao nível do mar.` |

Na substituição, as opções são separadas por `/` e o `*` marca a correta. Sem `*`, vale a primeira.

## Rodar no computador

É preciso ter o Node.js 22.12 ou mais novo.

```bash
npm ci
```

```bash
npm run dev
```

O app abre em `http://localhost:5173/flashcards/`. Sem configuração, ele guarda tudo só no aparelho. Para testar a sincronização, copie `.env.example` para `.env.local`. Atenção: esses valores apontam para o banco real, então o que você mudar vai para a sua coleção.

| Comando | O que faz |
|---|---|
| `npm test` | Roda os testes (Vitest, no fuso de Fortaleza) |
| `npm run lint` | Verifica o código com o Oxlint |
| `npm run build` | Confere os tipos e gera a versão final em `dist/` |
| `npm run preview` | Abre a versão gerada em `dist/` |

## Como o código está organizado

| Pasta | Conteúdo |
|---|---|
| `src/core/` | Regras puras, sem tela nem banco: FSRS, fila de estudo, busca, estatísticas e montagem dos cards |
| `src/data/` | Banco local (IndexedDB, com Dexie), importação e imagens |
| `src/data/sync/` | Sincronização com o Supabase |
| `src/ui/` | Telas em React |
| `supabase/migrations/` | Tabelas, regras de acesso e armazenamento de imagens |
| `tools/import_anki/` | Migração a partir do Anki, em Python |
| `docs/superpowers/` | Documento de design e planos de construção |

O documento de design descreve também ideias que ainda não foram construídas. Para saber o que existe hoje, vale o código.

## Sincronização

Cada aparelho grava primeiro no banco local e envia as mudanças ao Supabase quando há internet. O acesso é por um link enviado ao e-mail, em **Ajustes → Sincronização**.

O endereço e a chave do Supabase que aparecem no repositório são públicos por natureza. A proteção dos dados vem das regras de acesso por linha (RLS) em `supabase/migrations/`: cada usuário só acessa os próprios registros e imagens. Nunca coloque aqui a chave secreta (`service_role`).

Para usar outro projeto do Supabase, aplique os arquivos de `supabase/migrations/` em ordem e troque o endereço e a chave em `.env.local` e nos dois arquivos de `.github/workflows/`.

## Migrar do Anki

Com o Anki fechado, a partir de uma cópia da coleção:

```bash
pip install -r tools/import_anki/requirements.txt
```

```bash
python tools/import_anki/export_bundle.py collection.anki2 collection.media bundle.zip
```

```bash
python tools/import_anki/verify.py collection.anki2 bundle.zip
```

O segundo comando gera o pacote e o terceiro o compara com a coleção original. Depois, importe o `bundle.zip` em **Ajustes → Importar coleção do Anki**. A importação **substitui** a coleção que estiver no aparelho.

O `bundle.zip` contém a coleção inteira. Não o envie para o repositório.

## Publicação

Cada push na `main` roda os testes, gera o app e publica no GitHub Pages (`deploy.yml`). Se um teste falhar, nada é publicado. Outra rotina (`keepalive.yml`) consulta o banco a cada 3 dias, para o plano gratuito do Supabase não pausar o projeto.
