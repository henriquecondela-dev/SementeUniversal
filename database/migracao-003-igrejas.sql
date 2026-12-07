-- Igrejas: as contas que entram no painel web (/admin) com numero de telefone e senha.
-- A senha fica cifrada (scrypt). As contas criam-se com: npm run criar-igreja -- "Nome" 841234567 a-senha
CREATE TABLE IF NOT EXISTS igrejas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,     -- formato +258841234567
  senha VARCHAR(200) NOT NULL,              -- cifrada, nunca em claro
  super TINYINT(1) NOT NULL DEFAULT 0,      -- 1 = conta da equipa Semente: gere as contas das igrejas
  activo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Cada admin (tabela membros) pertence a igreja que o criou. As pessoas que ele regista
-- sao dessa igreja: o painel de cada igreja so mostra os seus registos (o super admin ve tudo).
ALTER TABLE membros ADD COLUMN igreja_id INT NULL;
