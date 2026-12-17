// Testa o ciclo inteiro sem internet: D1 em SQLite na memória, KV em Map e uma Graph API de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 1, 2, 3, 4]);

function montar(extra = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_agenda.sql", import.meta.url), "utf8"));
  const prepare = (sql, v = []) => ({
    bind: (...x) => prepare(sql, x),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...v).changes) } }),
    first: async () => db.prepare(sql).get(...v) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...v) }),
  });
  const kv = new Map();
  const env = {
    DB: { prepare }, MIDIA: { put: async (k, b) => void kv.set(k, b), get: async (k) => kv.get(k) ?? null },
    MODO: "ligado", FACEBOOK: "nao", INTERVALO_MIN: "45", CHAVE_API: "segredo", IG_TOKEN: "t", IG_USER_ID: "ig", PAGE_ID: "pg", ...extra,
  };
  const meta = { chamadas: [], feed: [], publicar: null, media: null };
  let id = 0;
  globalThis.fetch = async (u, o = {}) => {
    const c = new URL(u).pathname.replace(/^\/v[\d.]+\//, "");
    const campos = Object.fromEntries(new URLSearchParams(o.body || ""));
    meta.chamadas.push({ c, campos, metodo: o.method });
    const ok = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (c === "ig/media" && o.method === "POST") return meta.media?.(campos, ok) || ok({ id: `c${++id}` });
    if (c === "ig/media") return ok({ data: meta.feed });
    if (c === "ig/media_publish") {
      if (meta.publicar) return meta.publicar(ok);
      return ok({ id: "post1" });
    }
    if (c === "post1") return ok({ permalink: "https://instagram.com/p/x" });
    if (c.startsWith("pg/")) return ok({ id: "fb1" });
    return ok({ status_code: "FINISHED" });
  };
  const api = async (metodo, rota, corpo, chave = "segredo") => {
    const r = await worker.fetch(new Request("https://w.dev" + rota, { method: metodo, headers: { "X-Chave": chave },
      body: corpo === undefined ? undefined : corpo instanceof Uint8Array ? corpo : JSON.stringify(corpo) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const cron = async () => { let p; await worker.scheduled({}, env, { waitUntil: (x) => { p = x; } }); await p; };
  const post = (slug) => ({ ...db.prepare("SELECT * FROM agenda WHERE slug = ?").get(slug) });
  const chegou = (slug) => db.prepare("UPDATE agenda SET quando = ?, proxima_em = NULL WHERE slug = ?").run(new Date(Date.now() - 1000).toISOString(), slug);
  const add = async (slug, n = 2, mais = {}) => {
    const midias = [];
    for (let i = 1; i <= n; i++) midias.push((await api("POST", `/api/midia?slug=${slug}&n=${i}`, mais.tipo?.startsWith("reel") ? MP4 : JPG)).chave);
    return api("POST", "/api/agenda", { slug, quando: daqui(60), legenda: "Olá, " + slug, midias, aprovado: true, ...mais });
  };
  return { env, db, kv, meta, api, cron, post, chegou, add };
}
const daqui = (min) => new Date(Date.now() + min * 60000).toISOString();
const publicacoes = (m) => m.chamadas.filter((x) => x.c === "ig/media_publish").length;

test("chave errada não entra", async () => {
  const t = montar();
  assert.equal((await t.api("GET", "/api/agenda", undefined, "x")).status, 401);
  t.env.CHAVE_API = "";
  assert.equal((await t.api("GET", "/api/agenda", undefined, "")).status, 401);
});

test("sem aprovação nunca publica; aprovado publica uma vez", async () => {
  const t = montar();
  assert.equal((await t.add("a", 2, { aprovado: false })).estado, "aguardando");
  t.chegou("a"); await t.cron();
  assert.equal(t.post("a").estado, "aguardando");
  assert.equal((await t.api("POST", "/api/aprovar", { slug: "a" })).status, 409);       // horário já passou
  assert.equal((await t.api("POST", "/api/aprovar", { slug: "a", quando: daqui(60) })).estado, "fila");
  await t.cron(); assert.equal(t.post("a").estado, "fila");                                // ainda é cedo
  t.chegou("a");
  await t.cron(); assert.equal(t.post("a").estado, "filhos");
  await t.cron(); assert.equal(t.post("a").estado, "pronto");
  await t.cron(); assert.equal(t.post("a").estado, "publicado");
  await t.cron(); await t.cron();
  assert.equal(publicacoes(t.meta), 1);
  assert.equal(t.post("a").link, "https://instagram.com/p/x");
});

test("modo seco e ensaio não publicam", async () => {
  for (const [extra, mais] of [[{ MODO: "seco" }, {}], [{}, { teste: true, aprovado: false }]]) {
    const t = montar(extra);
    await t.add("a", 1, mais); t.chegou("a");
    await t.cron(); await t.cron();
    assert.equal(t.post("a").estado, "ensaio_ok");
    assert.equal(publicacoes(t.meta), 0);
  }
});

test("dois crons juntos publicam uma vez só", async () => {
  const t = montar();
  await t.add("a", 1); t.chegou("a"); await t.cron();
  await Promise.all([t.cron(), t.cron()]);
  assert.equal(publicacoes(t.meta), 1);
});

test("queda depois de publicar não duplica", async () => {
  const t = montar();
  await t.add("a", 1); t.chegou("a"); await t.cron();
  t.meta.publicar = () => { throw new Error("rede caiu"); };
  await t.cron(); assert.equal(t.post("a").estado, "publicando");
  t.meta.feed = [{ id: "real", caption: "Olá, a", permalink: "L", timestamp: new Date().toISOString() }];
  t.db.exec("UPDATE agenda SET atualizado_em = '2000-01-01T00:00:00Z'");
  await t.cron();
  assert.equal(t.post("a").post_id, "real");
  assert.equal(publicacoes(t.meta), 1);
});

test("recusa da Meta tenta 6 vezes e para em erro", async () => {
  const t = montar();
  await t.add("a", 1); t.chegou("a"); await t.cron();
  t.meta.publicar = (ok) => ok({ error: { message: "não", code: 9 } }, 400);
  for (let i = 0; i < 8; i++) { t.chegou("a"); await t.cron(); }
  assert.equal(t.post("a").estado, "erro");
  assert.equal(publicacoes(t.meta), 6);
});

test("Reel, Reel de teste e collab recusada", async () => {
  const t = montar();
  await t.add("r", 1, { tipo: "reel_teste" }); t.chegou("r"); await t.cron();
  const c = t.meta.chamadas.at(-1).campos;
  assert.equal(c.media_type, "REELS");
  assert.deepEqual(JSON.parse(c.trial_params), { graduation_strategy: "MANUAL" });
  const u = montar();
  u.meta.media = (campos, ok) => (campos.collaborators ? ok({ error: { message: "perfil" } }, 400) : null);
  await u.add("b", 1, { colab: ["@x"] }); u.chegou("b"); await u.cron();
  assert.equal(u.post("b").estado, "pronto");
  assert.equal(u.post("b").colab, "[]");
});

test("intervalo mínimo, troca de horário e cancelamento", async () => {
  const t = montar();
  await t.add("a", 1);
  assert.equal((await t.add("b", 1, { quando: daqui(80) })).status, 409);
  assert.equal((await t.add("b", 1, { quando: daqui(110) })).ok, true);
  assert.equal((await t.api("POST", "/api/horario", { slug: "b", quando: daqui(70) })).status, 409);
  assert.equal((await t.api("POST", "/api/cancelar", { slug: "a" })).ok, true);
  assert.equal((await t.api("POST", "/api/horario", { slug: "b", quando: daqui(70) })).ok, true);
  assert.equal((await t.api("GET", "/api/agenda")).posts.length, 1);
});

test("Facebook recebe cópia só quando ligado", async () => {
  const t = montar({ FACEBOOK: "sim" });
  await t.add("a", 2); t.chegou("a");
  for (let i = 0; i < 3; i++) await t.cron();
  assert.equal(t.post("a").estado, "espelhado");
  assert.equal(t.meta.chamadas.filter((x) => x.c === "pg/photos").length, 2);
});

test("mídia pública só pela chave exata", async () => {
  const t = montar();
  await t.add("a", 1);
  const pegar = (k) => worker.fetch(new Request("https://w.dev/m/" + k), t.env);
  assert.equal((await pegar([...t.kv.keys()][0])).status, 200);
  assert.equal((await pegar("a/01-" + "0".repeat(32) + ".jpg")).status, 404);
  assert.equal((await t.api("POST", "/api/midia?slug=a&n=1", new Uint8Array(20))).status, 400);
});
