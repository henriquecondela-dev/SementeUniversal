# Semente Universal (MVP)

Registo de contactos por USSD (só membros registam), broadcast de SMS e chamadas com áudio, usando o sandbox da Africa's Talking. JavaScript puro com Node.js, Express e MySQL.

## O que instalar

| Ferramenta | Para quê |
| --- | --- |
| Node.js 20 ou superior | Correr a API (já traz o npm) |
| MySQL 8 | Base de dados |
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

Utilizador do MySQL para a API:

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
  ussd.js            menu USSD e registo de contactos
  sms.js             boas-vindas e broadcast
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
| POST | /api/broadcast | SMS a todos os activos `{ "mensagem" }` (até 160 caracteres) |
| POST | /api/audios | Upload MP3 (form-data: `ficheiro`, `titulo`) |
| GET | /api/audios | Lista áudios |
| POST | /api/chamadas | Liga para todos os activos `{ "audio_id": 1 }` |
| GET | /api/chamadas | Resultado das chamadas |

As rotas `/api` precisam do cabeçalho `x-chave` com o valor de `CHAVE_EQUIPA`.

## Testar o USSD sem o simulador

```bash
curl -X POST http://localhost:3000/callbacks/<SEGREDO_CALLBACK>/ussd \
  --data-urlencode "phoneNumber=+258841000001" \
  --data-urlencode "text=1*Maria*841112233"
# END Maria registado(a). Obrigado!
```

O `text` junta tudo o que a pessoa escreveu, separado por `*`: `""` = primeiro ecrã, `"1"` = escolheu registar, `"1*Maria"` = escreveu o nome, `"1*Maria*841112233"` = escreveu o número.

## Notas

- Os textos de USSD e SMS não têm acentos de propósito: um acento faz o limite do SMS cair de 160 para 70 caracteres.
- `MODO_TELEFONE=qualquer` aceita números de outros países (o simulador pode usá-los). Para uso real, `mz`.
- Os nomes `phoneNumber`, `text`, `isActive`, `sessionId` e `durationInSeconds` são da Africa's Talking e não podem mudar.
