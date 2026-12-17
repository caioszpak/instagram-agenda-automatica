// Cron a cada 2 minutos, um passo por vez (o plano grátis limita as chamadas externas por execução):
//   fila       → cria os containers dos slides (começa 10 min antes do horário)
//   filhos     → slides processados pela Meta: cria o carrossel
//   pronto     → no horário: publica e guarda o link
//   publicando → a execução caiu no meio: confere o feed antes de tentar de novo, para nunca sair duplicado
//   publicado  → copia para o Facebook, se ligado
// Falhou: tenta de novo com espera crescente. Na 6ª falha vira "erro" e manda o aviso.
import { graph } from "./graph.js";

const ANTECEDENCIA_MIN = 10;
const ESPERAS_MIN = [2, 5, 10, 20, 30];

const agora = () => new Date().toISOString();
const daqui = (min) => new Date(Date.now() + min * 60000).toISOString();
const urlMidia = (p, chave) => `${p.origem}/m/${chave}`;
const normal = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

async function salvar(env, slug, campos) {
  const nomes = Object.keys(campos);
  await env.DB.prepare(`UPDATE agenda SET ${nomes.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ? WHERE slug = ?`)
    .bind(...nomes.map((k) => campos[k]), agora(), slug).run();
}

async function avisar(env, texto) {
  if (!env.NTFY_TOPICO) return;
  try {
    await fetch(`https://ntfy.sh/${env.NTFY_TOPICO}`, { method: "POST", body: texto });
  } catch (e) {
    console.error("aviso não saiu", e);
  }
}

async function falhou(env, p, erro, voltarPara) {
  const t = p.tentativas + 1;
  const msg = String(erro?.message || erro).slice(0, 500);
  console.error("agenda", p.slug, msg);
  if (t > ESPERAS_MIN.length) {
    await salvar(env, p.slug, { estado: "erro", tentativas: t, erro: msg });
    await avisar(env, `Post NÃO publicado: ${p.slug}. Falhou ${t} vezes.`);
    return;
  }
  await salvar(env, p.slug, { estado: voltarPara, tentativas: t, erro: msg, proxima_em: daqui(ESPERAS_MIN[t - 1]) });
}

// O post já está no feed (mesma legenda, últimas 36 h)?
async function jaNoAr(env, legenda) {
  const alvo = normal(legenda);
  const d = await graph(env, `${env.IG_USER_ID}/media?fields=id,caption,permalink,timestamp&limit=15`);
  const corte = Date.now() - 36 * 3600 * 1000;
  return (d.data || []).find((m) => Date.parse(m.timestamp) >= corte && normal(m.caption) === alvo) || null;
}

// Perfil de collab recusado (privado, inexistente) não derruba o post: sai da lista e tenta de novo.
async function criarFinal(env, p, campos) {
  let colab = JSON.parse(p.colab || "[]");
  for (;;) {
    try {
      const c = await graph(env, `${env.IG_USER_ID}/media`, {
        metodo: "POST", campos: colab.length ? { ...campos, collaborators: JSON.stringify(colab) } : campos,
      });
      await salvar(env, p.slug, { estado: "pronto", container_id: c.id, colab: JSON.stringify(colab), proxima_em: null });
      return;
    } catch (e) {
      if (!colab.length || !/^Graph 400/.test(e.message)) throw e;
      colab = colab.slice(0, -1);
    }
  }
}

async function passoFila(env, p) {
  const chaves = JSON.parse(p.midias);
  if (p.tipo !== "imagem") {
    const campos = { media_type: "REELS", video_url: urlMidia(p, chaves[0]), caption: p.legenda };
    if (p.tipo === "reel_teste") campos.trial_params = JSON.stringify({ graduation_strategy: "MANUAL" });
    else campos.share_to_feed = "true";
    return criarFinal(env, p, campos);
  }
  if (chaves.length === 1) return criarFinal(env, p, { image_url: urlMidia(p, chaves[0]), caption: p.legenda });
  const filhos = [];
  for (const k of chaves) {
    const c = await graph(env, `${env.IG_USER_ID}/media`, { metodo: "POST", campos: { image_url: urlMidia(p, k), is_carousel_item: "true" } });
    filhos.push(c.id);
  }
  await salvar(env, p.slug, { estado: "filhos", filhos: JSON.stringify(filhos), proxima_em: null });
}

// true = pronto; false = a Meta ainda processa; erro = começa de novo dos slides.
async function processado(env, id) {
  const { status_code: s } = await graph(env, `${id}?fields=status_code`);
  if (s === "ERROR" || s === "EXPIRED") throw Object.assign(new Error(`container ${id} ${s}`), { recomecar: true });
  return s === "FINISHED";
}

