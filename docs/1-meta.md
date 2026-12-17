# 1. Conta da Meta e token

Objetivo: ter um token que permita publicar no **seu** perfil. Leva de 20 a 40 minutos na primeira vez. Os nomes dos menus podem variar um pouco.

## Preparar o perfil

1. No Instagram, mude a conta para profissional: Configurações → Tipo de conta e ferramentas → Mudar para conta profissional.
2. Ligue o Instagram a uma Página do Facebook da qual você é administrador. Não tem Página? Crie uma com o nome do perfil.
3. Em [business.facebook.com](https://business.facebook.com), confira se a Página e o Instagram aparecem no seu portfólio empresarial. Se não, adicione os dois em Configurações → Contas.

## Criar o app

1. Entre em [developers.facebook.com](https://developers.facebook.com) e faça o cadastro de desenvolvedor.
2. Meus apps → Criar app. Escolha os casos de uso de **Instagram** (publicar conteúdo) e de **Página** (gerenciar a Página), e ligue o app ao seu portfólio.
3. No caso de uso do Instagram, escolha o caminho da **API com login do Facebook**. O outro, com login do Instagram, usa permissões diferentes e não funciona com este projeto.

Este app é só para você. Publicar no próprio perfil, com uma conta que tem função no app, em geral não exige a revisão da Meta. Publicar para clientes ou terceiros pode exigir.

## Gerar o token

Permissões para marcar, nos dois caminhos:

- `instagram_basic`
- `instagram_content_publish`
- `pages_show_list`
- `pages_read_engagement`
- `business_management`
- `pages_manage_posts` (só para copiar no Facebook)

Se a Meta recusar por falta de permissão e o seu acesso à Página vem do portfólio empresarial, gere o token de novo com `ads_management` e `ads_read` também. A documentação oficial pede as duas nesse caso.

### Caminho A: usuário do sistema (recomendado, não vence)

1. [Configurações do negócio](https://business.facebook.com/settings) → Usuários → Usuários do sistema → Adicionar, com função de administrador.
2. Atribuir ativos: dê controle total da **Página**, da **conta do Instagram** e do **app**.
3. Gerar token → escolha o app → validade **Nunca** → marque as permissões acima.
4. Copie o token e guarde em um gerenciador de senhas. Ele aparece uma vez só.

### Caminho B: Explorador da Graph API

1. Abra o [Explorador da Graph API](https://developers.facebook.com/tools/explorer/) e escolha o seu app.
2. Marque as permissões, clique em gerar token e autorize a Página e o Instagram certos.
3. Copie o token. Ele dura poucas horas, mas o `configurar.py` troca por um token de Página sem data de vencimento. Para isso, tenha à mão o ID e a chave secreta do app (Configurações do app → Básico).

Nos dois caminhos, o token pode cair se você trocar a senha, perder a função na Página ou remover o app. Aí é só gerar outro e rodar o `configurar.py` de novo.

**Nunca cole o token no chat do Claude.** Ele só entra no terminal, quando o `configurar.py` pedir.

Fontes: [publicação de conteúdo](https://developers.facebook.com/docs/instagram-platform/content-publishing) e [tokens de longa duração](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived).
