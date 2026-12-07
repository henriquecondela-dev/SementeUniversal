# Semente Universal: estado do projecto

Situação em 6 de Dezembro de 2026, dia da sessão final do #Hack-Beira. Este documento diz o que está feito, o que só funciona em demonstração, o que não funciona e o que falta. Para instalar e correr, ver o [README](../README.md).

## Resumo

A Semente Universal leva a Palavra a telefones de teclas, sem internet: a igreja regista pessoas por USSD, envia SMS e liga para elas; a pessoa lê e ouve a Bíblia, responde ao desafio bíblico e recebe o resumo da pregação.

- **Funciona de ponta a ponta em modo de demonstração:** telefone simulado no navegador, painel da igreja e base de dados verdadeira (TiDB Cloud).
- **SMS verdadeiros:** saem por um telemóvel Android usado como portão, só para os números autorizados no `.env`.
- **Chamadas verdadeiras e USSD na rede móvel:** o código está escrito para a Africa's Talking, mas não foi experimentado na rede real.
- **Inteligência artificial e voz natural:** funcionam com as chaves do Claude e do ElevenLabs no `.env`. As vozes das frases fixas já estão geradas em português, inglês, sena e ndau.

## Como correr

```bash
npm install
cp .env.example .env      # preencher a base de dados, CHAVE_EQUIPA e SEGREDO_CALLBACK
npm run dev
```

- Telefone simulado: `http://localhost:3000/simulador/`
- Painel da igreja: `http://localhost:3000/admin/`
- No Windows também se pode arrancar com duplo clique em `iniciar.bat`.

As tabelas e as colunas novas são criadas sozinhas quando o servidor arranca. Para repor a base de dados a partir do ficheiro `.sql` deste pacote: `mysql -u root semente_db < ficheiro.sql`.

Códigos: `*198#` membros, `*199#` admins (registam pessoas), `*0#` pedir uma chamada.

## Quem usa o quê

| Papel | Onde está | O que faz |
| --- | --- | --- |
| Membro | tabela `contactos` | Usa o `*198#`, recebe SMS e chamadas |
| Admin | tabela `membros` | Regista pessoas pelo `*199#`; não entra no painel |
| Igreja | tabela `igrejas` | Entra no painel com telefone e senha; vê só os seus dados |
| Super admin | tabela `igrejas` | Entra no painel, vê todas as igrejas e cria contas |

## O que está feito

### Registo e conta (USSD)
- O admin regista uma pessoa com nome e número. Pergunta se ela quer os resumos da pregação; quem diz que não fica registado e usa o resto.
- Qualquer número pode entrar sozinho pelo `*198#`; escolhe o idioma na primeira vez.
- Quem é registado recebe dois SMS: boas-vindas e como usar e cancelar.
- Minha conta: ligar ou desligar chamadas, ligar ou desligar resumos da pregação, mudar de idioma, sair do serviço e voltar.
- A sessão USSD é cortada aos 180 segundos, como na rede.

### Bíblia
- Procurar por texto (`Joao 3 16`, `sl 23`, `1 cor 13`) ou por Testamento, livro e capítulo.
- Leitura por ecrãs, com a posição guardada; continuar onde parou.
- Receber a passagem por SMS, com um versículo por linha.
- Ouvir por chamada, com as teclas `1` seguinte, `2` repetir, `0` menu.
- Versículo do dia, por USSD, SMS e chamada.

### Incentivo à leitura
- 0,2 pontos por capítulo lido até ao fim, uma só vez por pessoa, igual no USSD e na chamada.
- Uma ou duas perguntas no fim do capítulo, feitas a partir do próprio texto.
- Conquistas aos 5, 10, 25, 50 e 100 pontos, cada uma com uma descoberta enviada por SMS.
- Rankings do dia, da semana, do mês, geral e da igreja.
- Página "Leitura bíblica" no painel.
- Para a demonstração: `npm run demo-leitura -- <telefone> <capítulos>` deixa uma pessoa perto de uma conquista.

