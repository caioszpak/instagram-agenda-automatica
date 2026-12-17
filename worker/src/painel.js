// Página de aprovação pelo celular. A chave fica só no navegador de quem usa e vai no cabeçalho de cada pedido.
export const PAINEL = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Agenda do Instagram</title>
<style>
:root{color-scheme:light dark}[hidden]{display:none!important}
body{font:16px/1.45 system-ui,sans-serif;max-width:640px;margin:0 auto;padding:16px}
article{border:1px solid #8885;border-radius:12px;padding:14px;margin:14px 0}
h1{font-size:1.3rem}h2{font-size:1rem;margin:0 0 4px;overflow-wrap:anywhere}
.slides{display:flex;gap:8px;overflow-x:auto;margin:10px 0}
.slides img,.slides video{height:260px;border-radius:8px}
pre{white-space:pre-wrap;font:inherit;max-height:180px;overflow:auto;margin:8px 0}
button,input{font:inherit;padding:10px 14px;border-radius:8px;border:1px solid #8888}
button.ok{background:#1a7f4b;color:#fff;border:0}
.linha{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
</style></head><body><h1>Agenda do Instagram</h1>
<form id="entrar" class="linha"><input id="chave" type="password" placeholder="Chave da agenda" aria-label="Chave da agenda" autocomplete="current-password"><button>Entrar</button></form>
<p id="aviso" role="status"></p><main id="lista"></main>
<script>
const $=(i)=>document.getElementById(i);let chave=localStorage.getItem("chave")||"";
const el=(t,txt,c)=>{const e=document.createElement(t);if(txt)e.textContent=txt;if(c)e.className=c;return e};
async function pedir(m,r,d){const x=await fetch(r,{method:m,headers:{"X-Chave":chave,"Content-Type":"application/json"},body:d?JSON.stringify(d):undefined});return x.json()}
function local(iso){const d=new Date(iso);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
async function agir(rota,d){const r=await pedir("POST",rota,d);await carregar();$("aviso").textContent=r.ok?"Feito.":"Não deu: "+r.erro}
async function carregar(){
  if(!chave)return;
  const r=await pedir("GET","/api/agenda");
  if(!r.ok){$("aviso").textContent=r.erro;$("entrar").hidden=false;return}
  localStorage.setItem("chave",chave);$("entrar").hidden=true;
  $("aviso").textContent=r.modo==="ligado"?"":"Modo "+r.modo+": nada é publicado.";
  const lista=$("lista");lista.replaceChildren();
  if(!r.posts.length)lista.append(el("p","Nenhum post na agenda."));
  for(const p of r.posts){
    const a=el("article");a.append(el("h2",p.slug),el("div",new Date(p.quando).toLocaleString("pt-BR")+" · "+p.estado+(p.teste?" · ensaio":"")));
    if(p.link){const l=el("a","Ver no Instagram");l.href=p.link;a.append(l)}
    if(p.erro)a.append(el("div","Erro: "+p.erro));
    if(p.estado==="aguardando"){
      const s=el("div","","slides");
      for(const k of p.midias){const v=k.endsWith(".mp4");const m=el(v?"video":"img");m.src="/m/"+k;if(v)m.controls=true;else m.alt="Slide";s.append(m)}
      const q=el("input");q.type="datetime-local";q.value=local(p.quando);q.setAttribute("aria-label","Horário");
      const b=el("button","Aprovar","ok");b.onclick=()=>agir("/api/aprovar",{slug:p.slug,quando:new Date(q.value).toISOString()});
      const c=el("button","Descartar");c.onclick=()=>confirm("Descartar "+p.slug+"?")&&agir("/api/cancelar",{slug:p.slug});
      const l=el("div","","linha");l.append(q,b,c);a.append(s,el("pre",p.legenda),l);
    }
    lista.append(a);
  }
}
$("entrar").onsubmit=(e)=>{e.preventDefault();chave=$("chave").value.trim();carregar()};
carregar();
</script></body></html>`;
