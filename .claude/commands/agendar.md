---
description: Confere uma pasta de post e coloca na agenda, aguardando aprovação
---
Post: $ARGUMENTS

1. Abra e olhe cada slide da pasta e leia o `legenda.txt`. Aponte erro de português, texto cortado ou slide fora de ordem antes de seguir.
2. Sem horário no pedido, rode `python scripts/agenda.py livres 3` e proponha o primeiro.
3. Rode `python scripts/agenda.py add <pasta> --quando "AAAA-MM-DDTHH:MM"`, sem `--aprovado`.
4. Mostre legenda, dia e hora, e pergunte se pode aprovar. Só com o sim: `python scripts/agenda.py aprovar <slug>`.
