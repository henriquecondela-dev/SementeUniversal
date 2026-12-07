// Todos os textos que a pessoa le (USSD, SMS) ou ouve (chamadas), por idioma.
// Regras:
//  - USSD e SMS: SEM acentos (um acento faz o SMS cair de 160 para 70 caracteres) e curtos:
//    um ecra USSD leva cerca de 182 caracteres.
//  - Chaves "voz_...": texto para ser dito em voz alta, COM acentos e numeros faceis de ouvir.
//  - Se faltar um texto num idioma, usa-se o portugues.
const IDIOMAS = ['pt', 'en', 'sena', 'ndau'];
const NOMES_IDIOMA = { pt: 'Portugues', en: 'English', sena: 'Cisena', ndau: 'Cindau' };

// Sena e ndau estao em RASCUNHO: so aparecem depois de um falante nativo rever o texto
// e mudar aqui para true (ou com MOSTRAR_RASCUNHOS=true no .env, para testar).
const REVISTO = { pt: true, en: true, sena: false, ndau: false };

const textos = {
  // ------------------------------------------------------------------ Portugues
  pt: {
    // Membro
    membro_raiz: 'Semente Universal\n1. Registar pessoa\n2. Meus registos\n0. Menu do utilizador',
    reg_nome: 'Nome da pessoa:',
    reg_numero: 'Numero da pessoa:',
    reg_feito: '{nome} registado(a). Obrigado!',
    reg_feito_sem_sms: '{nome} registado(a), sem resumos da pregacao. Recebe a Palavra do dia e usa o resto.',
    reg_sms: '{nome} quer receber os resumos da pregacao?\n1. Sim\n2. Nao (usa o resto do servico na mesma)',
    sms_ligados: 'ligados',
    sms_desligados: 'desligados',
    reg_nome_invalido: 'Nome invalido. Tenta de novo.',
    reg_numero_invalido: 'Numero invalido. Usa o formato 84xxxxxxx.',
    reg_ja_existe: 'Este numero ja esta registado.',
    meus_registos: 'Registaste {total} pessoa(s), {activos} activa(s).{ultimos}',
    meus_registos_ultimos: '\nUltimos: {nomes}',
    so_membros: 'Este codigo e so para quem regista pessoas. Para a Biblia e as mensagens, marca {codigo}.',

    // Menu do utilizador
    menu: 'Semente Universal\n1. Biblia\n2. Versiculo do dia\n3. Ouvir a Palavra\n4. Desafio biblico\n5. Idioma\n6. Minha conta',
    menu_sair: '7. Sair do servico',
    menu_voltar_receber: '7. Voltar a receber',
    opcao_invalida: 'Opcao invalida.',
    voltar: '0. Voltar',
    mais: '9. Mais',
    sair_confirmar: 'Queres mesmo deixar de receber a Palavra?\n1. Sim, sair do servico\n0. Nao, voltar',
    saiu: 'Saiste da Semente Universal. Nao vais receber mais SMS nem chamadas. Para voltar, marca {codigo}. Deus te abencoe.',
    voltou: 'Voltaste a receber a Palavra. Bem-vindo(a)!',
    chamada_a_caminho: 'Vais receber uma chamada. Atende para ouvir.',
    erro: 'Erro temporario. Tenta mais tarde.',

    // Biblia
    biblia_menu: 'Biblia\n1. Procurar passagem\n2. Continuar leitura\n3. Antigo Testamento\n4. Novo Testamento\n5. Pontos e ranking\n0. Voltar',
    biblia_procurar: 'Escreve livro, capitulo e versiculo.\nEx: Joao 3 16\n0. Voltar',
    biblia_nao_encontrei: 'Nao encontrei "{texto}".\nEx: Joao 3 16 ou Salmos 23\n0. Voltar',
    biblia_sem_leitura: 'Ainda nao comecaste a ler.',
    biblia_capitulo: '{livro} tem {caps} capitulos.\nEscreve o capitulo:\n0. Voltar',
    biblia_rodape: '1.Seguinte 2.SMS 3.Ouvir 0.Voltar',
    biblia_fim: 'Fim da Biblia.\n0. Voltar',
    biblia_sem_texto: 'A Biblia ainda nao foi carregada.\n0. Voltar',
    biblia_indisponivel: 'A Biblia ainda nao existe em {lingua} neste servico: falta a autorizacao de quem a traduziu. Os menus e as mensagens funcionam.\n0. Voltar',
    biblia_livro_indisponivel: 'Este livro ainda nao existe em {lingua}: falta a autorizacao dos tradutores.\nJa existem: {livros}.\n0. Voltar',
    biblia_sms_enviado: 'Enviado por SMS: {ref}\n1.Seguinte 3.Ouvir 0.Voltar',
    // Incentivo a leitura: pontos por capitulo, perguntas, conquistas e ranking
    cap_concluido: 'Concluiste {ref}! +{ganho} pontos.\nTens {pontos} pontos.{conquista}\n1. Responder a perguntas\n2. Continuar a leitura\n0. Menu da Biblia',
    cap_nova_conquista: '\nNova conquista: {nome}!',
    cap_p_frase: 'Qual destas frases esta em {ref}?',
    cap_p_palavra: 'Que palavra falta?\n"{frase}"',
    cap_certo: 'Certo! ',
    cap_errado: 'Errado (era a {n}). ',
    cap_resultado: '{antes}Acertaste {certas} de {total}.\n1. Continuar a leitura\n0. Menu da Biblia',
    pontos_menu: 'Leitura da Biblia\n{pontos} pontos\nCapitulos lidos: {capitulos}\n{estado}\n1. Ranking\n2. Conquistas\n0. Voltar',
    pontos_conquista: 'Conquista: {nome}',
    pontos_falta: 'Faltam {falta} para: {nome}',
    rank_menu: 'Ranking de leitores\n1. Hoje\n2. Esta semana\n3. Este mes\n4. Geral\n5. Minha igreja\n0. Voltar',
    rank_dia: 'Ranking de hoje',
    rank_semana: 'Ranking da semana',
    rank_mes: 'Ranking do mes',
    rank_geral: 'Ranking geral',
    rank_igreja: 'Ranking da minha igreja',
    rank_vazio: 'Ainda ninguem pontuou.',
    rank_tu: 'Tu: {lugar}o lugar, {pontos} pontos',
    rank_tu_fora: 'Tu: ainda sem pontos',
    rank_sem_igreja: 'O teu numero nao esta ligado a uma igreja.\n0. Voltar',
    conquistas_titulo: 'Conquistas',
    conquista_falta: 'Faltam {falta} pontos para {nome}.\n0. Voltar',
    sms_conquista: 'Nova conquista: {nome}! {texto}',
    versiculo_rodape: '1.Ouvir 2.SMS 0.Voltar',
    versiculo_sms_enviado: 'Versiculo enviado por SMS.\n1.Ouvir 0.Voltar',

    // Desafio biblico
    quiz_menu: 'Desafio biblico\n1. Responder pergunta\n2. Minha pontuacao\n3. Jogar por chamada\n0. Voltar',
    quiz_sem_perguntas: 'Respondeste a tudo! Volta amanha para novas perguntas.\n0. Voltar',
    quiz_certo: 'Certo! ({ref})\n1. Proxima\n0. Voltar',
    quiz_errado: 'Errado. Resposta: {resposta} ({ref})\n1. Proxima\n0. Voltar',
    quiz_pontos: 'Acertaste {certas} de {total} perguntas.\n0. Voltar',

    // Conta
    conta: 'Minha conta\n1. Chamadas: {estado} (mudar)\n2. Idioma\n3. Sair do servico\n4. Resumos da pregacao: {sms}\n0. Voltar',
    ligadas: 'ligadas',
    desligadas: 'desligadas',

    // SMS
    sms_boas_vindas:
      'Ola {nome}, bem-vindo(a) a Semente Universal! A partir de hoje recebes a Palavra de Deus no teu telefone, por SMS e por chamada.',
    // Segundo SMS, logo a seguir as boas-vindas: como usar e como parar
    sms_como_usar:
      'Semente Universal: marca {codigo} para a Biblia, o versiculo do dia e o desafio. Marca {voz} para ouvir por chamada. Para parar: {codigo}, opcao 7 (Sair).',

    // Chamadas (texto dito em voz alta)
    voz_boas_vindas: 'Semente Universal. A Palavra de Deus ao seu alcance.',
    voz_menu:
      'Marque 1 para a mensagem da semana. Marque 2 para o versículo de hoje. Marque 3 para ouvir a Bíblia. Marque 4 para o desafio bíblico. Marque 5 para deixar de receber chamadas.',
    voz_repetir: 'Para ouvir de novo, marque 1. Para voltar ao menu, marque 0.',
    voz_tecla_errada: 'Não percebemos a sua escolha. Tente outra vez.',
    voz_sem_conteudo: 'Ainda não há uma mensagem nova. Volte a ligar mais tarde.',
    voz_parar_chamadas:
      'Está feito. Não vai receber mais chamadas. As mensagens escritas continuam. Para voltar a receber, use o menu Minha conta.',
    voz_despedida: 'Obrigado por ouvir. Que Deus o abençoe.',
    voz_biblia_menu:
      'Marque 1 para continuar a leitura onde parou. Marque 2 para passagens conhecidas. Marque 3 para escolher o livro e o capítulo. Marque 4 para os seus pontos de leitura.',
    voz_conhecidas:
      'Marque 1 para o Salmo 23. Marque 2 para João, capítulo 3. Marque 3 para Mateus, capítulo 5. Marque 4 para a primeira carta aos Coríntios, capítulo 13. Marque 5 para Génesis, capítulo 1.',
    voz_livro:
      'Marque o número do livro, de 1 a 66, e depois cardinal. Por exemplo: 19 para Salmos, 40 para Mateus, 43 para João.',
    voz_capitulo: 'Agora marque o número do capítulo e depois cardinal.',
    voz_biblia_seguinte: 'Marque 1 para continuar a leitura. Marque 2 para repetir. Marque 0 para o menu.',
    voz_cap_concluido: 'Capítulo concluído. Ganhou {ganho} pontos. Tem agora {pontos} pontos.',
    voz_cap_conquista: 'Nova conquista: {nome}. {texto}',
    voz_cap_pergunta: 'Uma pergunta. Qual destas palavras aparece no capítulo que acabou de ouvir? Marque 1 para {a}. Marque 2 para {b}. Marque 3 para {c}.',
    voz_cap_resposta: 'A resposta certa é {resposta}.',
    voz_pontos: 'Tem {pontos} pontos, de {capitulos} capítulos lidos. Está em {lugar}º lugar na classificação geral.',
    voz_pontos_zero: 'Ainda não tem pontos. Cada capítulo lido até ao fim vale 0,2 pontos.',
    voz_biblia_sem_texto: 'Não encontrámos essa passagem.',
    voz_biblia_indisponivel: 'A Bíblia ainda não existe em {lingua} neste serviço, porque falta a autorização de quem a traduziu.',
    voz_livro_indisponivel: 'Este livro ainda não existe em {lingua}, porque falta a autorização dos tradutores. Já existem: {livros}.',
    voz_capitulo_de: '{livro}, capítulo {cap}.',
    voz_capitulo_versiculo: '{livro}, capítulo {cap}, versículo {vers}.',
    voz_versiculo_hoje: 'Versículo de hoje.',
    voz_quiz_pergunta: 'Pergunta. {pergunta} Marque 1 para {a}. Marque 2 para {b}. Marque 3 para {c}.',
    voz_quiz_certo: 'Certo! Muito bem.',
    voz_quiz_errado: 'Não é essa.',
    voz_quiz_resposta: 'A resposta certa é {resposta}. Está em {ref}.',
    voz_quiz_seguinte: 'Marque 1 para outra pergunta. Marque 0 para o menu.',
    voz_quiz_fim: 'Já respondeu a todas as perguntas. Volte amanhã para novos desafios.',
  },

  // -------------------------------------------------------------------- English
  en: {
    membro_raiz: 'Semente Universal\n1. Register a person\n2. My registrations\n0. User menu',
    reg_nome: "Person's name:",
    reg_numero: "Person's number:",
    reg_feito: '{nome} registered. Thank you!',
    reg_feito_sem_sms: '{nome} registered, without sermon summaries. Everything else still works.',
    reg_sms: 'Does {nome} want to receive the sermon summaries?\n1. Yes\n2. No (everything else still works)',
    sms_ligados: 'on',
    sms_desligados: 'off',
    reg_nome_invalido: 'Invalid name. Try again.',
    reg_numero_invalido: 'Invalid number. Use the format 84xxxxxxx.',
    reg_ja_existe: 'This number is already registered.',
    meus_registos: 'You registered {total} person(s), {activos} active.{ultimos}',
    meus_registos_ultimos: '\nLatest: {nomes}',
    so_membros: 'This code is only for those who register people. For the Bible and messages, dial {codigo}.',

    menu: 'Semente Universal\n1. Bible\n2. Verse of the day\n3. Hear the Word\n4. Bible quiz\n5. Language\n6. My account',
    menu_sair: '7. Unsubscribe',
    menu_voltar_receber: '7. Subscribe again',
    opcao_invalida: 'Invalid option.',
    voltar: '0. Back',
    mais: '9. More',
    sair_confirmar: 'Do you really want to stop receiving the Word?\n1. Yes, unsubscribe\n0. No, go back',
    saiu: 'You left Semente Universal. You will get no more SMS or calls. To come back, dial {codigo}. God bless you.',
    voltou: 'You will receive the Word again. Welcome back!',
    chamada_a_caminho: 'You will receive a call. Answer to listen.',
    erro: 'Temporary error. Try again later.',

    biblia_menu: 'Bible\n1. Find a passage\n2. Continue reading\n3. Old Testament\n4. New Testament\n5. Points and ranking\n0. Back',
    biblia_procurar: 'Type book, chapter and verse.\nEx: John 3 16\n0. Back',
    biblia_nao_encontrei: 'Could not find "{texto}".\nEx: John 3 16 or Psalms 23\n0. Back',
    biblia_sem_leitura: 'You have not started reading yet.',
    biblia_capitulo: '{livro} has {caps} chapters.\nType the chapter:\n0. Back',
    biblia_rodape: '1.Next 2.SMS 3.Listen 0.Back',
    biblia_fim: 'End of the Bible.\n0. Back',
    biblia_sem_texto: 'The Bible has not been loaded yet.\n0. Back',
    biblia_indisponivel: 'The Bible is not yet available in {lingua} here: the translators have not given permission yet. Menus and messages work.\n0. Back',
    biblia_livro_indisponivel: 'This book is not yet available in {lingua}: permission from the translators is missing.\nAvailable: {livros}.\n0. Back',
    biblia_sms_enviado: 'Sent by SMS: {ref}\n1.Next 3.Listen 0.Back',
    cap_concluido: 'You finished {ref}! +{ganho} points.\nYou have {pontos} points.{conquista}\n1. Answer questions\n2. Continue reading\n0. Bible menu',
    cap_nova_conquista: '\nNew achievement: {nome}!',
    cap_p_frase: 'Which of these is in {ref}?',
    cap_p_palavra: 'Which word is missing?\n"{frase}"',
    cap_certo: 'Correct! ',
    cap_errado: 'Wrong (it was {n}). ',
    cap_resultado: '{antes}You got {certas} of {total} right.\n1. Continue reading\n0. Bible menu',
    pontos_menu: 'Bible reading\n{pontos} points\nChapters read: {capitulos}\n{estado}\n1. Ranking\n2. Achievements\n0. Back',
    pontos_conquista: 'Achievement: {nome}',
    pontos_falta: '{falta} more for: {nome}',
    rank_menu: 'Readers ranking\n1. Today\n2. This week\n3. This month\n4. All time\n5. My church\n0. Back',
    rank_dia: 'Ranking today',
    rank_semana: 'Ranking this week',
    rank_mes: 'Ranking this month',
    rank_geral: 'Ranking all time',
    rank_igreja: 'Ranking in my church',
    rank_vazio: 'Nobody has scored yet.',
    rank_tu: 'You: place {lugar}, {pontos} points',
    rank_tu_fora: 'You: no points yet',
    rank_sem_igreja: 'Your number is not linked to a church.\n0. Back',
    conquistas_titulo: 'Achievements',
    conquista_falta: '{falta} more points for {nome}.\n0. Back',
    sms_conquista: 'New achievement: {nome}! {texto}',
    versiculo_rodape: '1.Listen 2.SMS 0.Back',
    versiculo_sms_enviado: 'Verse sent by SMS.\n1.Listen 0.Back',

    quiz_menu: 'Bible quiz\n1. Answer a question\n2. My score\n3. Play by phone call\n0. Back',
    quiz_sem_perguntas: 'You answered them all! Come back tomorrow for new questions.\n0. Back',
    quiz_certo: 'Correct! ({ref})\n1. Next\n0. Back',
    quiz_errado: 'Wrong. Answer: {resposta} ({ref})\n1. Next\n0. Back',
    quiz_pontos: 'You got {certas} of {total} questions right.\n0. Back',

    conta: 'My account\n1. Calls: {estado} (change)\n2. Language\n3. Unsubscribe\n4. Sermon summaries: {sms}\n0. Back',
    ligadas: 'on',
    desligadas: 'off',

    sms_boas_vindas:
      'Hello {nome}, welcome to Semente Universal! From today you receive the Word of God on your phone, by SMS and by call.',
    sms_como_usar:
      'Semente Universal: dial {codigo} for the Bible, the verse of the day and the quiz. Dial {voz} to listen by call. To stop: {codigo}, option 7 (Unsubscribe).',

    voz_boas_vindas: 'Semente Universal. The Word of God within your reach.',
    voz_menu:
      'Press 1 for the message of the week. Press 2 for the verse of the day. Press 3 to hear the Bible. Press 4 for the Bible quiz. Press 5 to stop receiving calls.',
    voz_repetir: 'To hear it again, press 1. To go back to the menu, press 0.',
    voz_tecla_errada: 'We did not understand your choice. Please try again.',
    voz_sem_conteudo: 'There is no new message yet. Please call again later.',
    voz_parar_chamadas:
      'Done. You will not receive more calls. Text messages will continue. To receive calls again, use the My account menu.',
    voz_despedida: 'Thank you for listening. God bless you.',
    voz_biblia_menu:
      'Press 1 to continue reading where you stopped. Press 2 for well known passages. Press 3 to choose the book and chapter. Press 4 for your reading points.',
    voz_conhecidas:
      'Press 1 for Psalm 23. Press 2 for John, chapter 3. Press 3 for Matthew, chapter 5. Press 4 for First Corinthians, chapter 13. Press 5 for Genesis, chapter 1.',
    voz_livro:
      'Enter the number of the book, from 1 to 66, followed by the hash key. For example: 19 for Psalms, 40 for Matthew, 43 for John.',
    voz_capitulo: 'Now enter the chapter number, followed by the hash key.',
    voz_biblia_seguinte: 'Press 1 to continue reading. Press 2 to repeat. Press 0 for the menu.',
    voz_cap_concluido: 'Chapter finished. You earned {ganho} points. You now have {pontos} points.',
    voz_cap_conquista: 'New achievement: {nome}. {texto}',
    voz_cap_pergunta: 'One question. Which of these words appears in the chapter you just heard? Press 1 for {a}. Press 2 for {b}. Press 3 for {c}.',
    voz_cap_resposta: 'The right answer is {resposta}.',
    voz_pontos: 'You have {pontos} points, from {capitulos} chapters read. You are in place {lugar} in the overall ranking.',
    voz_pontos_zero: 'You have no points yet. Each chapter read to the end is worth 0.2 points.',
    voz_biblia_sem_texto: 'We could not find that passage.',
    voz_biblia_indisponivel: 'The Bible is not yet available in {lingua} on this service, because the translators have not given permission yet.',
    voz_livro_indisponivel: 'This book is not yet available in {lingua}, because permission from the translators is missing. Available now: {livros}.',
    voz_capitulo_de: '{livro}, chapter {cap}.',
    voz_capitulo_versiculo: '{livro}, chapter {cap}, verse {vers}.',
    voz_versiculo_hoje: 'Verse of the day.',
    voz_quiz_pergunta: 'Question. {pergunta} Press 1 for {a}. Press 2 for {b}. Press 3 for {c}.',
    voz_quiz_certo: 'Correct! Well done.',
    voz_quiz_errado: 'That is not it.',
    voz_quiz_resposta: 'The right answer is {resposta}. It is in {ref}.',
    voz_quiz_seguinte: 'Press 1 for another question. Press 0 for the menu.',
    voz_quiz_fim: 'You have answered every question. Come back tomorrow for new ones.',
  },

  // ------------------------------------------- Sena (RASCUNHO - por rever por falante nativo)
  // Todos os ecras de USSD e o SMS. Os textos das chamadas (voz_...) ainda saem em portugues:
  // em sena e ndau devem ser gravados por um falante (npm run gerar-audio -- gravacao ...).
  sena: {
    membro_raiz: 'Semente Universal\n1. Kulemba munthu\n2. Anthu adalemba ine\n0. Menu ya munthu',
    reg_nome: 'Dzina la munthu:',
    reg_numero: 'Nambala ya munthu:',
    reg_feito: '{nome} alembwa. Takhuta!',
    reg_nome_invalido: 'Dzina nee ndadidi. Yeserani pontho.',
    reg_numero_invalido: 'Nambala nee ndadidi. Lembani 84xxxxxxx.',
    reg_ja_existe: 'Nambala iyi yalembwa kale.',
    meus_registos: 'Mwalemba anthu {total}, {activos} asatambira.{ultimos}',
    meus_registos_ultimos: '\nAkumalisa: {nomes}',

    menu: 'Semente Universal\n1. Bibliya\n2. Vesikulo ya lero\n3. Kubva Mafala a Mulungu\n4. Mabvunzo a Bibliya\n5. Cilongero\n6. Konta yanga',
    menu_sair: '7. Kubuluka',
    menu_voltar_receber: '7. Kutambira pontho',
    opcao_invalida: 'Nambala nee ndadidi.',
    voltar: '0. Kubwerera',
    mais: '9. Pinango',
    saiu: 'Mwabuluka mu Semente Universal. Mulungu akupaseni nkhombo.',
    voltou: 'Munatambira pontho Mafala a Mulungu. Takhuta!',
    chamada_a_caminho: 'Munacemerwa pa foni. Tawirani toera kubva.',
    erro: 'Pana cinentso. Yeserani pontho mu ndzidzi unango.',

    biblia_menu: 'Bibliya\n1. Kusaka mafala\n2. Kupitiriza kuleri\n3. Cibverano Cakale\n4. Cibverano Cipswa\n5. Mapontu\n0. Kubwerera',
    biblia_procurar: 'Lembani bukhu, kapitulu na vesikulo.\nEx: Lucas 2 10\n0. Kubwerera',
    biblia_nao_encontrei: 'Nee ndagumana "{texto}".\nEx: Lucas 2 10\n0. Kubwerera',
    biblia_sem_leitura: 'Nee mwatoma kuleri.',
    biblia_capitulo: '{livro} ali na makapitulu {caps}.\nLembani kapitulu:\n0. Kubwerera',
    biblia_rodape: '1.Mberi 2.SMS 3.Kubva 0.Bwerera',
    biblia_fim: 'Bibliya yamala.\n0. Kubwerera',
    biblia_sem_texto: 'Bibliya nkhabe pano.\n0. Kubwerera',
    biblia_sms_enviado: 'Yatumizwa na SMS: {ref}\n1.Mberi 3.Kubva 0.Bwerera',
    versiculo_rodape: '1.Kubva 2.SMS 0.Bwerera',
    versiculo_sms_enviado: 'Vesikulo yatumizwa na SMS.\n1.Kubva 0.Bwerera',

    quiz_menu: 'Mabvunzo a Bibliya\n1. Kutawira mbvunzo\n2. Mapontu anga\n3. Kusendzeka pa foni\n0. Kubwerera',
    quiz_sem_perguntas: 'Mwatawira onsene! Bwererani mangwana.\n0. Kubwerera',
    quiz_certo: 'Ndimomwene! ({ref})\n1. Unango\n0. Kubwerera',
    quiz_errado: 'Nee ndi tenepo. Ntawiro: {resposta} ({ref})\n1. Unango\n0. Kubwerera',
    quiz_pontos: 'Mwakwanisa {certas} pa mabvunzo {total}.\n0. Kubwerera',

    conta: 'Konta yanga\n1. Kucemerwa: {estado} (kucinja)\n2. Cilongero\n3. Kubuluka\n0. Kubwerera',
    ligadas: 'inde',
    desligadas: 'nkhabe',

    sms_boas_vindas:
      'Moni {nome}, takutambirani mu Semente Universal. Munatambira Mafala a Mulungu pa foni yanu. Toera kubuluka, lembani {codigo} mbamusankhula 7.',
    // Menu falado das chamadas: rascunho traduzido pelo Claude, POR REVER por um falante nativo
    voz_boas_vindas: 'Semente Universal. Mafala a Mulungu pafupi na imwe.',
    voz_menu: 'Kanikizani 1 kuti mubve mphangwa za sumana. Kanikizani 2 kuti mubve vesi ya lero. Kanikizani 3 kuti mubve Bibliya. Kanikizani 4 kuti mupite ku mbvundzo za Bibliya. Kanikizani 5 kuti mulekese kuchemerwa.',
    voz_repetir: 'Kuti mubve pontho, kanikizani 1. Kuti mubwerere ku menu, kanikizani 0.',
    voz_tecla_errada: 'Nkhabe kubvesesa pidasankhula imwe tayu. Yesani pontho.',
    voz_sem_conteudo: 'Nkhabe mphangwa ipswa tayu. Chemerani pontho pambuyo.',
    voz_parar_chamadas: 'Pyamala. Nkhabe kuchemerwa pontho tayu. Mphangwa zakulembwa zinapitiriza kubwera. Kuti mutambire pontho, phatisani basa menu ya Minha conta.',
    voz_despedida: 'Tatenda thangwi ya kubvesera. Mulungu akudalitseni.',
    voz_biblia_menu: 'Kanikizani 1 kuti mupitirize kuwerenga pomwe mudamalira. Kanikizani 2 kuti mubve mafala akudziwika. Kanikizani 3 kuti musankhule bukhu na kapitulu. Kanikizani 4 kuti mubve mapontu anu a kuwerenga.',
    voz_conhecidas: 'Kanikizani 1 kuti mubve Salmo 23. Kanikizani 2 kuti mubve Juwau, kapitulu 3. Kanikizani 3 kuti mubve Mateyu, kapitulu 5. Kanikizani 4 kuti mubve tsamba yakutoma kwa Akorinto, kapitulu 13. Kanikizani 5 kuti mubve Genesi, kapitulu 1.',
    voz_livro: 'Kanikizani nambala ya bukhu, kutomera 1 mpaka 66, buluka penepo kanikizani cardinal. Mwakulandanisa: 19 kuti mubve Masalmo, 40 kuti mubve Mateyu, 43 kuti mubve Juwau.',
    voz_capitulo: 'Sapano kanikizani nambala ya kapitulu, buluka penepo kanikizani cardinal.',
    voz_biblia_seguinte: 'Kanikizani 1 kuti mupitirize kuwerenga. Kanikizani 2 kuti mubve pontho. Kanikizani 0 kuti mubwerere ku menu.',
    voz_cap_concluido: 'Kapitulu yamala. Mwatambira mapontu {ganho}. Sapano muna mapontu {pontos}.',
    voz_cap_conquista: 'Mphoto ipswa: {nome}. {texto}',
    voz_cap_pergunta: 'Mbvundzo ibodzi. Fala ipi mwa mafala aya idabveka mu kapitulu yomwe mwamala kubva? Kanikizani 1 kuti musankhule {a}. Kanikizani 2 kuti musankhule {b}. Kanikizani 3 kuti musankhule {c}.',
    voz_cap_resposta: 'Ntawiro wacadidi ndi {resposta}.',
    voz_pontos: 'Muna mapontu {pontos}, a makapitulu {capitulos} yomwe mudawerenga. Muli pa mbuto ya {lugar} pakati pa onsene.',
    voz_pontos_zero: 'Nkhabe kukhala na mapontu tayu. Kapitulu iliyonse yakuwerengwa mpaka kumala isapasa mapontu 0,2.',
    voz_biblia_sem_texto: 'Nkhabe kugumana mafala amwewa tayu.',
    voz_capitulo_de: '{livro}, kapitulu {cap}.',
    voz_capitulo_versiculo: '{livro}, kapitulu {cap}, vesi {vers}.',
    voz_versiculo_hoje: 'Vesi ya lero.',
    voz_quiz_pergunta: 'Mbvundzo. {pergunta} Kanikizani 1 kuti musankhule {a}. Kanikizani 2 kuti musankhule {b}. Kanikizani 3 kuti musankhule {c}.',
    voz_quiz_certo: 'Ndi cadidi! Mwacita pyadidi.',
    voz_quiz_errado: 'Si ineyo tayu.',
    voz_quiz_resposta: 'Ntawiro wacadidi ndi {resposta}. Isagumanika mu {ref}.',
    voz_quiz_seguinte: 'Kanikizani 1 kuti mubve mbvundzo inango. Kanikizani 0 kuti mubwerere ku menu.',
    voz_quiz_fim: 'Mwatawira mibvundzo yonsene. Bwerani pontho mangwana kuti mugumane mibvundzo ipswa.',
    // Menu falado das chamadas: avisos de quando a Biblia falta neste idioma (rascunho do Claude, POR REVER)
    biblia_indisponivel: 'Bibliya mbidzati kugumanika mu {lingua} pa utumiki uno: wale adaithandauzira mbadzati kutawirisa. Mamenu na mameseji asaphata basa.\n0. Kubwerera',
    biblia_livro_indisponivel: 'Bukhu ino mbidzati kugumanika mu {lingua}: athandauziri mbadzati kutawirisa.\nMabukhu anagumanika tsapano: {livros}.\n0. Kubwerera',
    voz_biblia_indisponivel: 'Bibliya mbidzati kugumanika mu {lingua} pa utumiki uno, thangwi wale adaithandauzira mbadzati kutawirisa.',
    voz_livro_indisponivel: 'Bukhu ino mbidzati kugumanika mu {lingua}, thangwi athandauziri mbadzati kutawirisa. Mabukhu anagumanika tsapano: {livros}.',
  },

  // ------------------------------------------- Ndau (RASCUNHO - por rever por falante nativo)
  ndau: {
    membro_raiz: 'Semente Universal\n1. Kunyora munhu\n2. Vandakanyora\n0. Menu yomunhu',
    reg_nome: 'Zina romunhu:',
    reg_numero: 'Nhamba yomunhu:',
    reg_feito: '{nome} wanyorwa. Ndaboonga!',
    reg_nome_invalido: 'Zina arizi kunaka. Ejanizve.',
    reg_numero_invalido: 'Nhamba aizi kunaka. Nyorai 84xxxxxxx.',
    reg_ja_existe: 'Nhamba iyi yakatonyorwa.',
    meus_registos: 'Makanyora vanhu {total}, {activos} vanoashira.{ultimos}',
    meus_registos_ultimos: '\nVokupejisira: {nomes}',

    menu: 'Semente Universal\n1. Bhaibheri\n2. Ndima yanyamashi\n3. Kuzwa Izwi raMwari\n4. Mibvunjo yeBhaibheri\n5. Ndimi\n6. Konta yangu',
    menu_sair: '7. Kubuda',
    menu_voltar_receber: '7. Kuashirazve',
    opcao_invalida: 'Nhamba aizi kunaka.',
    voltar: '0. Kuhwirira',
    mais: '9. Zvimweni',
    saiu: 'Mabuda muSemente Universal. Mwari ngaamukomborere.',
    voltou: 'Munoashirazve Izwi raMwari. Ndaboonga!',
    chamada_a_caminho: 'Munozofonerwa. Pingurai foni kuti muzwe.',
    erro: 'Pane chineso. Ejanizve ngesure.',

    biblia_menu: 'Bhaibheri\n1. Kutsvaka ndima\n2. Kuenderera mberi\n3. Chitenderano Chekare\n4. Chitenderano Chipsa\n5. Mapoindi\n0. Kuhwirira',
    biblia_procurar: 'Nyorai bhuku, chitsauko nendima.\nEx: Joao 3 16\n0. Kuhwirira',
    biblia_nao_encontrei: 'Andizi kuona "{texto}".\nEx: Joao 3 16\n0. Kuhwirira',
    biblia_sem_leitura: 'Amuzi kutanga kuerenga.',
    biblia_capitulo: '{livro} rine zvitsauko {caps}.\nNyorai chitsauko:\n0. Kuhwirira',
    biblia_rodape: '1.Mberi 2.SMS 3.Kuzwa 0.Hwirira',
    biblia_fim: 'Bhaibheri rapera.\n0. Kuhwirira',
    biblia_sem_texto: 'Bhaibheri arisati raiswa.\n0. Kuhwirira',
    biblia_sms_enviado: 'Yatumirwa ngeSMS: {ref}\n1.Mberi 3.Kuzwa 0.Hwirira',
    versiculo_rodape: '1.Kuzwa 2.SMS 0.Hwirira',
    versiculo_sms_enviado: 'Ndima yatumirwa ngeSMS.\n1.Kuzwa 0.Hwirira',

    quiz_menu: 'Mibvunjo yeBhaibheri\n1. Kupingura mubvunjo\n2. Mapoindi angu\n3. Kutamba ngefoni\n0. Kuhwirira',
    quiz_sem_perguntas: 'Mapingura yeshe! Hwirirai mangwani.\n0. Kuhwirira',
    quiz_certo: 'Ndizvo! ({ref})\n1. Umweni\n0. Kuhwirira',
    quiz_errado: 'Andizvopi. Mupinguro: {resposta} ({ref})\n1. Umweni\n0. Kuhwirira',
    quiz_pontos: 'Mapingura zvakanaka {certas} pamibvunjo {total}.\n0. Kuhwirira',

    conta: 'Konta yangu\n1. Kufonerwa: {estado} (kuchinja)\n2. Ndimi\n3. Kubuda\n0. Kuhwirira',
    ligadas: 'hongu',
    desligadas: 'haiwa',

    sms_boas_vindas:
      'Mhoroi {nome}, mwaashirwa muSemente Universal. Munozoashira Izwi raMwari pafoni yenyu. Kuti mubude, nyorai {codigo} mwosana 7.',
    // Menu falado das chamadas: rascunho traduzido pelo Claude, POR REVER por um falante nativo
    voz_boas_vindas: 'Semente Universal. Izwi raMwari riri pedo nemwi.',
    voz_menu: 'Dzvanyai 1 kuti muzwe shoko re vhiki ino. Dzvanyai 2 kuti muzwe vhesi ya nyamashi. Dzvanyai 3 kuti muzwe Bhaibheri. Dzvanyai 4 kuti mupinde mumuedzo we Bhaibheri. Dzvanyai 5 kuti murege kufonerwa.',
    voz_repetir: 'Kuti muzwe zve, dzvanyai 1. Kuti mudzokere kumenu, dzvanyai 0.',
    voz_tecla_errada: 'Hatina kuzwisisa zvamasarudza. Edzai zve.',
    voz_sem_conteudo: 'Hakusati kwava neshoko ritsva. Fonai zve pashure.',
    voz_parar_chamadas: 'Zvaitwa. Hamuci zofonerwi zve. Mameseji akanyorwa anoenderera mberi. Kuti mutange zve kufonerwa, shandisai menu ye Minha conta.',
    voz_despedida: 'Ndatenda nekuzwa. Mwari ngaakuropafadzei.',
    voz_biblia_menu: 'Dzvanyai 1 kuti muenderere kuverenga pamakamira. Dzvanyai 2 kuti muzwe ndima dzinozikanwa. Dzvanyai 3 kuti musarudze bhuku ne citsauko. Dzvanyai 4 kuti muzwe mapoinzi enyu ekuverenga.',
    voz_conhecidas: 'Dzvanyai 1 kuti muzwe Pisarema 23. Dzvanyai 2 kuti muzwe Johane, citsauko 3. Dzvanyai 3 kuti muzwe Mateo, citsauko 5. Dzvanyai 4 kuti muzwe tsamba yekutanga kuvaKorinte, citsauko 13. Dzvanyai 5 kuti muzwe Genesi, citsauko 1.',
    voz_livro: 'Dzvanyai nhamba ye bhuku, kubva pa 1 kusvika pa 66, mozodzvanya cardinal. Somuenzaniso: 19 ye Mapisarema, 40 ye Mateo, 43 ye Johane.',
    voz_capitulo: 'Zvino dzvanyai nhamba ye citsauko, mozodzvanya cardinal.',
    voz_biblia_seguinte: 'Dzvanyai 1 kuti muenderere kuverenga. Dzvanyai 2 kuti muzwe zve. Dzvanyai 0 kuti mudzokere kumenu.',
    voz_cap_concluido: 'Citsauko capera. Mawana mapoinzi {ganho}. Zvino mune mapoinzi {pontos}.',
    voz_cap_conquista: 'Cibudiriro citsva: {nome}. {texto}',
    voz_cap_pergunta: 'Mubvunzo umwe. Nderipi izwi pane aya rinowanika mucitsauko camapedza kuzwa? Dzvanyai 1 pa {a}. Dzvanyai 2 pa {b}. Dzvanyai 3 pa {c}.',
    voz_cap_resposta: 'Mupinduro wakarurama ndi {resposta}.',
    voz_pontos: 'Mune mapoinzi {pontos}, ezvitsauko {capitulos} zvamakaverenga. Muri panzvimbo ya {lugar} pandandanda ya vese.',
    voz_pontos_zero: 'Hamusati mava nemapoinzi. Citsauko cimwe nocimwe camunoverenga kusvika kumugumo cinopa mapoinzi 0,2.',
    voz_biblia_sem_texto: 'Hatina kuwana ndima iyoyo.',
    voz_capitulo_de: '{livro}, citsauko {cap}.',
    voz_capitulo_versiculo: '{livro}, citsauko {cap}, vhesi {vers}.',
    voz_versiculo_hoje: 'Vhesi ya nyamashi.',
    voz_quiz_pergunta: 'Mubvunzo. {pergunta} Dzvanyai 1 pa {a}. Dzvanyai 2 pa {b}. Dzvanyai 3 pa {c}.',
    voz_quiz_certo: 'Ndizvo! Makaita zvakanaka.',
    voz_quiz_errado: 'Hazvisi izvo.',
    voz_quiz_resposta: 'Mupinduro wakarurama ndi {resposta}. Unowanika mu {ref}.',
    voz_quiz_seguinte: 'Dzvanyai 1 kuti muwane umwe mubvunzo. Dzvanyai 0 kuti mudzokere kumenu.',
    voz_quiz_fim: 'Mapindura mibvunzo yese. Dzokai mangwana kuti muwane miedzo mitsva.',
    // Menu falado das chamadas: avisos de quando a Biblia falta neste idioma (rascunho do Claude, POR REVER)
    biblia_indisponivel: 'Bhaibheri harisati riripo ngo {lingua} pa servisi ino: hakusati kune mvumo ya avo vakarishandura. Mamenu no mashoko anoshanda.\n0. Dzokera',
    biblia_livro_indisponivel: 'Bhuku iri harisati riripo ngo {lingua}: hakusati kune mvumo ya vashanduri.\nMabhuku ari kutowanika: {livros}.\n0. Dzokera',
    voz_biblia_indisponivel: 'Bhaibheri harisati riripo ngo {lingua} pa servisi ino, ngokuti hakusati kune mvumo ya avo vakarishandura.',
    voz_livro_indisponivel: 'Bhuku iri harisati riripo ngo {lingua}, ngokuti hakusati kune mvumo ya vashanduri. Mabhuku ari kutowanika: {livros}.',
  },
};

