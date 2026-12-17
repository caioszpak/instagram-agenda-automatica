import { graph } from "./graph.js";

const MAX_SLIDES = 10;
const MAX_IMAGEM = 8 * 1024 * 1024;
const MAX_VIDEO = 25 * 1024 * 1024;                // teto de um valor no KV
const SLUG = /^[a-z0-9_-]{1,80}$/;
const NO_AR = ["publicando", "publicado", "espelhado"];
const ATIVOS = ["aguardando", "fila", "filhos", "pronto"];

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const erro = (texto, status = 400) => json({ ok: false, erro: texto }, status);
const agora = () => new Date().toISOString();

export async function servirMidia(env, chave) {
  if (!/^[a-z0-9_-]{1,80}\/\d{2}-[a-f0-9]{32}\.(jpg|mp4)$/.test(chave)) return new Response("não achei", { status: 404 });
  const corpo = await env.MIDIA.get(chave, "arrayBuffer");
  if (!corpo) return new Response("não achei", { status: 404 });
  return new Response(corpo, {
    headers: { "Content-Type": chave.endsWith(".mp4") ? "video/mp4" : "image/jpeg", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" },
  });
}

async function chaveCerta(env, req) {
  if (!env.CHAVE_API) return false;
  const h = async (t) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  const [a, b] = await Promise.all([h(req.headers.get("X-Chave") || ""), h(env.CHAVE_API)]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

// Devolve o motivo da recusa, ou null se o horário serve.
async function conferirHorario(env, slug, quando, forcar) {
  if (isNaN(quando)) return "horário inválido";
  if (quando <= new Date()) return "o horário já passou";
  if (quando - Date.now() > 30 * 86400000) return "no máximo 30 dias à frente";
  const min = Number(env.INTERVALO_MIN || 45);
  if (forcar || !min) return null;
  const lado = (s) => new Date(quando.getTime() + s * min * 60000).toISOString();
  const perto = await env.DB.prepare(
    "SELECT slug, quando FROM agenda WHERE slug != ? AND teste = 0 AND estado NOT IN ('cancelado', 'erro', 'ensaio_ok') AND quando > ? AND quando < ? LIMIT 1"
  ).bind(slug, lado(-1), lado(1)).first();
  return perto ? `a menos de ${min} min de "${perto.slug}" (${perto.quando})` : null;
}

async function enviarMidia(env, req, url) {
  const slug = url.searchParams.get("slug") || "";
  const n = Number(url.searchParams.get("n"));
  if (!SLUG.test(slug) || !Number.isInteger(n) || n < 1 || n > MAX_SLIDES) return erro("slug ou número do slide inválido");
  const corpo = await req.arrayBuffer();
  const b = new Uint8Array(corpo.slice(0, 12));
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const mp4 = String.fromCharCode(...b.slice(4, 8)) === "ftyp";
  if (!jpg && !mp4) return erro("esperado JPEG ou MP4");
  if (corpo.byteLength > (jpg ? MAX_IMAGEM : MAX_VIDEO)) return erro(jpg ? "imagem acima de 8 MB" : "vídeo acima de 25 MB");
  const sorte = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const chave = `${slug}/${String(n).padStart(2, "0")}-${sorte}.${jpg ? "jpg" : "mp4"}`;
  await env.MIDIA.put(chave, corpo, { expirationTtl: 40 * 86400 });   // some sozinha depois de 40 dias
  return json({ ok: true, chave });
}

async function adicionar(env, d, url) {
  const slug = String(d.slug || "");
  const tipo = String(d.tipo || "imagem");
  const legenda = String(d.legenda || "").trim();
  const midias = Array.isArray(d.midias) ? d.midias.map(String) : [];
  const colab = (Array.isArray(d.colab) ? d.colab : []).map((u) => String(u).trim().replace(/^@/, "")).filter(Boolean);
  const quando = new Date(d.quando || "");
  if (!SLUG.test(slug)) return erro("slug inválido (a-z, 0-9, - e _)");
  if (!["imagem", "reel", "reel_teste"].includes(tipo)) return erro("tipo inválido");
  if (!legenda || legenda.length > 2200) return erro("legenda vazia ou acima de 2.200 caracteres");
  if (colab.length > 3 || colab.some((u) => !/^[a-z0-9._]{1,30}$/i.test(u))) return erro("collab: até 3 perfis válidos");
  const fim = tipo === "imagem" ? ".jpg" : ".mp4";
  if (midias.length < 1 || midias.length > (tipo === "imagem" ? MAX_SLIDES : 1)) return erro("quantidade de mídias inválida");
  if (midias.some((k) => !k.startsWith(`${slug}/`) || !k.endsWith(fim))) return erro("mídia de outro post ou do tipo errado");
  const motivo = await conferirHorario(env, slug, quando, d.forcar);
  if (motivo) return erro(motivo, 409);
  const atual = await env.DB.prepare("SELECT estado FROM agenda WHERE slug = ?").bind(slug).first();
  if (atual && NO_AR.includes(atual.estado)) return erro(`já foi ao ar (${atual.estado}); use outro nome`, 409);
  const estado = d.aprovado || d.teste ? "fila" : "aguardando";
  const t = agora();
  await env.DB.prepare(
    `INSERT OR REPLACE INTO agenda (slug, tipo, quando, legenda, midias, origem, colab, teste, estado, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(slug, tipo, quando.toISOString(), legenda, JSON.stringify(midias), url.origin, JSON.stringify(colab), d.teste ? 1 : 0, estado, t, t).run();
  return json({ ok: true, slug, quando: quando.toISOString(), estado, modo: env.MODO || "seco" });
}

async function aprovar(env, d) {
  const slug = String(d.slug || "");
  const p = await env.DB.prepare("SELECT estado, quando FROM agenda WHERE slug = ?").bind(slug).first();
  if (!p || p.estado !== "aguardando") return erro(p ? `o post está em "${p.estado}"` : "post não existe", 409);
  const quando = new Date(d.quando || p.quando);
  const motivo = await conferirHorario(env, slug, quando, d.forcar);
  if (motivo) return erro(motivo, 409);
  await env.DB.prepare("UPDATE agenda SET estado = 'fila', quando = ?, atualizado_em = ? WHERE slug = ? AND estado = 'aguardando'")
    .bind(quando.toISOString(), agora(), slug).run();
  return json({ ok: true, slug, quando: quando.toISOString(), estado: "fila", modo: env.MODO || "seco" });
}

// Troca o horário. O que já começou a montar recomeça do zero; o que aguardava aprovação continua aguardando.
async function horario(env, d) {
  const slug = String(d.slug || "");
  const quando = new Date(d.quando || "");
  const motivo = await conferirHorario(env, slug, quando, d.forcar);
  if (motivo) return erro(motivo, 409);
  const r = await env.DB.prepare(
    `UPDATE agenda SET quando = ?, estado = CASE WHEN estado = 'aguardando' THEN 'aguardando' ELSE 'fila' END, filhos = NULL,
            container_id = NULL, tentativas = 0, proxima_em = NULL, erro = NULL, atualizado_em = ?
      WHERE slug = ? AND estado IN ('aguardando', 'fila', 'filhos', 'pronto', 'erro', 'ensaio_ok')`
  ).bind(quando.toISOString(), agora(), slug).run();
  return r.meta.changes === 1 ? json({ ok: true, slug, quando: quando.toISOString() }) : erro("post não existe ou já foi ao ar", 409);
}

async function cancelar(env, d) {
  const r = await env.DB.prepare(
    `UPDATE agenda SET estado = 'cancelado', atualizado_em = ? WHERE slug = ? AND estado IN (${[...ATIVOS, "erro", "ensaio_ok"].map((e) => `'${e}'`).join(", ")})`
  ).bind(agora(), String(d.slug || "")).run();
  return r.meta.changes === 1 ? json({ ok: true }) : erro("post não existe ou já foi ao ar", 409);
}

async function listar(env, url) {
  const desde = new Date(url.searchParams.get("desde") || Date.now() - 3 * 86400000);
  if (isNaN(desde)) return erro("data inválida");
  const { results } = await env.DB.prepare(
    "SELECT slug, tipo, quando, legenda, midias, estado, teste, tentativas, erro, link, fb_id, fb_erro FROM agenda WHERE quando >= ? AND estado != 'cancelado' ORDER BY quando"
  ).bind(desde.toISOString()).all();
  return json({ ok: true, modo: env.MODO || "seco", intervalo: Number(env.INTERVALO_MIN || 45), posts: results.map((p) => ({ ...p, midias: JSON.parse(p.midias) })) });
}

// Confere o token sem publicar nada.
async function saude(env) {
  const falta = ["IG_TOKEN", "IG_USER_ID", "PAGE_ID"].filter((k) => !env[k]);
  if (falta.length) return erro(`faltam segredos no Worker: ${falta.join(", ")}`, 500);
  try {
    const conta = await graph(env, `${env.IG_USER_ID}?fields=username`);
    const uso = await graph(env, `${env.IG_USER_ID}/content_publishing_limit?fields=quota_usage,config`);
    return json({ ok: true, perfil: conta.username, limite_24h: uso.data?.[0] || null, modo: env.MODO || "seco", facebook: env.FACEBOOK || "nao" });
  } catch (e) {
    return erro(e.message, 502);
  }
}

export async function rotasApi(env, req, url) {
  if (!(await chaveCerta(env, req))) return erro("chave errada", 401);
  const rota = `${req.method} ${url.pathname}`;
  if (rota === "GET /api/agenda") return listar(env, url);
  if (rota === "GET /api/saude") return saude(env);
  if (rota === "POST /api/midia") return enviarMidia(env, req, url);
  if (req.method !== "POST") return erro("rota não existe", 404);
  let d;
  try { d = await req.json(); } catch { return erro("json inválido"); }
  if (!d || typeof d !== "object") return erro("json inválido");
  if (url.pathname === "/api/agenda") return adicionar(env, d, url);
  if (url.pathname === "/api/aprovar") return aprovar(env, d);
  if (url.pathname === "/api/horario") return horario(env, d);
  if (url.pathname === "/api/cancelar") return cancelar(env, d);
  return erro("rota não existe", 404);
}
