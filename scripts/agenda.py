# -*- coding: utf-8 -*-
"""Agenda do Instagram: sobe o post para a nuvem, que publica no horário com o computador desligado.

    python scripts/agenda.py saude                                 confere token, perfil e modo (não publica nada)
    python scripts/agenda.py livres [dias]                         horários livres
    python scripts/agenda.py add <pasta> [--quando "AAAA-MM-DDTHH:MM"] [opções]
    python scripts/agenda.py aprovar <slug> [--quando "..."]       só depois do sim da pessoa
    python scripts/agenda.py listar
    python scripts/agenda.py horario <slug> "AAAA-MM-DDTHH:MM"
    python scripts/agenda.py cancelar <slug>

A pasta do post tem os slides em ordem de nome (01.png, 02.png...) ou um único .mp4, e o arquivo legenda.txt.
Sem --quando, usa o próximo horário livre do config.json. Horários no fuso do config.json.

Opções do add:
    --ensaio              faz tudo, menos publicar
    --aprovado            já entra aprovado (só se a pessoa mandou publicar este post)
    --colab a,b           convida até 3 perfis para collab
    --reel-teste          o vídeo sai como Reel de teste, só para quem não segue
    --slug nome           nome na agenda (padrão: nome da pasta)
    --forcar              ignora o intervalo mínimo entre posts
"""
import argparse
import datetime as dt
import io
import json
import pathlib
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

RAIZ = pathlib.Path(__file__).resolve().parent.parent
MAX_SLIDES = 10
UTC = dt.timezone.utc


class Recusado(Exception):
    pass


def config():
    return json.loads((RAIZ / "config.json").read_text(encoding="utf-8"))


def ler_env():
    env, arq = {}, RAIZ / ".env"
    if arq.exists():
        for linha in arq.read_text(encoding="utf-8").splitlines():
            if "=" in linha and not linha.lstrip().startswith("#"):
                k, v = linha.split("=", 1)
                env[k.strip()] = v.strip()
    return env


def pedir(metodo, caminho, corpo=None, tipo="application/json"):
    env = ler_env()
    api, chave = env.get("AGENDA_API", "").rstrip("/"), env.get("AGENDA_CHAVE", "")
    if not api or not chave:
        raise Recusado("faltam AGENDA_API e AGENDA_CHAVE no .env (rode scripts/configurar.py)")
    if corpo is not None and not isinstance(corpo, bytes):
        corpo = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
    # O User-Agent padrão do Python costuma ser barrado pela Cloudflare.
    req = urllib.request.Request(api + caminho, data=corpo, method=metodo,
                                 headers={"X-Chave": chave, "Content-Type": tipo, "User-Agent": "agenda-instagram/1"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            d = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode("utf-8"))
        except ValueError:
            raise Recusado("a nuvem respondeu HTTP %d" % e.code) from None
    except urllib.error.URLError as e:
        raise Recusado("sem conexão com a nuvem: %s" % e.reason) from None
    if not d.get("ok"):
        raise Recusado(d.get("erro", "erro sem detalhe"))
    return d


def para_utc(texto):
    t = dt.datetime.fromisoformat(texto)
    if t.tzinfo is None:
        t = t.replace(tzinfo=ZoneInfo(config()["fuso"]))
    return t.astimezone(UTC)


def iso(t):
    return t.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def local(texto):
    return dt.datetime.fromisoformat(texto.replace("Z", "+00:00")).astimezone(ZoneInfo(config()["fuso"]))


def horarios_livres(dias=7, ignorar=None):
    cfg = config()
    fuso, agora = ZoneInfo(cfg["fuso"]), dt.datetime.now(UTC)
    agenda = pedir("GET", "/api/agenda")
    intervalo = dt.timedelta(minutes=agenda["intervalo"])
    tomados = [local(p["quando"]) for p in agenda["posts"]
               if not p["teste"] and p["estado"] not in ("erro", "ensaio_ok") and p["slug"] != ignorar]
    livres = []
    for i in range(dias):
        dia = agora.astimezone(fuso).date() + dt.timedelta(days=i)
        vagas = cfg["maximo_por_dia"] - sum(t.date() == dia for t in tomados)
        for h in cfg["horarios"]:
            t = dt.datetime.combine(dia, dt.time.fromisoformat(h), fuso)
            if vagas > 0 and t > agora + dt.timedelta(minutes=15) and all(abs(t - x) >= intervalo for x in tomados):
                livres.append(t)
    return livres


def proximo_livre(ignorar=None):
    livres = horarios_livres(30, ignorar)
    if not livres:
        raise Recusado("nenhum horário livre nos próximos 30 dias")
    return livres[0]


def slug_de(nome):
    s = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:80]


def preparar_slides(arquivos):
    """Confere e converte para JPEG. O Instagram corta o carrossel inteiro pela proporção do primeiro slide."""
    from PIL import Image
    if len(arquivos) > MAX_SLIDES:
        raise Recusado("%d slides; o máximo é %d" % (len(arquivos), MAX_SLIDES))
    saida, tamanhos = [], set()
    for arq in arquivos:
        with Image.open(arq) as aberta:
            im = aberta.convert("RGBA")
        w, h = im.size
        if not 0.795 <= w / h <= 1.91:
            raise Recusado("%s tem %dx%d: fora de 4:5 a 1,91:1, o Instagram cortaria" % (arq.name, w, h))
        tamanhos.add(im.size)
        fundo = Image.new("RGB", im.size, "white")
        fundo.paste(im, mask=im.getchannel("A"))
        buf = io.BytesIO()
        fundo.save(buf, "JPEG", quality=93, optimize=True)
        if buf.tell() > 8 * 1024 * 1024:
            raise Recusado("%s passa de 8 MB; reduza a imagem" % arq.name)
        saida.append(buf.getvalue())
    if len(tamanhos) > 1:
        raise Recusado("slides com tamanhos diferentes %s; exporte todos iguais" % sorted(tamanhos))
    return saida


