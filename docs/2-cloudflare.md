# 2. Nuvem: Cloudflare

Três peças, todas com plano grátis: **Worker** (o robô), **D1** (a agenda) e **KV** (as imagens, por até 40 dias).

Crie a conta em [dash.cloudflare.com](https://dash.cloudflare.com) e rode, dentro da pasta `worker/`:

```
npx wrangler login
npx wrangler d1 create agenda-instagram
npx wrangler kv namespace create MIDIA
```

- O `login` abre o navegador, e quem autoriza é você.
- Os outros dois comandos mostram um identificador cada. Se perguntarem se devem alterar a configuração, responda não. Cole em `worker/wrangler.jsonc`, no lugar de `COLE_O_ID_DO_D1` e `COLE_O_ID_DO_KV`.

Crie a tabela e suba o robô:

```
npx wrangler d1 migrations apply agenda-instagram --remote
npx wrangler deploy
```

No primeiro deploy, a Cloudflare pode pedir para escolher um subdomínio `workers.dev`. O fim da resposta mostra o endereço, como `https://agenda-instagram.seu-nome.workers.dev`.

Volte para a pasta principal e ligue a conta da Meta. Você mesmo roda, no seu terminal:

```
python scripts/configurar.py https://agenda-instagram.seu-nome.workers.dev
python scripts/agenda.py saude
```

O último comando precisa mostrar o seu @.

## Aviso quando um post falha (opcional)

1. Instale o app [ntfy](https://ntfy.sh) no celular e assine um tópico com nome longo e difícil de adivinhar.
2. Em `worker/`: `npx wrangler secret put NTFY_TOPICO` e digite o nome do tópico.

Quem souber o nome do tópico lê os avisos. Eles trazem só o nome do post.

## Limites do plano grátis

- KV: 1.000 gravações por dia. Cada slide é uma.
- KV: 25 MB por arquivo. É o teto do Reel aqui.
- Cron: 5 por conta. Este projeto usa 1.

Conferido em dezembro de 2026. Veja os números atuais em [Workers](https://developers.cloudflare.com/workers/platform/limits/) e [KV](https://developers.cloudflare.com/kv/platform/limits/).
