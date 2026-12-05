# Semente Universal

A Palavra de Deus num telefone de teclas, sem internet: registo na evangelização, Bíblia, versículo do dia, desafio bíblico e mensagens em voz, por USSD, SMS e chamadas. Em português, inglês, sena e ndau.

JavaScript puro com Node.js, Express e MySQL. Africa's Talking para a rede móvel, Claude para os textos e ElevenLabs para a voz.

> **Estado actual:** o que está feito, o que só funciona em demonstração e o que falta está em [docs/ESTADO-DO-PROJECTO.md](docs/ESTADO-DO-PROJECTO.md). Painel da igreja em `/admin/`.

**Regra do desenho:** o USSD serve para *encontrar*, o SMS e a chamada servem para *ler e ouvir*, e o sistema lembra sempre onde a pessoa ficou.

## Começar em 5 minutos (sem contas em lado nenhum)

```bash
npm install
cp .env.example .env                 # preencher BD_*, CHAVE_EQUIPA e SEGREDO_CALLBACK; deixar MODO_VOZ=simulado
mysql -u root -p < database/esquema.sql
mysql -u root -p < database/dados-teste.sql
mysql -u root -p < database/dados-demo.sql
npm run importar-biblia -- pt        # e também: en, sena
npm run dev
```

Abrir **http://localhost:3000/simulador/**: é um telefone de teclas no navegador. Marca o código, recebe os SMS e atende as chamadas, usando as mesmas rotas que a Africa's Talking chama. Funciona também no telemóvel, na mesma rede (`http://<ip-do-pc>:3000/simulador/`).

Quem já tinha a base de dados da v0.1 corre primeiro `database/migracao-002-audio.sql`.

## O que a pessoa vê

O servidor escolhe o menu pelo número de quem marca.

```
Membro da igreja             Qualquer outro número
Semente Universal            Semente Universal
1. Registar pessoa           1. Biblia
2. Meus registos             2. Versiculo do dia
0. Menu do utilizador        3. Ouvir a Palavra
                             4. Desafio biblico
                             5. Idioma
                             6. Minha conta
                             9. Sair do servico
```

- **Idioma:** pede-se na primeira vez (no USSD ou na primeira chamada) e fica guardado.
- **Bíblia:** `Procurar passagem` aceita `Joao 3 16`, `jo 3:16`, `1 cor 13`, `sl 23`. Também se chega por Testamento → livro → capítulo. No ecrã de leitura: `1.Seguinte 2.SMS 3.Ouvir 0.Voltar`. A posição é guardada em cada ecrã; se a sessão cair, `Continuar leitura` retoma no mesmo sítio.
- **Ouvir:** o USSD fecha e o servidor liga de volta. A pessoa não gasta saldo.
- **Chamada:** `1` mensagem da semana, `2` versículo de hoje, `3` Bíblia, `4` desafio bíblico, `9` deixar de receber chamadas. Na Bíblia: continuar onde parou, passagens conhecidas, ou marcar o número do livro (1 a 66) e o capítulo.
- **Desafio bíblico:** pergunta com três opções, no USSD ou por chamada. Conta uma resposta por pergunta.

## Idiomas

| | Menus (USSD, SMS, voz) | Bíblia |
| --- | --- | --- |
| Português | Completo | Completa |
| Inglês | Completo | Completa |
| Sena | Rascunho, por rever | Marcos, Lucas e 1, 2 e 3 João |
| Ndau | Rascunho, por rever | Ainda sem texto (precisa de autorização) |

Onde falta texto num idioma, sai em português.

- Os textos estão todos em `src/textos.js`. Os de **sena e ndau são rascunhos** e ficam escondidos até um falante nativo os rever e mudar `REVISTO` para `true` (para os ver a testar: `MOSTRAR_RASCUNHOS=true`).
- Para a voz em sena e ndau, o caminho recomendado é um falante nativo gravar a frase e o ElevenLabs trocar a voz: `npm run gerar-audio -- gravacao fixo-menu sena menu-sena.m4a`. Uma gravação carregada com a chave `fixo-...` ganha sempre ao texto.

### Bíblia: fontes e licenças

