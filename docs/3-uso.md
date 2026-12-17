# 3. Uso do dia a dia

## Preparar o post

```
posts/meu-post/
├── 01.png        1080x1350, todos do mesmo tamanho
├── 02.png
└── legenda.txt
```

Reel: no lugar dos slides, um único `.mp4` vertical de até 25 MB.

Para impedir que uma pasta seja agendada, crie nela um arquivo `NAO_PUBLICAR.txt`.

## Agendar

Pelo chat: "agenda a pasta meu-post para amanhã às 11h". Ou no terminal:

```
python scripts/agenda.py livres 3
python scripts/agenda.py add posts/meu-post --quando "2027-01-15T11:00"
```

Sem `--quando`, ele usa o próximo horário livre. O post fica em `aguardando`.

## Aprovar

- **No celular:** abra `https://SEU-ENDERECO.workers.dev/painel` e digite a chave uma vez. Ela é a `AGENDA_CHAVE` do arquivo `.env`. Você vê os slides e a legenda, ajusta o horário e aprova.
- **No chat:** "posta o meu-post".
- **No terminal:** `python scripts/agenda.py aprovar meu-post`

Horário que passou sem aprovação não publica. Escolha outro ao aprovar.

## Acompanhar

```
python scripts/agenda.py listar
python scripts/agenda.py horario meu-post "2027-01-15T18:00"
python scripts/agenda.py cancelar meu-post
```

Cancelar vale para o que ainda não saiu. Post publicado só se apaga no Instagram.

## Opções

| Opção | Efeito |
|---|---|
| `--ensaio` | faz tudo, menos publicar |
| `--aprovado` | já entra aprovado |
| `--colab perfil1,perfil2` | convida para collab; perfil recusado pela Meta sai da lista e o post segue |
| `--reel-teste` | Reel de teste, mostrado primeiro a quem não segue você |
| `--forcar` | ignora o intervalo mínimo |

## O que não faz

Stories, carrossel com vídeo, música da biblioteca do Instagram e cópia de Reel para o Facebook.
