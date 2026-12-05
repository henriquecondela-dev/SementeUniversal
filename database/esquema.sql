-- Semente Universal - esquema da base de dados (MVP)
-- Correr com: mysql -u root -p < database/esquema.sql

CREATE DATABASE IF NOT EXISTS semente_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE semente_db;

-- Membros da igreja: os unicos que podem registar contactos pelo USSD
CREATE TABLE IF NOT EXISTS membros (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,     -- formato +258841234567
  activo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Pessoas evangelizadas: recebem SMS e chamadas enquanto estiverem activas
CREATE TABLE IF NOT EXISTS contactos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,
  registado_por INT NOT NULL,
  estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  saiu_em DATETIME NULL,
  FOREIGN KEY (registado_por) REFERENCES membros (id)
);

-- Cada SMS enviado (boas-vindas ou broadcast)
CREATE TABLE IF NOT EXISTS sms_enviados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contacto_id INT NOT NULL,
  mensagem VARCHAR(480) NOT NULL,
  tipo ENUM('boas_vindas', 'broadcast') NOT NULL,
  estado ENUM('enviado', 'falhou') NOT NULL,
  enviado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contacto_id) REFERENCES contactos (id)
);

-- Gravacoes para as chamadas (os ficheiros ficam em public/audios)
CREATE TABLE IF NOT EXISTS audios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(150) NOT NULL,
  ficheiro VARCHAR(255) NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Cada chamada feita e o seu resultado
CREATE TABLE IF NOT EXISTS chamadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contacto_id INT NOT NULL,
  audio_id INT NOT NULL,
  sessao_at VARCHAR(100) NULL UNIQUE,         -- sessionId devolvido pela Africa's Talking
  estado ENUM('pedida', 'falhou', 'atendida', 'nao_atendida') NOT NULL DEFAULT 'pedida',
  duracao_seg INT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contacto_id) REFERENCES contactos (id),
  FOREIGN KEY (audio_id) REFERENCES audios (id)
);

-- Pedidos de oracao feitos pelo USSD: a equipa liga de volta
CREATE TABLE IF NOT EXISTS pedidos_oracao (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL,
  estado ENUM('novo', 'atendido') NOT NULL DEFAULT 'novo',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