async function passoFilhos(env, p) {
  const filhos = JSON.parse(p.filhos);
  for (const id of filhos) {
    if (!(await processado(env, id))) return salvar(env, p.slug, { proxima_em: daqui(1) });
  }
  await criarFinal(env, p, { media_type: "CAROUSEL", children: filhos.join(","), caption: p.legenda });
}

async function marcarPublicado(env, p, id, link) {
  await salvar(env, p.slug, { estado: "publicado", post_id: id, link: link || "", publicado_em: agora(), erro: null, proxima_em: null });
}

async function passoPronto(env, p, modo) {
  if (Date.now() < Date.parse(p.quando)) return;
  if (!(await processado(env, p.container_id))) return salvar(env, p.slug, { proxima_em: daqui(1) });
  if (p.teste || modo !== "ligado") return salvar(env, p.slug, { estado: "ensaio_ok", erro: null });
  const achado = await jaNoAr(env, p.legenda);
  if (achado) return marcarPublicado(env, p, achado.id, achado.permalink);
  // Só uma execução consegue passar de "pronto" para "publicando": dois crons juntos não publicam duas vezes.
  const trava = await env.DB.prepare("UPDATE agenda SET estado = 'publicando', atualizado_em = ? WHERE slug = ? AND estado = 'pronto'")
    .bind(agora(), p.slug).run();
  if (trava.meta.changes !== 1) return;
  let r;
  try {
    r = await graph(env, `${env.IG_USER_ID}/media_publish`, { metodo: "POST", campos: { creation_id: p.container_id } });
  } catch (e) {
    // Resposta 4xx da Meta: não publicou, pode tentar de novo. Rede caída ou 5xx: não dá para saber,
    // então fica em "publicando" e o próximo passo confere o feed.
    if (/^Graph 4/.test(e.message)) throw e;
    await salvar(env, p.slug, { erro: e.message.slice(0, 500) });
    return;
  }
  let link = "";
  try { link = (await graph(env, `${r.id}?fields=permalink`)).permalink; } catch { /* sem link, mas publicado */ }
  await marcarPublicado(env, p, r.id, link);
}

async function passoPublicando(env, p) {
  if (Date.now() - Date.parse(p.atualizado_em) < 5 * 60000) return;
  const achado = await jaNoAr(env, p.legenda);
  if (achado) return marcarPublicado(env, p, achado.id, achado.permalink);
  await falhou(env, p, "publicação interrompida; o post não está no feed", "pronto");
}

async function copiarFacebook(env, p) {
  try {
    const campos = { message: p.legenda };
    for (const [i, k] of JSON.parse(p.midias).entries()) {
      const f = await graph(env, `${env.PAGE_ID}/photos`, { metodo: "POST", campos: { url: urlMidia(p, k), published: "false" } });
      campos[`attached_media[${i}]`] = JSON.stringify({ media_fbid: f.id });
    }
    const r = await graph(env, `${env.PAGE_ID}/feed`, { metodo: "POST", campos });
    await salvar(env, p.slug, { estado: "espelhado", fb_id: r.id });
  } catch (e) {
    await salvar(env, p.slug, { fb_erro: e.message.slice(0, 300) });   // falha no Facebook nunca afeta o Instagram
  }
}

export async function rodarAgenda(env) {
  const modo = env.MODO || "seco";
  if (modo === "desligado" || !env.IG_TOKEN || !env.IG_USER_ID) return;
  const { results } = await env.DB.prepare(
    `SELECT * FROM agenda WHERE estado IN ('fila', 'filhos', 'pronto', 'publicando') AND quando <= ?
       AND (proxima_em IS NULL OR proxima_em <= ?) ORDER BY quando LIMIT 2`
  ).bind(daqui(ANTECEDENCIA_MIN), agora()).all();
  for (const p of results) {
    try {
      if (p.estado === "fila") await passoFila(env, p);
      else if (p.estado === "filhos") await passoFilhos(env, p);
      else if (p.estado === "pronto") await passoPronto(env, p, modo);
      else await passoPublicando(env, p);
    } catch (e) {
      const volta = e.recomecar || p.estado === "filhos" ? "fila" : p.estado;
      await falhou(env, p, e, volta);
    }
  }
  if (modo !== "ligado" || env.FACEBOOK !== "sim" || !env.PAGE_ID) return;
  const fb = await env.DB.prepare(
    "SELECT * FROM agenda WHERE estado = 'publicado' AND tipo = 'imagem' AND fb_erro IS NULL ORDER BY quando DESC LIMIT 1"
  ).first();
  if (fb && Date.now() - Date.parse(fb.publicado_em) < 24 * 3600 * 1000) await copiarFacebook(env, fb);
}
