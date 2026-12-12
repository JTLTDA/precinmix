-- PrecinMix — estrutura do banco (Cloudflare D1)
-- Rodar com: npx wrangler d1 execute precinmix-db --remote --file=worker/schema.sql

CREATE TABLE IF NOT EXISTS usuarios (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE,
  senha   TEXT NOT NULL,          -- salt:hash (SHA-256), nunca a senha em si
  email   TEXT UNIQUE,            -- opcional, so para recuperar senha
  criado  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessoes (
  token      TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL,
  criado     TEXT NOT NULL,
  expira     TEXT NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS buscas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL,
  termo      TEXT NOT NULL,
  criado     TEXT NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS favoritos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL,
  loja       TEXT NOT NULL,
  produto_id TEXT NOT NULL,
  titulo     TEXT,
  preco      REAL,
  imagem     TEXT,
  url        TEXT,
  criado     TEXT NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  UNIQUE (usuario_id, loja, produto_id)
);

CREATE INDEX IF NOT EXISTS idx_sessoes_token ON sessoes(token);
CREATE INDEX IF NOT EXISTS idx_fav_user      ON favoritos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_buscas_user   ON buscas(usuario_id, criado DESC);