// Frases que sao iguais para todos, porque servem para ESCOLHER o idioma
const ESCOLHER_IDIOMA = 'Semente Universal\n1. Portugues\n2. English\n3. Cisena\n4. Cindau';
// Cada frase e dita na sua propria lingua (e com a voz dessa lingua).
// As de sena e ndau sao rascunhos: POR REVER por um falante nativo, ou substituir por gravacao.
const VOZ_ESCOLHER_IDIOMA = {
  pt: 'Para português, marque 1.',
  en: 'For English, press 2.',
  sena: 'Kwa Cisena, kanikizani 3.',
  ndau: 'KuChindau, dzvanyai 4.',
};

function mostrarRascunhos() {
  return process.env.MOSTRAR_RASCUNHOS === 'true';
}

// Em que idioma existe (e pode ser mostrado) o texto desta chave
function idiomaDoTexto(idioma, chave) {
  const existe = textos[idioma] && textos[idioma][chave] !== undefined;
  const autorizado = REVISTO[idioma] || mostrarRascunhos();
  return existe && autorizado ? idioma : 'pt';
}

// t('en', 'reg_feito', { nome: 'Maria' }) -> "Maria registered. Thank you!"
function t(idioma, chave, valores = {}) {
  const texto = textos[idiomaDoTexto(idioma, chave)][chave];
  if (texto === undefined) throw new Error(`Texto em falta: ${chave}`);
  return texto.replace(/\{(\w+)\}/g, (tudo, nome) => (valores[nome] === undefined ? '' : String(valores[nome])));
}

module.exports = { IDIOMAS, NOMES_IDIOMA, REVISTO, ESCOLHER_IDIOMA, VOZ_ESCOLHER_IDIOMA, textos, t, idiomaDoTexto };