### Desafio bíblico
- Pergunta com três opções, no USSD e por chamada; uma resposta por pergunta e pontuação.

### Mensagens (painel)
- Aviso da igreja por SMS, para todos ou para membros escolhidos.
- Palavra do dia: sai sozinha à hora marcada no `.env` e pode ser enviada à mão.
- Mensagem longa: até 160 caracteres é um SMS; até 600 sai em partes numeradas (1/3, 2/3…), sem cortar palavras.
- O histórico separa aviso da igreja, resumo da pregação, Palavra do dia, Bíblia e boas-vindas.

### Pregações (painel)
- A igreja carrega a gravação (MP3 ou WAV, até 25 MB), ouve, apaga e manda ligar a todos.
- Resumo da pregação: SMS e texto para a chamada. Fica em rascunho até alguém aprovar; depois envia-se por SMS ou por chamada.
- Cada igreja só vê as suas gravações e os seus resumos.

### Chamadas (painel)
- Agendar: para quem, o que ouvem, quando e se repete (todos os dias ou todas as semanas).
- Fila: as chamadas saem uma a uma. Quem atende não volta a ser chamado. Quem não atende ou rejeita recebe mais uma chamada, só uma, depois de todos terem sido chamados.
- Quem não atender duas chamadas no mesmo dia não recebe mais nenhuma nesse dia.
- O painel mostra quantos atenderam e quantas chamadas foram repetidas.

### Painel
- Entrada com telefone e senha; modo claro e escuro; números do início, actividade dos últimos 7 dias, membros, admins e igrejas.

### Telefone simulado
- Telefone de teclas no navegador: marca os códigos, recebe SMS, toca e atende chamadas, com as mesmas rotas que a operadora chamaria.

## O que só funciona em demonstração ou depende de configuração

| Função | Estado | O que falta para ser real |
| --- | --- | --- |
| Chamadas | Simuladas (`MODO_VOZ=simulado`) | Conta e número de voz na Africa's Talking, endereço público e `MODO_VOZ=real` |
| USSD | Simulado | Canal USSD na Africa's Talking com endereço público |
| SMS | Verdadeiros só para os números autorizados | Alargar a lista, ou usar a Africa's Talking |
| Gerar e traduzir resumos, reflexões e perguntas | Funciona com a chave | `ANTHROPIC_CHAVE` no `.env` |
| Voz natural nas chamadas | Funciona com a chave; sem ela o texto é lido por voz sintética | `ELEVENLABS_CHAVE` e `ELEVENLABS_VOZ_ID` no `.env` |
| Agente de voz (botão "Ligar" num membro) | Desligado | Agente e número configurados no ElevenLabs |
| Holyrics (enviar o que está no ecrã da igreja) | Existe; não foi experimentado nesta fase | Um Holyrics com o API Server ligado |

## O que não funciona ou tem limites

