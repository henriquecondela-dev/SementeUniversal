-- Membros de teste. Correr DEPOIS do esquema.sql.
-- Troca os numeros pelos que vais usar no simulador da Africa's Talking.
USE semente_db;

INSERT IGNORE INTO membros (nome, telefone) VALUES
  ('Joao Teste', '+258841000001'),
  ('Ana Teste', '+258851000002');
