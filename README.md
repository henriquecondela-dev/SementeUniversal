# Semente Universal (MVP)

Menu USSD para a igreja (evangelização, Bíblia, versículo do dia, mensagens, desafios, oração), broadcast de SMS e chamadas com áudio, usando o sandbox da Africa's Talking. Só os membros registam contactos. JavaScript puro com Node.js, Express e MySQL (ou TiDB Cloud).

## O que instalar

| Ferramenta | Para quê |
| --- | --- |
| Node.js 20 ou superior | Correr a API (já traz o npm) |
| MySQL 8 ou TiDB Cloud | Base de dados |
| Git | Trabalhar com o GitHub |
| ngrok | Link público para a Africa's Talking chegar ao teu PC |
| Postman ou Thunder Client | Testar as rotas /api |

As bibliotecas (express, mysql2, dotenv, africastalking, multer, nodemon) instalam-se com `npm install`.

## Começar

```bash
npm install
cp .env.example .env                              # preencher os valores
mysql -u root -p < database/esquema.sql
mysql -u root -p < database/dados-teste.sql
npm run dev                                       # abrir http://localhost:3000/saude
```

Base de dados online (TiDB Cloud): no `.env`, usar `BD_PORTA=4000` e `BD_SSL=true` (liga com TLS).

No `.env`, o `CODIGO_USSD` tem de ficar entre aspas, por causa do `#`: `CODIGO_USSD="*384*29621#"`.

Utilizador do MySQL local para a API:

```sql
CREATE USER 'semente'@'localhost' IDENTIFIED BY 'a_tua_senha';
GRANT ALL ON semente_db.* TO 'semente'@'localhost';
```

## Ficheiros

```
src/
  servidor.js        cria o Express, liga as rotas e arranca
  config.js          le o .env
  bd.js              ligacao ao MySQL + funcao consultar()
  africastalking.js  liga a Africa's Talking (SMS e voz)
  telefone.js        normaliza numeros para +258...
  ussd.js            menus USSD (todas as opcoes)
  textos.js          TODOS os textos do USSD e dos SMS, e o conteudo do dia
  conteudo.js        le versiculo, resumo, desafio e Biblia da base de dados (so leitura)
  sms.js             boas-vindas, broadcast e SMS pedidos no USSD
  voz.js             chamadas e callback de voz
  equipa.js          rotas /api da equipa
database/
  esquema.sql        tabelas
  dados-teste.sql    membros de teste
public/audios/       MP3 carregados
```

## Ligar ao sandbox

1. Criar conta em africastalking.com, abrir a app **sandbox** e gerar a chave (vai para `AT_CHAVE`).
2. Correr `ngrok http 3000` e pôr o link em `URL_PUBLICA`.
3. **USSD → Create Channel**, callback: `https://<ngrok>/callbacks/<SEGREDO_CALLBACK>/ussd`
4. **Voice**: pedir o número virtual (vai para `AT_NUMERO_VOZ`), callback: `https://<ngrok>/callbacks/<SEGREDO_CALLBACK>/voz`
5. No **simulador**, usar o número de um membro (dados-teste.sql ou `POST /api/membros`) e marcar o código.

## Rotas

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | /saude | API viva? |
| POST | /callbacks/:segredo/ussd | Menu USSD (Africa's Talking) |
| POST | /callbacks/:segredo/voz | Toca o áudio quando atendem e guarda o resultado (Africa's Talking) |
| POST | /api/membros | Cria membro `{ "nome", "telefone" }` |
| GET | /api/membros | Lista membros |
| PATCH | /api/membros/:id | `{ "activo": false }` tira o acesso |
| GET | /api/contactos | Lista contactos e quem os registou |
| GET | /api/pedidos-oracao | Lista os pedidos de oração feitos no USSD |
| POST | /api/broadcast | SMS a todos os activos `{ "mensagem" }`. O SMS acaba com "Sair: marca (código) opcao 9", por isso o texto tem um limite menor que 160 (a API diz qual) |
| POST | /api/audios | Upload MP3 (form-data: `ficheiro`, `titulo`) |
| GET | /api/audios | Lista áudios |
| POST | /api/chamadas | Liga para todos os activos `{ "audio_id": 1 }` |
| GET | /api/chamadas | Resultado das chamadas |

As rotas `/api` precisam do cabeçalho `x-chave` com o valor de `CHAVE_EQUIPA`.

## Menu USSD

Só entra quem é membro activo ou contacto activo. Um número desconhecido não tem acesso.

| Opção | O que faz |
| --- | --- |
| 1. Evangelizacao | Só membros: Registar pessoa (nome, número e consentimento), Meus registos, Estatisticas |
| 2. Biblia | Poucas passagens (lista em `src/textos.js`); o texto vem da tabela `biblia_versiculos` |
| 3. Versiculo do dia | Ler no ecrã ou receber por SMS |
| 4. Mensagens | Resumo do último culto, no ecrã ou por SMS |
| 5. Desafios | Uma pergunta por dia (tabela `quiz_perguntas`), com resposta certa ou errada |
| 6. Oracao | Pede para a equipa ligar; fica na tabela `pedidos_oracao` |
| 7. Idioma | Só Português; os outros mostram "Disponivel em breve" |
| 8. Minha conta | Nome, número, tipo e data de registo |
| 9. Sair | Com confirmação. O membro fica inactivo e deixa de receber mensagens |

Em todos os ecrãs, `0` volta ao ecrã anterior.

### Mudar os textos

Todos os textos estão em `src/textos.js`. O versículo do dia e o resumo do culto vêm da tabela `conteudos` (o mais recente com estado `aprovado`); se não houver, usa-se o bloco "CONTEUDO DO DIA" do `src/textos.js`. O desafio vem de `quiz_perguntas`, com a mesma regra.

## Testar o USSD sem o simulador

```bash
curl -X POST http://localhost:3000/callbacks/<SEGREDO_CALLBACK>/ussd \
  --data-urlencode "phoneNumber=+258841000001" \
  --data-urlencode "text=1*1*Maria*841112233*1"
# END Maria registado(a). Obrigado!
```

O `text` junta tudo o que a pessoa escreveu, separado por `*`: `""` = menu principal, `"1"` = Evangelizacao, `"1*1"` = Registar pessoa, `"1*1*Maria"` = escreveu o nome, `"1*1*Maria*841112233"` = escreveu o número, `"1*1*Maria*841112233*1"` = a pessoa aceitou. Um `0` anula o passo anterior (`"1*1*0"` é o mesmo que `"1"`).

## Notas

- Os textos de USSD e SMS não têm acentos de propósito: um acento faz o limite do SMS cair de 160 para 70 caracteres. A API tira os acentos sozinha (João → Joao).
- Cada ecrã USSD tem no máximo 160 caracteres. Textos compridos são cortados ou divididos em vários ecrãs ("1. Mais").
- As tabelas `biblia_versiculos`, `conteudos`, `quiz_perguntas`, `quiz_respostas` e `leituras` existem na base de dados online mas ainda não estão no `database/esquema.sql`. A API só lê as três primeiras.
- Os SMS pedidos no USSD (versículo, resumo) não ficam na tabela `sms_enviados`.
- `MODO_TELEFONE=qualquer` aceita números de outros países (o simulador pode usá-los). Para uso real, `mz`.
- Os nomes `phoneNumber`, `text`, `isActive`, `sessionId` e `durationInSeconds` são da Africa's Talking e não podem mudar.
