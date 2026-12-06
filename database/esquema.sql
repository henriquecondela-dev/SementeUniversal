-- Semente Universal - esquema da base de dados
-- Correr com: mysql -u root -p < database/esquema.sql
-- Quem ja tinha a base de dados da v0.1 corre antes: database/migracao-002-audio.sql

CREATE DATABASE IF NOT EXISTS semente_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE semente_db;

-- Igrejas: as contas que entram no painel web (/admin) com telefone e senha.
-- Criam-se com: npm run criar-igreja -- "Nome" 841234567 a-senha
CREATE TABLE IF NOT EXISTS igrejas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,     -- formato +258841234567
  senha VARCHAR(200) NOT NULL,              -- cifrada, nunca em claro
  super TINYINT(1) NOT NULL DEFAULT 0,      -- 1 = conta da equipa Semente: gere as contas das igrejas
  activo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Admins ("membros" na base de dados): os unicos que podem registar contactos pelo USSD
CREATE TABLE IF NOT EXISTS membros (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,     -- formato +258841234567
  igreja_id INT NULL,                       -- igreja que criou este admin; NULL = sem igreja (so o super admin o ve)
  activo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Pessoas que usam o servico: registadas por um membro ou que marcaram o codigo sozinhas
CREATE TABLE IF NOT EXISTS contactos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,
  registado_por INT NULL,                                   -- NULL = a pessoa entrou sozinha
  origem ENUM('membro', 'proprio') NOT NULL DEFAULT 'membro',
  idioma ENUM('pt', 'en', 'sena', 'ndau') NULL,             -- NULL = ainda nao escolheu
  aceita_chamadas TINYINT(1) NOT NULL DEFAULT 1,            -- 0 = so SMS
  aceita_resumos TINYINT(1) NOT NULL DEFAULT 1,                 -- 0 = nao quer os resumos da pregacao (SMS e chamada); recebe o resto
  estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  saiu_em DATETIME NULL,
  FOREIGN KEY (registado_por) REFERENCES membros (id)
);

-- Cada SMS enviado
CREATE TABLE IF NOT EXISTS sms_enviados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contacto_id INT NOT NULL,
  mensagem VARCHAR(480) NOT NULL,
  tipo ENUM('boas_vindas', 'broadcast', 'biblia', 'versiculo', 'resumo', 'palavra') NOT NULL,  -- broadcast = aviso da igreja; resumo = resumo da pregacao; palavra = Palavra do dia
  estado ENUM('enviado', 'falhou') NOT NULL,
  enviado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contacto_id) REFERENCES contactos (id)
);

-- Gravacoes para as chamadas (os ficheiros ficam em public/audios).
-- O mesmo conteudo tem a mesma chave em todos os idiomas, ex.: 'fixo-menu', 'biblia-JOH-3-1'.
CREATE TABLE IF NOT EXISTS audios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(150) NOT NULL,
  ficheiro VARCHAR(255) NOT NULL,
  chave VARCHAR(80) NULL,
  idioma ENUM('pt', 'en', 'sena', 'ndau') NOT NULL DEFAULT 'pt',
  tipo ENUM('fixo', 'pregacao', 'versiculo', 'biblia', 'quiz', 'cantico', 'outro') NOT NULL DEFAULT 'outro',
  igreja_id INT NULL,                         -- igreja que carregou a gravacao; NULL = da equipa
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY chave_idioma (chave, idioma)
);

-- Cada chamada e o seu resultado. "destino" diz o que tocar quando a pessoa atende:
-- 'menu', 'audio:5', 'resumo', 'versiculo', 'quiz', 'biblia', 'biblia:JOH:3:16'
CREATE TABLE IF NOT EXISTS chamadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contacto_id INT NOT NULL,
  audio_id INT NULL,
  agendada_id INT NULL,                       -- chamada agendada (campanha) que pediu esta chamada
  origem ENUM('campanha', 'pedido', 'recebida') NOT NULL DEFAULT 'campanha',
  destino VARCHAR(80) NULL,
  sessao_at VARCHAR(100) NULL UNIQUE,         -- sessionId devolvido pela Africa's Talking
  estado ENUM('pedida', 'falhou', 'atendida', 'nao_atendida') NOT NULL DEFAULT 'pedida',
  duracao_seg INT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contacto_id) REFERENCES contactos (id),
  FOREIGN KEY (audio_id) REFERENCES audios (id)
);

-- Texto da Biblia, um versiculo por linha (carregado por scripts/importar-biblia.js)
CREATE TABLE IF NOT EXISTS biblia_versiculos (
  idioma ENUM('pt', 'en', 'sena', 'ndau') NOT NULL,
  livro CHAR(3) NOT NULL,                     -- codigo do livro: GEN, PSA, JOH...
  capitulo SMALLINT NOT NULL,
  versiculo SMALLINT NOT NULL,
  texto TEXT NOT NULL,
  PRIMARY KEY (idioma, livro, capitulo, versiculo)
);

