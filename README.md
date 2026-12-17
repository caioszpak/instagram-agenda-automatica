# Agenda automática do Instagram com Claude Code

Você aprova o post. A nuvem publica no horário, com o computador desligado. Sem mensalidade de agendador: roda no plano grátis da Cloudflare e usa a API oficial da Meta.

## Como usar

Abra o [Claude Code](https://claude.com/claude-code) em uma pasta vazia, cole a mensagem abaixo:

> Clone o repositório https://github.com/caioszpak/instagram-agenda-automatica, leia o CLAUDE.md dele e me guie passo a passo na instalação até o meu primeiro post de ensaio. Uma etapa por vez, esperando eu confirmar.

O Claude faz a parte técnica. Você faz só o que depende da sua conta: logins, permissões e colar o token no terminal.

## O que ele faz

```
pasta com slides + legenda.txt
        │  Claude confere tamanho, proporção e legenda
        ▼
sobe para a nuvem ──► "aguardando"
        │  você aprova, no chat ou no painel do celular
        ▼
"fila" ──► a cada 2 min a nuvem olha a agenda
        │  10 min antes: entrega as imagens à Meta
        ▼
no horário: publica no Instagram ──► copia para o Facebook (opcional)
```

- Foto, carrossel de até 10 slides, Reel e Reel de teste.
- Convite de collab para até 3 perfis.
- Horários livres sugeridos, com intervalo mínimo entre posts.
- Nada sai sem aprovação.
- Se a Meta falhar, tenta 6 vezes com espera crescente. Antes de repetir, confere o feed para não publicar duas vezes.
- Começa em modo seco: faz tudo, menos publicar, até você ligar.

## O que você precisa

| Item | Custo |
|---|---|
| Instagram profissional (Empresa ou Criador) ligado a uma Página do Facebook | grátis |
| Conta de desenvolvedor da Meta | grátis |
| Conta na Cloudflare | grátis |
| Node.js 22.13 ou mais novo, Python 3.10 ou mais novo e Git | grátis |
| Claude Code | plano pago do Claude |

## Guias

1. [Conta da Meta e token](docs/1-meta.md)
2. [Nuvem: Cloudflare](docs/2-cloudflare.md)
3. [Uso do dia a dia](docs/3-uso.md)
4. [Fluxo completo: da ideia ao post](docs/4-fluxo-completo.md)
5. [Problemas comuns](docs/problemas.md)

## Segurança

- Token e chave nunca vão para o chat nem para o GitHub. Ficam no cofre da Cloudflare e no arquivo `.env`, que o Git ignora.
- Quem tem a chave do painel consegue aprovar e cancelar posts. Trate como senha.
- As imagens enviadas ficam em um endereço público, difícil de adivinhar, porque a Meta precisa baixá-las. Somem em 40 dias. Não suba nada confidencial.

Projeto independente, sem vínculo com Meta, Cloudflare ou Anthropic. Licença MIT.
