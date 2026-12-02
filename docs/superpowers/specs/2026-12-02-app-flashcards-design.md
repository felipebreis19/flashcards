# App de flashcards do Felipe: design

Data: 02/12/2026 · Status: aprovado pelo Felipe em 02/12/2026

Neste documento, "(Felipe)" marca o que ele decidiu e "(Claude)" marca uma decisão minha, que ele pode corrigir.

## 1. Intenção e o porquê

O Felipe estuda para provas de residência (IAMSPE, SUS-SP, Leiria) com flashcards próprios no Anki. Ele quer trocar o Anki por um app próprio que:

- seja bonito, com cara de produto e não de "app feito pelo Claude";
- faça tudo o que ele usa no Anki, sem as dores que tem hoje: o editor de cores no celular só aceita código, a sincronização é manual e o app é feio;
- tenha um tipo de card novo, o de **substituição**;
- funcione offline em todos os aparelhos e sincronize sozinho;
- me deixe (Claude) criar cards e baralhos filtrados direto no app, de um jeito mais barato que operar a tela do computador.

**Sucesso:** ele larga o Anki depois da prova do SUS-SP (13/12/2026), com toda a coleção e o histórico migrados, e estuda no celular, no tablet e no computador sem pensar em sincronizar.

## 2. Objetivos, não-objetivos e antiobjetivos

**Objetivos**
- Funcionar 100% offline no celular (Samsung com S Pen), no tablet (Galaxy Tab S10 FE+ com S Pen) e no computador Windows, com sincronização automática quando a internet voltar (Felipe).
- Migrar a coleção do Anki com agendamento e histórico intactos (Felipe).
- Custo zero, além da assinatura do Claude que ele já paga (Felipe).

**Não-objetivos**
- iPhone/iPad, loja de apps e uso por outras pessoas (é só para ele).
- Add-ons, tipos de nota arbitrários e o ecossistema de baralhos compartilhados do Anki.
- Aba de IA embutida com API paga (trocada pelo chat do Claude, ver §6.8) (Felipe).

**Antiobjetivos (o app falha mesmo "funcionando" se...)**
- perder qualquer revisão ou edição, por exemplo numa edição offline em dois aparelhos;
- vencer cards em datas diferentes das que venceriam no Anki logo depois da migração (os próximos intervalos, sim, passam a vir do FSRS);
- apagar algo com um toque só (todo botão de apagar pede um segundo toque de confirmação, regra geral dele);
- ter visual genérico de template.

## 3. Restrições

- **Gratuito:** Supabase Free (banco de 500 MB, 1 GB de arquivos, pausa após 7 dias sem uso) e hospedagem estática grátis.
- **Coleção atual medida em 02/12/2026** (perfil "IAMSPE"): 1.919 notas, 2.352 cards, 11.993 revisões (de jun/2024 a nov/2026), 810 imagens com 109 MB no total. Cabe com folga no plano gratuito.
- **Agendamento no Anki dele:** SM-2 clássico, sem FSRS, com o intervalo depois de um erro em 0% (todo card errado volta a 1 dia).
- **Tipos de nota em uso:** Básico, Básico (digite a resposta), Básico invertido, Omissão de Palavras, Oclusão de Imagem, as variantes "+" e dois tipos próprios ("IAMSPE · Pergunta e Resposta" e "IAMSPE · Omissão (Cloze)", com HTML estilizado).
- **Organização atual:** baralhos por área dentro de "🏆 Cards do Sucesso" (1 Clínica Médica, 2 Cirurgia, 3 GO, 4 Pediatria, 5 Preventiva, 8 Arquivo, 9 Revisar) e "🎯 Sprint IAMSPE + SUS-SP". Tags hierárquicas com a árvore da Medway (`GO::Obstetrícia::Pré-natal`), mais `IAMSPE::alta|media`, `SUSSP::alta`, `Fonte::…`, `Tipo::…`, `Status::revisar` e `Claude`. Usa as bandeiras 1 a 7.
- **Add-on próprio "Painel IAMSPE":** contagem regressiva para a prova, meta diária, sequência de dias e frase motivacional na tela inicial. Ele usa isso.
- **Calendário:** a prova é dia 13/12. O app é construído em paralelo, e a troca só acontece depois da prova (Claude).

