# Problemas comuns

Comece sempre por `python scripts/agenda.py listar`: a coluna final mostra o último erro.

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `chave errada` | `.env` diferente do Worker | rode `configurar.py` de novo |
| `faltam segredos no Worker` | o `configurar.py` não terminou | rode de novo |
| "Nenhuma Página com Instagram profissional" | Instagram não ligado à Página, ou token sem acesso a ela | refaça a preparação e a atribuição de ativos em [1-meta.md](1-meta.md) |
| Erro `190` | token inválido ou vencido | gere outro e rode `configurar.py` |
| Erro `10` ou `200` | falta permissão | gere o token com todas as permissões de [1-meta.md](1-meta.md) |
| Erro `9004` ou a Meta não baixa a imagem | a Meta não alcançou o endereço do Worker | abra o endereço do Worker no navegador; se abrir e o erro seguir, use um domínio próprio no Worker |
| Parado em `fila` | falta mais de 10 min, `MODO` desligado ou cron sem rodar | `npx wrangler tail` dentro de `worker/` |
| Terminou em `ensaio_ok` | modo seco ou `--ensaio` | [CLAUDE.md](../CLAUDE.md), seção Estados |
| Estado `erro` | 6 tentativas falharam | corrija a causa e use `horario` com um novo horário |
| Post no Facebook que só você vê | app em modo de desenvolvimento | publique o app no painel da Meta |
| `RECUSADO: slides com tamanhos diferentes` | o Instagram cortaria o carrossel | exporte todos iguais, 1080x1350 |

## Vídeo acima de 25 MB

Com o [ffmpeg](https://ffmpeg.org):

```
ffmpeg -i original.mp4 -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart reel.mp4
```

## Quantos posts por dia

A Meta limita as publicações pela API em uma janela de 24 horas. A documentação cita 100 em um trecho e 50 em outro; carrossel conta como um. O `agenda.py saude` mostra o limite real da sua conta e quanto já foi usado.
