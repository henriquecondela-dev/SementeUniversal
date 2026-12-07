-- Migracao da v0.1 para a versao com Biblia, quiz e audio.
-- So para quem JA tinha a base de dados criada. Correr UMA vez e depois o esquema.sql
-- (que cria as tabelas novas). Numa base de dados nova basta o esquema.sql.
-- Uma alteracao por comando: o TiDB nao aceita "AFTER" de uma coluna criada no mesmo comando.
USE semente_db;

ALTER TABLE contactos MODIFY registado_por INT NULL;
ALTER TABLE contactos ADD origem ENUM('membro', 'proprio') NOT NULL DEFAULT 'membro' AFTER registado_por;
ALTER TABLE contactos ADD idioma ENUM('pt', 'en', 'sena', 'ndau') NULL AFTER origem;
ALTER TABLE contactos ADD aceita_chamadas TINYINT(1) NOT NULL DEFAULT 1 AFTER idioma;

ALTER TABLE sms_enviados MODIFY tipo ENUM('boas_vindas', 'broadcast', 'biblia', 'versiculo') NOT NULL;

ALTER TABLE audios ADD chave VARCHAR(80) NULL AFTER ficheiro;
ALTER TABLE audios ADD idioma ENUM('pt', 'en', 'sena', 'ndau') NOT NULL DEFAULT 'pt' AFTER chave;
ALTER TABLE audios ADD tipo ENUM('fixo', 'pregacao', 'versiculo', 'biblia', 'quiz', 'cantico', 'outro') NOT NULL DEFAULT 'outro' AFTER idioma;
ALTER TABLE audios ADD UNIQUE KEY chave_idioma (chave, idioma);

ALTER TABLE chamadas MODIFY audio_id INT NULL;
ALTER TABLE chamadas ADD origem ENUM('campanha', 'pedido', 'recebida') NOT NULL DEFAULT 'campanha' AFTER audio_id;
ALTER TABLE chamadas ADD destino VARCHAR(80) NULL AFTER origem;

-- As chamadas antigas tocavam sempre um audio
UPDATE chamadas SET destino = CONCAT('audio:', audio_id) WHERE destino IS NULL AND audio_id IS NOT NULL;