## 4. Abordagens consideradas

1. **App web instalável (PWA) com banco local e sincronização com Supabase.** Escolhida (Felipe). Um código só para os três aparelhos, que se instala como app no Android e no Windows. As melhorias chegam sem reinstalar. A S Pen funciona com pressão (Pointer Events). O ponto fraco é o armazenamento local, que depende do navegador. Fica mitigado com armazenamento persistente e com a cópia completa na nuvem.
2. **O mesmo app empacotado como nativo (Capacitor/Tauri).** Armazenamento mais robusto, mas cada atualização exige reinstalar, e a manutenção é maior. Fica como saída futura, reaproveitando o mesmo código.
3. **Adaptar o próprio Anki** (tipo de nota de substituição e CSS). Descartada: não resolve o editor no celular, o editor de imagem, o rascunho com a caneta nem a integração com o Claude.

## 5. Visual (decidido com mockups)

- **Tema "Clínico editorial" (Felipe):** fundo cor de papel (#F6F1E7), cartão creme, tinta quase preta, acento terracota (#C2502A), tipografia serifada (Fraunces). Tem modo escuro próprio, com fundo #17140F e acento #E07A52. Por padrão segue o modo do aparelho, e pode ser fixado.
- **Topo da tela de estudo:** etiqueta em pílula com o baralho ou assunto ("GO · Puerpério"), nas cores do tema (Felipe).
- **Contador configurável (Felipe):** três números (novos / aprendendo / revisão) ou só "faltam N".
- **Barra de progresso fina da sessão, que pode ser ligada ou desligada (Felipe).**
- **Selo do Claude:** só um robô futurista no canto, sem texto (Felipe).
- **Botões de resposta:** De novo / Difícil / Bom / Fácil em tons suaves do tema. O layout se adapta ao celular, ao tablet e ao computador (Claude).

## 6. Funcionalidades

### 6.1 Tipos de card
- **Substituição (novo, Felipe):** na frente, as opções aparecem numa etiqueta com borda terracota e texto em itálico, separadas por "/". Ao mostrar a resposta, a frase inteira é trocada no mesmo lugar pela versão correta, e as partes que foram resolvidas ficam em terracota itálico, sem fundo e sem sublinhado. Pode haver vários campos numa frase, inclusive de concordância como "(a)". Na resposta, a palavra resultante inteira fica destacada (por exemplo, "autolimitado") (Claude). A sintaxe interna fica a critério do construtor, mas o editor marca qual opção é a correta sem precisar de código.
- **Omissão de palavras (cloze),** que é o tipo preferido dele.
- **Oclusão de imagem:** pode ser criada em qualquer aparelho, desenhando as áreas com o dedo ou a S Pen.
- **Básico** (frente e verso, invertido e "digite a resposta").
- Os tipos próprios do IAMSPE migram com o HTML e o estilo preservados.

### 6.2 Organização
- **Padrão de organização (Felipe):** baralhos por área, como hoje, e **tags no padrão da Medway**: `ÁREA::Tema::Subtema`, com as siglas que ele já usa (GO, CIR, CM, PED, PREV) e os nomes exatamente como a Medway classifica. Cards novos, inclusive os criados pelo Claude, seguem esse padrão.
- Baralhos com sub-baralhos, tags hierárquicas e bandeiras 1 a 7. A bandeira laranja significa "Claude reescrever mais didático", regra dele.
- A árvore de tags precisa ser tão fácil de navegar e estudar quanto a de baralhos: tocar numa tag e estudar.
- **Estudar por tag ou por baralho mexe no mesmo card (Felipe):** não existe cópia. Uma revisão feita pela tag atualiza o agendamento do card, conta como estudada no baralho dele e sai das pendências de lá.
- **Comentário:** campo por card que aparece recolhido no verso e abre com um toque (Claude).

### 6.3 Selo do Claude
- Card criado pelo Claude mostra o robô. Se o Felipe editar o card, o robô continua e aparece um símbolo minimalista de "editado por você".
- O Felipe pode ligar ou desligar o robô card a card (Felipe).

### 6.4 Editor
- Formatação visual igual no celular e no computador: barra acima do teclado com negrito, itálico, listas, tabela e uma paleta de cores salvas com um toque, sem nunca mostrar código (Felipe).
- Colar imagens; editor de imagem com marca-texto, texto e desenho à mão livre com a S Pen (Felipe).
- O editor abre durante o estudo e, ao salvar, volta para o mesmo card (Felipe).
- Apagar pede confirmação.

### 6.5 Estudo
- **Agendamento FSRS (Felipe, 02/12, após pesquisa):** FSRS-6, com parâmetros ajustados ao histórico de revisões dele (calculados pelo próprio Anki na migração) e estado de memória de cada card (estabilidade e dificuldade). A retenção desejada padrão é 90%, ajustável. Os erros são tratados pelo modelo: a nova estabilidade depende da dificuldade, da estabilidade anterior e do tempo decorrido, em vez de voltar sempre a 1 dia. Passos de aprendizado de 1 e 10 min; reaprendizado de 10 min.
- **Botões (Felipe):** padrão de 2 botões ("Errei" / "Acertei"), com opção nos ajustes para 4 (De novo / Difícil / Bom / Fácil). Errou é sempre "Errei"/"De novo"; "Difícil" é acerto com esforço.
- **Datas na migração (Claude):** os vencimentos atuais são mantidos. O FSRS assume cada card a partir da próxima revisão dele, como o Anki faz ao ligar o FSRS sem reagendar. Isso evita uma avalanche ou um esvaziamento de cards num único dia.
- **Rascunho com a caneta (Felipe):** escreve-se por cima do card antes de ver a resposta. O rascunho continua visível depois de mostrar a resposta e se apaga ao passar de card. Nada é salvo (Claude). Ativa sozinho quando a ponta da caneta toca na tela, e o dedo continua rolando a tela (Claude).
- Baralhos filtrados.

### 6.6 Busca e navegador de cards
- Busca por baralho, tag, bandeira, estado e texto. Os resultados podem ser editados ali mesmo, e tocar num card mostra a prévia exata de como ele aparece no estudo (Felipe).
- **Busca aproximada offline:** modelo pequeno de busca por significado rodando no aparelho, grátis. Buscas muito vagas ficam com o Claude no chat (Felipe).
- **Referência (Felipe, 02/12):** a tela "Navegar" do Anki, print em `docs/referencias/anki-navegar.png`. O que ela tem e o app deve cobrir:
  - barra lateral com filtros de um toque: bandeiras, estado do card (novo, aprendendo, revisão, suspenso, oculto), baralhos, tipos de nota e a árvore de tags `ÁREA::Tema::Subtema`;
  - campo de busca no topo (ex.: "hartm" acha os cards de Hartmann);
  - lista de resultados com colunas ordenáveis: campo de ordenação (início do texto), tipo de card, vencimento ("A revisar": data, ou "Novo #posição") e baralho;
  - editor do card selecionado ao lado, com a barra de formatação (negrito, itálico, sublinhado, sobrescrito/subscrito, cor do texto, marca-texto, listas, alinhamento, imagem) e as tags embaixo, editáveis;
  - botão de pré-visualização do card como aparece no estudo.
- **Layout (Claude):** no computador e no tablet deitado, três colunas como no Anki; no celular, uma coluna por vez (filtros → lista → card), com voltar.

### 6.7 Estatísticas
- **Situação dos cards (Felipe):** dominados, aprendendo, esquecidos e novos. Definições (Claude):
  - novo: nunca estudado;
  - esquecido: já tinha sido aprendido e foi esquecido (em reaprendizado, ou em revisão com a última resposta "Errei"); card novo errado na primeira vez conta como aprendendo;
  - aprendendo: em aprendizado, ou em revisão ainda sem memória de 21 dias;
  - dominado: em revisão, acertado na última vez, com estabilidade do FSRS de 21 dias ou mais. Ou seja, o modelo estima que ele ainda lembra com 90% de chance depois de 3 semanas sem revisar. Não depende da retenção escolhida. Card sem estabilidade calculada usa o intervalo.
- **Layout (Felipe, versão D):** filtro de áreas; destaque com os dominados sobre o total e a barra da coleção; quatro quadrados que servem de legenda (dominados, aprendendo, esquecidos, novos); anel de acerto com a meta e sequência; dias estudados; revisões por dia; tabela por área; depois, previsão e mais esquecidos.
- **Outras (Claude):** revisões e minutos de hoje; taxa real de acerto nas revisões dos últimos 30 dias, comparada com a retenção desejada; sequência de dias; revisões por dia (30 dias); previsão de vencimentos (30 dias); mapa de dias estudados (12 semanas); quadro por área (GO, CIR, CM, PED, PREV); os 10 cards mais esquecidos.
- **Filtro (Claude):** todas as áreas ou uma área só.
- **Tempo por card (Claude):** o app passa a medir o tempo de cada resposta, com limite de 60 s, como o Anki.
- **Painel inicial (Claude):** contagem regressiva, meta diária e frase do dia continuam no plano 4.

### 6.8 Integração com o Claude (Felipe)
- Sem API paga. O Claude acessa o banco do app pelo conector do Supabase no chat e consegue:
  - criar cards (por exemplo, pela rotina de flashcards do /checkin), no padrão de organização decidido, com o selo;
  - criar baralhos filtrados a partir de um planejamento de revisão;
  - buscar cards e reescrever os de bandeira laranja.
- As mudanças feitas pelo Claude chegam aos aparelhos na sincronização seguinte.
- No app, a aba "Claude" é um atalho que abre o chat.

### 6.9 Sincronização e offline
- Cada aparelho guarda a coleção completa, imagens incluídas, e funciona 100% offline (Felipe). O app pede armazenamento persistente ao navegador.
- A sincronização é automática: ao abrir o app, quando a conexão volta e logo depois de cada revisão ou edição, sem botão (Felipe).
- **Conflitos (Claude):** revisões nunca conflitam, porque são registros que só se acumulam. Em edições do mesmo card, vence a mais recente, e a outra fica guardada no histórico do card. Nada se perde.
- Um "despertador" grátis acessa o banco a cada poucos dias para o Supabase não pausar (Claude).

### 6.10 Migração (Felipe)
- Migra só o perfil "IAMSPE". O perfil "Usuário 1" é uma cópia antiga, sem uso desde out/2026 (Claude, autorizado pelo Felipe).
- O Claude lê o arquivo do Anki no próprio ambiente dele e sobe tudo pronto para o banco: notas, cards, estado de agendamento, histórico completo de revisões, baralhos, tags, bandeiras, imagens e o selo do Claude (a tag `Claude` vira o selo).
- A importação pode ser repetida. A versão final é feita no dia da troca, para pegar as revisões feitas até lá.
- **Conferência obrigatória:** depois da migração, cada card vence no mesmo dia que venceria no Anki, conferido por amostragem e pela contagem de vencimentos por dia.

## 7. O que fica para o construtor (Claude)

- Stack sugerida: React + TypeScript + Vite como PWA; IndexedDB (Dexie) no aparelho; Supabase (Postgres, Auth com um único usuário, Storage) na nuvem.
- Editor de texto rico (por exemplo, TipTap) e editor de imagem/oclusão em canvas com Pointer Events.
- Busca de texto local e modelo de embeddings multilíngue pequeno no aparelho.
- Hospedagem estática grátis.
- Esquema do banco, protocolo de sincronização, sintaxe interna do card de substituição, layout das telas além da de estudo (seguindo o tema decidido) e o nome do app.