def add(a):
    pasta = pathlib.Path(a.pasta).resolve()
    if not pasta.is_dir():
        raise Recusado("pasta não existe: %s" % pasta)
    if (pasta / "NAO_PUBLICAR.txt").exists():
        raise Recusado("a pasta tem NAO_PUBLICAR.txt")
    arq = pasta / "legenda.txt"
    legenda = arq.read_text(encoding="utf-8-sig").strip() if arq.exists() else ""
    if not legenda or len(legenda) > 2200:
        raise Recusado("legenda.txt ausente, vazia ou acima de 2.200 caracteres")
    nomes = sorted(p for p in pasta.iterdir() if not p.name.startswith("_"))
    imagens = [p for p in nomes if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
    videos = [p for p in nomes if p.suffix.lower() == ".mp4"]
    if len(videos) > 1 or bool(videos) == bool(imagens):
        raise Recusado("a pasta precisa ter só slides ou só um .mp4")
    if a.reel_teste and not videos:
        raise Recusado("--reel-teste só vale para vídeo")
    if videos:
        if videos[0].stat().st_size > 25 * 1024 * 1024:
            raise Recusado("vídeo acima de 25 MB; comprima antes (veja docs/problemas.md)")
        tipo, midias = ("reel_teste" if a.reel_teste else "reel"), [videos[0].read_bytes()]
    else:
        tipo, midias = "imagem", preparar_slides(imagens)
    slug = a.slug or slug_de(pasta.name)
    quando = para_utc(a.quando) if a.quando else proximo_livre(slug)
    chaves = []
    for n, b in enumerate(midias, 1):
        r = pedir("POST", "/api/midia?" + urllib.parse.urlencode({"slug": slug, "n": n}), b,
                  "video/mp4" if videos else "image/jpeg")
        chaves.append(r["chave"])
    r = pedir("POST", "/api/agenda", {
        "slug": slug, "tipo": tipo, "quando": iso(quando), "legenda": legenda, "midias": chaves, "teste": a.ensaio,
        "aprovado": a.aprovado, "forcar": a.forcar, "colab": [x for x in (a.colab or "").split(",") if x.strip()]})
    print("%s: %s, %d mídia(s), %s" % (slug, r["estado"], len(chaves), local(r["quando"]).strftime("%d/%m/%Y %H:%M")))
    if r["estado"] == "aguardando":
        print("Falta aprovar: pelo painel (%s/painel) ou python scripts/agenda.py aprovar %s" % (ler_env()["AGENDA_API"].rstrip("/"), slug))
    if r["modo"] != "ligado":
        print('ATENÇÃO: modo "%s": nada é publicado.' % r["modo"])


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("saude")
    sub.add_parser("listar")
    sub.add_parser("livres").add_argument("dias", type=int, nargs="?", default=3)
    p = sub.add_parser("add")
    p.add_argument("pasta")
    for o in ("--quando", "--slug", "--colab"):
        p.add_argument(o)
    for o in ("--ensaio", "--aprovado", "--reel-teste", "--forcar"):
        p.add_argument(o, action="store_true")
    p = sub.add_parser("aprovar")
    p.add_argument("slug")
    p.add_argument("--quando")
    p.add_argument("--forcar", action="store_true")
    p = sub.add_parser("horario")
    p.add_argument("slug")
    p.add_argument("quando")
    p.add_argument("--forcar", action="store_true")
    sub.add_parser("cancelar").add_argument("slug")
    a = ap.parse_args()
    try:
        if a.cmd == "saude":
            d = pedir("GET", "/api/saude")
            print("Perfil: @%s · modo: %s · Facebook: %s" % (d["perfil"], d["modo"], d["facebook"]))
            print("Uso nas últimas 24 h: %s" % json.dumps(d["limite_24h"], ensure_ascii=False))
        elif a.cmd == "livres":
            for t in horarios_livres(a.dias):
                print(t.strftime("%d/%m/%Y %H:%M"))
        elif a.cmd == "listar":
            d = pedir("GET", "/api/agenda")
            print("Modo: %s" % d["modo"])
            for x in d["posts"]:
                print("%s  %-35s %-11s%s %s" % (local(x["quando"]).strftime("%d/%m %H:%M"), x["slug"], x["estado"],
                                                " (ensaio)" if x["teste"] else "", x["link"] or x["erro"] or ""))
                if x["fb_erro"]:
                    print("    Facebook: " + x["fb_erro"])
        elif a.cmd == "add":
            add(a)
        else:
            corpo = {"slug": a.slug, "forcar": getattr(a, "forcar", False)}
            if getattr(a, "quando", None):
                corpo["quando"] = iso(para_utc(a.quando))
            r = pedir("POST", "/api/" + a.cmd, corpo)
            print("Feito." + (" Sai em " + local(r["quando"]).strftime("%d/%m/%Y %H:%M") if r.get("quando") else ""))
            if r.get("modo", "ligado") != "ligado":
                print('ATENÇÃO: modo "%s": nada é publicado.' % r["modo"])
    except (Recusado, ValueError, OSError) as e:
        print("RECUSADO: %s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