- **Gerar o resumo a partir das notas** precisa da chave do Claude; sem ela o painel esconde o botão e o resumo escreve-se à mão.
- **Sena e ndau na voz:** o ElevenLabs não tem estas línguas. Usa-se o modelo `eleven_v3` com o código de uma língua próxima (chichewa, `ny`); a pronúncia não foi confirmada por falantes.
- **Bíblia em sena:** só Marcos, Lucas e 1, 2 e 3 João, que é o que existe com licença livre. **Em ndau não há texto**; é preciso autorização da Sociedade Bíblica.
- A Bíblia só é mostrada e lida no idioma da pessoa. Quando falta, o ecrã e a chamada dizem porquê e que livros existem; quem escolhe ndau numa chamada ouve logo esse aviso.
- Na chamada, a escolha de idioma é dita em cada língua, e em sena o livro, o capítulo e o versículo são anunciados em sena, com os números por extenso (rascunho por rever).
- O desafio bíblico só sai no idioma da pessoa. As perguntas em sena e ndau são traduções em rascunho, visíveis com `MOSTRAR_RASCUNHOS=true`.
- Ainda em português: o resumo da pregação sem tradução aprovada, os nomes das conquistas em sena e ndau e a referência dita no fim de uma resposta do desafio.
- **Menus, frases das chamadas e perguntas em sena e ndau** são rascunhos escritos pelo Claude, por rever por um falante nativo.
- O incentivo à leitura, a pergunta sobre os resumos no registo e a opção dos resumos na conta só existem em português e inglês.
- Um capítulo recebido por SMS não conta pontos; só conta lido no USSD ou ouvido na chamada.
- O ranking por igreja fica vazio para pessoas registadas por admins sem igreja atribuída.
- **Gravações M4A, OGG e AAC** tocam no telefone simulado, mas a operadora de voz só garante MP3 e WAV. Não há conversão automática.
- **Sessões USSD em memória:** se o servidor reiniciar a meio, a pessoa tem de marcar o código outra vez. Pela mesma razão, o servidor só pode correr numa máquina.
- O agendador de chamadas corre dentro do servidor e olha para o relógio de 30 em 30 segundos.
- Quem recusa os resumos da pregação continua a receber chamadas com a gravação da pregação.

## O que falta fazer

1. Experimentar chamadas, USSD e SMS na rede real, com a Africa's Talking.
2. Ouvir as vozes geradas em sena e ndau com falantes nativos; as chaves usadas na sessão final eram temporárias e têm de ser trocadas.
3. Revisão dos menus em sena e ndau por falantes nativos.
4. Revisão pastoral dos textos das descobertas (só o de Daniel 3 veio da equipa; os outros foram escritos durante o desenvolvimento).
5. Pedir autorização para a Bíblia em ndau e para o resto da Bíblia em sena.
6. Trocar as senhas de teste (`1234`), a senha da base de dados e a chave da equipa antes de qualquer uso real.
7. Converter as gravações para MP3 no servidor.
8. Guardar as sessões USSD fora da memória.
9. Testes automáticos às rotas; hoje os testes automáticos cobrem só a lógica sem base de dados.
10. Pôr o README em dia: os menus e a lista de ficheiros ainda descrevem uma versão anterior.

## O que foi verificado

- `npm test`: 26 testes passam (referências bíblicas, paginação, tamanho dos ecrãs, regras do incentivo, partir SMS).
- Percurso completo contra o servidor a correr, com números de teste depois apagados: registo pelo `*199#` com os dois SMS, recusa dos resumos, carregar gravação, formato errado recusado, fila com segunda chamada só a quem não atendeu, resumo por SMS e por chamada, SMS longo partido, e separação entre igrejas.
- Incentivo à leitura pelo USSD e pela chamada: pontos, perguntas, conquistas, sem pontuar duas vezes.
- No painel aberto no navegador: entrada, início, página Pregações (criar, aprovar e apagar um resumo), página Leitura bíblica, modo escuro.
- **Não verificado pelos botões do painel:** carregar gravação e "Ligar a todos" (foram verificados pelo servidor).
- Com as chaves: gerar e traduzir um resumo, traduzir as perguntas do desafio, gerar as vozes fixas nas quatro línguas e uma chamada simulada em ndau, sena e inglês (verificado pelos ficheiros que a chamada toca).
- **Nunca verificado:** rede móvel real e a pronúncia das vozes em sena e ndau (ninguém as ouviu).

## Segurança e dados

- O `.env` não vai para o repositório nem para o pacote; tem as chaves, a senha da base de dados e o acesso ao telemóvel-portão.
- O ficheiro `.sql` tem nomes e números de telefone verdadeiros de quem foi registado nos ensaios. Não o publicar.
- A logo em `public/admin/logo.svg` é um redesenho em vector da logo da equipa; trocar pelo ficheiro original quando existir.
- O ecrã de entrada do painel usa a logo em marca de água; a fotografia gerada por inteligência artificial (`public/admin/fundo-entrada.jpg`) já não é usada.
