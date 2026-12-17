CREATE TABLE IF NOT EXISTS agenda (
  slug          TEXT PRIMARY KEY,
  tipo          TEXT NOT NULL,               -- imagem (1 ou mais slides) | reel | reel_teste
  quando        TEXT NOT NULL,               -- horário de publicar, ISO em UTC
  legenda       TEXT NOT NULL,
  midias        TEXT NOT NULL,               -- JSON: chaves do KV, na ordem dos slides
  origem        TEXT NOT NULL,               -- endereço público do Worker, de onde a Meta baixa a mídia
  colab         TEXT NOT NULL DEFAULT '[]',  -- JSON: perfis convidados para collab
  teste         INTEGER NOT NULL DEFAULT 0,  -- 1 = ensaio: faz tudo menos publicar
  estado        TEXT NOT NULL,
  -- aguardando → fila → filhos → pronto → publicando → publicado → espelhado
  -- ensaio_ok · erro · cancelado
  filhos        TEXT,
  container_id  TEXT,
  post_id       TEXT,
  link          TEXT,
  publicado_em  TEXT,
  fb_id         TEXT,
  fb_erro       TEXT,
  tentativas    INTEGER NOT NULL DEFAULT 0,
  proxima_em    TEXT,
  erro          TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agenda_fila ON agenda (estado, quando);