Os textos vêm do [eBible.org](https://ebible.org) e é obrigatório manter estes créditos:

- **Português:** Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição 3.0 Brasil.
- **Inglês:** King James Version, domínio público.
- **Sena:** *Sena do Novo Testamento*, © 1983 Wycliffe Bible Translators, Inc. Licença Creative Commons Attribution-No Derivatives 4.0: pode distribuir-se, sem alterar as palavras. O eBible só tem 5 livros.
- **Ndau:** a *Bhaibheri Rakachena muChindau* (2015) existe, mas não tem licença aberta. É preciso pedir autorização à Sociedade Bíblica; depois carrega-se com `npm run importar-biblia -- ndau ficheiro.txt`.

## Textos e vozes

| Conteúdo | Texto | Voz |
| --- | --- | --- |
| Bíblia | Base de dados | Gerada no primeiro pedido e guardada |
| Versículo do dia | Lista interna, ou o escolhido pela equipa | Gerada no dia |
| Resumo do culto | Claude, a partir das notas do pastor | Gerada depois de aprovado |
| Perguntas do desafio | Claude, com referência bíblica | Gerada no primeiro pedido |
| Menus falados | `src/textos.js` | `npm run gerar-audio -- fixos` |

- Tudo o que o Claude escreve nasce como **rascunho** e só chega às pessoas depois de alguém aprovar.
- Sem `ELEVENLABS_CHAVE`, as chamadas leem o texto em vez de tocar um MP3; nada deixa de funcionar.
- O áudio da Bíblia inteira não se gera de uma vez (são cerca de 4 milhões de caracteres): gera-se cada bloco quando alguém o pede e reutiliza-se.

```bash
npm run gerar-audio -- vozes                    # escolher a voz (ELEVENLABS_VOZ_ID)
npm run gerar-audio -- fixos                    # menus falados em português
npm run gerar-audio -- fixos en
npm run gerar-audio -- biblia "Salmos 23"       # deixar passagens da demo já prontas
npm run gerar-quiz -- 10 "Vida de Jesus"        # perguntas novas, em rascunho
```

## Ficheiros

```
src/
  servidor.js        cria o Express, liga as rotas e arranca
  config.js          le o .env
  bd.js              ligacao ao MySQL + funcao consultar()
  textos.js          todos os textos, por idioma
  telefone.js        normaliza numeros para +258...
  contactos.js       membros e contactos
  sessoes.js         estado de cada sessao USSD
  ussd-base.js       pecas comuns dos ecras USSD
  ussd.js            entrada, registo, menu, idioma, conta
  ussd-biblia.js     ecras da Biblia e do versiculo do dia
  ussd-quiz.js       ecras do desafio biblico
  biblia-livros.js   os 66 livros, leitura de referencias, paginacao (sem base de dados)
  biblia.js          versiculos, blocos, posicao de leitura, versiculo do dia
  quiz.js            perguntas, respostas, pontuacao
  voz.js             chamadas e menu falado (IVR)
  audios.js          escolhe ou gera o MP3 de cada conteudo
  elevenlabs.js      texto -> voz e Voice Changer
  claude.js          gera resumos, reflexoes e perguntas
  sms.js             boas-vindas, textos e broadcast
  africastalking.js  liga a Africa's Talking
  equipa.js          rotas /api da equipa
  simulador.js       rotas do telefone simulado
scripts/             importar-biblia, gerar-audio, gerar-quiz
public/simulador/    o telefone simulado
public/audios/       MP3 carregados ou gerados
database/            esquema, migracao, dados de teste e de demo
test/                npm test
```

## Ligar à Africa's Talking

1. Criar conta em africastalking.com, abrir a app **sandbox** e gerar a chave (vai para `AT_CHAVE`).
2. Correr `ngrok http 3000` e pôr o link em `URL_PUBLICA`.
3. **USSD → Create Channel**, callback: `https://<ngrok>/callbacks/<SEGREDO_CALLBACK>/ussd`
4. **Voice**: pedir o número virtual (vai para `AT_NUMERO_VOZ`), callback: `https://<ngrok>/callbacks/<SEGREDO_CALLBACK>/voz`
5. Pôr `MODO_VOZ=real` e reiniciar.

Com `AT_CHAVE` preenchida e `MODO_VOZ=simulado`, o USSD e os SMS já passam pela Africa's Talking e só as chamadas ficam no simulador.

## Rotas

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | /saude | API viva? |
| POST | /callbacks/:segredo/ussd | Menu USSD (Africa's Talking) |
| POST | /callbacks/:segredo/voz | Chamada atendida ou terminada (Africa's Talking) |
| POST | /callbacks/:segredo/voz/tecla | Tecla marcada durante a chamada (Africa's Talking) |
| POST | /api/membros | Cria membro `{ "nome", "telefone" }` |
| GET | /api/membros | Lista membros |
| PATCH | /api/membros/:id | `{ "activo": false }` tira o acesso |
| GET | /api/contactos | Lista contactos e quem os registou |
| POST | /api/entrar | Entrada do painel `{ "telefone", "senha" }` → passe para o cabeçalho `x-passe` |
| POST | /api/broadcast | SMS aos activos `{ "mensagem", "contacto_ids"?, "tipo"? }`. Até 600 caracteres; acima de 160 sai em partes numeradas. `tipo`: `broadcast` (aviso), `resumo` ou `palavra` |
| POST | /api/audios | Carrega uma gravação (form-data: `ficheiro`, `titulo`; opcionais `tipo`, `idioma`; `chave` só com a chave da equipa). MP3 ou WAV, até 25 MB |
| GET | /api/audios | Gravações da igreja (`?todos=1` junta os áudios gerados pelo serviço) |
| DELETE | /api/audios/:id | Apaga a gravação e cancela o que estava agendado com ela |
| POST | /api/chamadas | Liga agora, em fila, com uma gravação `{ "audio_id": 1 }` |
| GET | /api/chamadas | As últimas chamadas e o resultado de cada uma |
| GET | /api/agenda | Chamadas agendadas, com quantos atenderam |
| POST | /api/agenda | Agenda chamadas `{ "destino", "quando"?, "contacto_ids"?, "repetir"? }`. `destino`: `menu`, `versiculo`, `resumo`, `quiz`, `biblia`, `audio:4` ou `resumo:7` |
| DELETE | /api/agenda/:id | Cancela uma chamada agendada |
| GET | /api/leitura | Ranking de leitura `?periodo=dia|semana|mes|geral` |
| POST | /api/conteudos/resumo | Resumo da pregação em rascunho: `{ "notas" }` (gerado) ou `{ "sms", "guiao" }` (escrito à mão) |
| DELETE | /api/conteudos/:id | Apaga um conteúdo |
| POST | /api/conteudos/versiculo | Versículo do dia `{ "referencia", "dia", "reflexao" ou "gerar_reflexao": true }` |
| GET | /api/conteudos | Lista conteúdos |
| PATCH | /api/conteudos/:id | Corrige e aprova `{ "estado": "aprovado", "sms", "guiao" }` |
| POST | /api/quiz/gerar | Perguntas novas em rascunho `{ "quantidade", "tema", "idioma" }` |
| GET | /api/quiz | Lista perguntas |
| PATCH | /api/quiz/:id | `{ "estado": "aprovado" }` |

As rotas `/api` precisam do cabeçalho `x-passe` (painel, depois de `/api/entrar`) ou `x-chave` com o valor de `CHAVE_EQUIPA` (scripts). Com o passe de uma igreja, cada rota devolve só os dados dessa igreja.

## Testar o USSD sem o simulador

```bash
curl -X POST http://localhost:3000/callbacks/<SEGREDO_CALLBACK>/ussd \
  --data-urlencode "phoneNumber=+258841000001" \
  --data-urlencode "text=1*Maria*841112233"
# END Maria registado(a). Obrigado!
```

O `text` junta tudo o que a pessoa escreveu, separado por `*`. O servidor trata só as entradas novas de cada sessão (`sessionId`); sem `sessionId`, ou depois de reiniciar, reconstrói o percurso a partir do `text`.

## Notas

- Os textos de USSD e SMS não têm acentos de propósito: um acento faz o limite do SMS cair de 160 para 70 caracteres. Um ecrã USSD leva cerca de 182 caracteres; `npm test` confirma que nenhum passa.
- `MODO_TELEFONE=qualquer` aceita números de outros países (o simulador pode usá-los). Para uso real, `mz`.
- Os nomes `phoneNumber`, `text`, `isActive`, `sessionId`, `dtmfDigits` e `durationInSeconds` são da Africa's Talking e não podem mudar.
- O `/simulador` só existe com `MODO_VOZ=simulado`. No servidor real usa-se `MODO_VOZ=real`.
