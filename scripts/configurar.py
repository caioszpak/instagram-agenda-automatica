# -*- coding: utf-8 -*-
"""Liga a conta da Meta ao Worker. A PESSOA roda este arquivo no terminal dela; o Claude não vê nem digita segredo.

    python scripts/configurar.py https://agenda-instagram.SEU-SUBDOMINIO.workers.dev

O que faz:
  1. pede o token da Meta (a digitação não aparece na tela);
  2. se for token curto, troca por um longo (pede ID e chave secreta do app);
  3. acha a Página e o Instagram ligados a ele e pega o token da Página;
  4. cria a chave da agenda, grava no .env e envia os segredos para o Worker.
"""
import getpass
import json
import pathlib
import secrets
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from agenda import RAIZ, ler_env  # noqa: E402

GRAPH = "https://graph.facebook.com/v27.0/"


def graph(caminho, token=None, **campos):
    cab = {"Authorization": "Bearer " + token} if token else {}
    req = urllib.request.Request(GRAPH + caminho + "?" + urllib.parse.urlencode(campos), headers=cab)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8"))["error"]["message"]
        except (ValueError, KeyError, TypeError):
            msg = "HTTP %d" % e.code
        sys.exit("A Meta recusou: " + msg)


def segredo(nome, valor):
    npx = shutil.which("npx") or sys.exit("npx não encontrado; instale o Node.js")
    r = subprocess.run([npx, "wrangler", "secret", "put", nome], cwd=RAIZ / "worker", input=valor, text=True,
                       capture_output=True, encoding="utf-8")
    if r.returncode:
        sys.exit("Não consegui gravar %s no Worker:\n%s" % (nome, r.stderr[-800:]))
    print("  %s gravado" % nome)


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
        sys.exit(__doc__)
    api = sys.argv[1].rstrip("/")
    token = getpass.getpass("Cole o token da Meta (não aparece na tela) e aperte Enter: ").strip()
    if not token:
        sys.exit("Sem token.")
    if input("É token de usuário do sistema, com validade \"Nunca\"? [s/N] ").strip().lower() != "s":
        app = input("ID do app: ").strip()
        chave = getpass.getpass("Chave secreta do app (não aparece): ").strip()
        token = graph("oauth/access_token", grant_type="fb_exchange_token", client_id=app,
                      client_secret=chave, fb_exchange_token=token)["access_token"]
    paginas = [p for p in graph("me/accounts", token, limit=100,
                                fields="id,name,access_token,instagram_business_account{id,username}").get("data", [])
               if p.get("instagram_business_account") and p.get("access_token")]
    if not paginas:
        sys.exit("Nenhuma Página com Instagram profissional ligado neste token. Veja docs/1-meta.md.")
    for i, p in enumerate(paginas, 1):
        print("  %d. @%s (Página %s)" % (i, p["instagram_business_account"].get("username", "?"), p["name"]))
    n = input("Qual perfil? [1] ").strip() or "1"
    if not n.isdigit() or not 1 <= int(n) <= len(paginas):
        sys.exit("Opção inválida.")
    p = paginas[int(n) - 1]
    chave_api = ler_env().get("AGENDA_CHAVE") or secrets.token_urlsafe(32)
    (RAIZ / ".env").write_text("AGENDA_API=%s\nAGENDA_CHAVE=%s\n" % (api, chave_api), encoding="utf-8")
    print("Enviando os segredos para o Worker:")
    segredo("CHAVE_API", chave_api)
    segredo("IG_TOKEN", p["access_token"])
    segredo("IG_USER_ID", p["instagram_business_account"]["id"])
    segredo("PAGE_ID", p["id"])
    print("Pronto. Confira com: python scripts/agenda.py saude")
    print("A chave do painel é a AGENDA_CHAVE, que está no arquivo .env desta pasta.")


if __name__ == "__main__":
    main()
