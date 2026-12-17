export async function graph(env, caminho, { metodo = "GET", campos = null } = {}) {
  const base = `https://graph.facebook.com/${env.GRAPH_VERSAO || "v27.0"}`;
  const opcoes = { method: metodo, headers: { authorization: `Bearer ${env.IG_TOKEN}` } };
  if (campos) {
    opcoes.body = new URLSearchParams(campos).toString();
    opcoes.headers["content-type"] = "application/x-www-form-urlencoded";
  }
  const r = await fetch(`${base}/${caminho}`, opcoes);
  const texto = await r.text();
  let d;
  try { d = JSON.parse(texto); } catch { d = {}; }
  if (!r.ok || d.error) {
    const e = d.error || {};
    throw new Error(`Graph ${r.status} ${e.code || ""}/${e.error_subcode || ""}: ${e.error_user_msg || e.message || texto.slice(0, 200)}`);
  }
  return d;
}