-- Onde cada pessoa ficou na leitura (para "Continuar leitura")
CREATE TABLE IF NOT EXISTS leituras (
  contacto_id INT PRIMARY KEY,
  livro CHAR(3) NOT NULL,
  capitulo SMALLINT NOT NULL,
  versiculo SMALLINT NOT NULL,
  actualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contacto_id) REFERENCES contactos (id)
);

-- Perguntas do desafio biblico. So as aprovadas chegam as pessoas.
CREATE TABLE IF NOT EXISTS quiz_perguntas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  idioma ENUM('pt', 'en', 'sena', 'ndau') NOT NULL DEFAULT 'pt',
  pergunta VARCHAR(110) NOT NULL,
  opcao_a VARCHAR(20) NOT NULL,
  opcao_b VARCHAR(20) NOT NULL,
  opcao_c VARCHAR(20) NOT NULL,
  certa TINYINT NOT NULL,                     -- 1, 2 ou 3
  referencia VARCHAR(40) NOT NULL,            -- ex.: Genesis 6:14
  estado ENUM('rascunho', 'aprovado') NOT NULL DEFAULT 'rascunho',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quiz_respostas (
  contacto_id INT NOT NULL,
  pergunta_id INT NOT NULL,
  escolha TINYINT NOT NULL,
  certa TINYINT(1) NOT NULL,
  respondido_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (contacto_id, pergunta_id),
  FOREIGN KEY (contacto_id) REFERENCES contactos (id),
  FOREIGN KEY (pergunta_id) REFERENCES quiz_perguntas (id)
);

-- Conteudos escritos ou gerados (resumo do culto, reflexao do versiculo do dia).
-- Nascem como rascunho e so sao usados depois de uma pessoa aprovar.
CREATE TABLE IF NOT EXISTS conteudos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('resumo', 'versiculo') NOT NULL,
  idioma ENUM('pt', 'en', 'sena', 'ndau') NOT NULL DEFAULT 'pt',
  dia DATE NOT NULL,
  referencia VARCHAR(40) NULL,                -- versiculo do dia: ex. "Joao 3 16"
  sms VARCHAR(600) NULL,                      -- mais de 160 caracteres sai em varios SMS numerados
  guiao TEXT NULL,                            -- texto para ser lido em voz alta
  estado ENUM('rascunho', 'aprovado') NOT NULL DEFAULT 'rascunho',
  igreja_id INT NULL,                         -- igreja que escreveu o resumo; NULL = da equipa
  origem_id INT NULL,                         -- traducao: id do resumo de onde veio
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Chamadas agendadas pelo painel: quem recebe (NULL = todos), o que ouve e quando
CREATE TABLE IF NOT EXISTS chamadas_agendadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quando DATETIME NOT NULL,
  destino VARCHAR(80) NOT NULL DEFAULT 'menu',   -- menu, versiculo, resumo, quiz, biblia, audio:ID ou resumo:ID
  contacto_ids TEXT NULL,                        -- lista JSON de ids; NULL = todos os que aceitam chamadas
  igreja_id INT NULL,                            -- igreja que agendou; NULL = super admin
  repetir VARCHAR(10) NOT NULL DEFAULT 'nunca',  -- nunca, diario ou semanal
  estado ENUM('pendente', 'feita', 'cancelada') NOT NULL DEFAULT 'pendente',
  total INT NULL,                                -- quantas chamadas foram pedidas
  segunda_em DATETIME NULL,                      -- quando se liga outra vez a quem nao atendeu
  segunda_feita TINYINT(1) NOT NULL DEFAULT 0,
  segundas INT NULL,                             -- quantas segundas chamadas foram pedidas
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Incentivo a leitura da Biblia: capitulos concluidos (0,2 pontos cada, uma vez por pessoa),
-- progresso do capitulo em curso, respostas as perguntas e conquistas desbloqueadas
CREATE TABLE IF NOT EXISTS capitulos_lidos (
  contacto_id INT NOT NULL,
  livro CHAR(3) NOT NULL,
  capitulo SMALLINT NOT NULL,
  modalidade VARCHAR(10) NOT NULL DEFAULT 'ussd',
  decimos TINYINT NOT NULL DEFAULT 2,
  lido_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (contacto_id, livro, capitulo),
  KEY capitulos_lidos_quando (lido_em)
);

CREATE TABLE IF NOT EXISTS leitura_progresso (
  contacto_id INT PRIMARY KEY,
  livro CHAR(3) NOT NULL,
  capitulo SMALLINT NOT NULL,
  ate_vers SMALLINT NOT NULL,
  actualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leitura_respostas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contacto_id INT NOT NULL,
  livro CHAR(3) NOT NULL,
  capitulo SMALLINT NOT NULL,
  pergunta VARCHAR(255) NOT NULL,
  resposta VARCHAR(120) NOT NULL,
  certa TINYINT(1) NOT NULL,
  respondida_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY leitura_respostas_contacto (contacto_id)
);

CREATE TABLE IF NOT EXISTS conquistas (
  contacto_id INT NOT NULL,
  pontos SMALLINT NOT NULL,
  desbloqueada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (contacto_id, pontos)
);
