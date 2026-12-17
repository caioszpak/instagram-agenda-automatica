# 4. Fluxo completo: da ideia ao post

A agenda é a última parte. Este é o caminho inteiro, para montar com o Claude aos poucos, uma etapa de cada vez.

| Etapa | Quem faz | Como |
|---|---|---|
| 1. Pauta | Claude | todo dia, busca notícias e temas do nicho em fontes que você listou e sugere poucas opções, cada uma com fonte e título |
| 2. Escolha | você | responde com o número da pauta |
| 3. Texto | Claude | confere a fonte original, escreve slides e legenda no seu tom |
| 4. Arte | Claude ou você | slides a partir de um modelo fixo, ou exportados do Canva |
| 5. Conferência | Claude e script | tamanho, ortografia, fonte, imagem repetida, texto cortado |
| 6. Agenda | Claude | `agenda.py add`; o post fica aguardando |
| 7. Aprovação | você | painel ou chat |
| 8. Publicação | nuvem | no horário, com o computador desligado |
| 9. Medição | Claude | uma vez por semana, olha o que rendeu e ajusta as regras |

## Como montar

1. **Escreva as regras do perfil.** Peça: "me entreviste e acrescente ao CLAUDE.md as regras do meu perfil: nicho, público, tom, cores, fontes, o que nunca publicar, fontes confiáveis". É o que mais muda o resultado.
2. **Fixe um modelo de slide.** Peça um modelo em HTML com as suas cores e fontes, gerado em 1080x1350 pelo Playwright. O Claude passa a trocar só texto e foto.
3. **Automatize a pauta.** Peça ao Claude uma tarefa diária, no agendador do Windows, no cron do Mac ou nas tarefas agendadas do próprio Claude. Ela entrega sugestões e nunca publica.
4. **Transforme correção em regra.** Corrigiu a mesma coisa três vezes? Peça para gravar no CLAUDE.md, ou para virar uma trava no script.

## Princípios que evitam dor de cabeça

- **IA cria, código publica.** A publicação não usa IA: é previsível e não gasta o seu plano.
- **Uma agenda só.** Dois agendadores geram post dobrado.
- **Nada sai sem aprovação.** A pauta pode errar; a aprovação é o filtro.
- **Conferência por script.** O que um programa consegue checar não depende de atenção.
- **Um botão de parar.** `MODO` em `desligado` para tudo.
- **Foto e texto dos outros:** use com direito ou licença, e dê o crédito.
