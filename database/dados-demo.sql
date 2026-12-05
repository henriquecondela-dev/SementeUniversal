-- Conteudos para a demo: perguntas do desafio biblico ja aprovadas.
-- Correr DEPOIS do esquema.sql. Pode correr-se varias vezes (nao duplica).
-- As perguntas guardam-se COM acentos (para a voz dizer bem); no USSD os acentos sao tirados.
USE semente_db;

INSERT INTO quiz_perguntas (id, idioma, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia, estado) VALUES
  (1, 'pt', 'Quem construiu a arca?', 'Moisés', 'Noé', 'Abraão', 2, 'Génesis 6:14', 'aprovado'),
  (2, 'pt', 'Em que cidade nasceu Jesus?', 'Nazaré', 'Jerusalém', 'Belém', 3, 'Mateus 2:1', 'aprovado'),
  (3, 'pt', 'Quem venceu o gigante Golias?', 'David', 'Saul', 'Sansão', 1, '1 Samuel 17:50', 'aprovado'),
  (4, 'pt', 'Quantos discípulos escolheu Jesus?', 'Sete', 'Dez', 'Doze', 3, 'Marcos 3:14', 'aprovado'),
  (5, 'pt', 'Quem foi lançado na cova dos leões?', 'Daniel', 'Jonas', 'José', 1, 'Daniel 6:16', 'aprovado'),
  (6, 'pt', 'Qual é o primeiro livro da Bíblia?', 'Êxodo', 'Génesis', 'Salmos', 2, 'Génesis 1:1', 'aprovado'),
  (7, 'pt', 'Quem esteve três dias no ventre de um grande peixe?', 'Pedro', 'Elias', 'Jonas', 3, 'Jonas 1:17', 'aprovado'),
  (8, 'pt', 'Quem recebeu os dez mandamentos no monte Sinai?', 'Moisés', 'Josué', 'Arão', 1, 'Êxodo 20:1', 'aprovado'),
  (101, 'en', 'Who built the ark?', 'Moses', 'Noah', 'Abraham', 2, 'Genesis 6:14', 'aprovado'),
  (102, 'en', 'In which town was Jesus born?', 'Nazareth', 'Jerusalem', 'Bethlehem', 3, 'Matthew 2:1', 'aprovado'),
  (103, 'en', 'Who defeated the giant Goliath?', 'David', 'Saul', 'Samson', 1, '1 Samuel 17:50', 'aprovado'),
  (104, 'en', 'Who was thrown into the lions'' den?', 'Daniel', 'Jonah', 'Joseph', 1, 'Daniel 6:16', 'aprovado')
ON DUPLICATE KEY UPDATE
  pergunta = VALUES(pergunta), opcao_a = VALUES(opcao_a), opcao_b = VALUES(opcao_b), opcao_c = VALUES(opcao_c),
  certa = VALUES(certa), referencia = VALUES(referencia);
