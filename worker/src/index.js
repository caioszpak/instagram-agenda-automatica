// Agenda do Instagram na nuvem: publica o post aprovado no horário, com o computador desligado.
// Rotas com a chave no cabeçalho X-Chave: /api/... Públicas: GET /m/<chave> (a Meta baixa a mídia) e GET /painel.
import { rodarAgenda } from "./publicar.js";
import { rotasApi, servirMidia } from "./api.js";
import { PAINEL } from "./painel.js";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname.startsWith("/m/")) return servirMidia(env, url.pathname.slice(3));
    if (req.method === "GET" && url.pathname === "/painel") {
      return new Response(PAINEL, {
        headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" },
      });
    }
    if (url.pathname.startsWith("/api/")) return rotasApi(env, req, url);
    return new Response("não achei", { status: 404 });
  },
  async scheduled(_evento, env, ctx) {
    ctx.waitUntil(rodarAgenda(env));
  },
};
