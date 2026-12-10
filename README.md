# Painel de Vagas — Professor de Apoio

Painel público que mostra, em tempo real, as vagas de professor de apoio que **ainda restam** na contratação.
O administrador cadastra as vagas e vai **dando baixa** conforme são escolhidas; elas somem do painel na hora.

- `index.html`: painel público (link para os candidatos / tela de TV: `index.html?tv`)
- `admin.html`: área do administrador (cadastrar, importar da planilha, dar baixa, desfazer, excluir)
- `supabase/schema.sql`: banco de dados (tabelas + regras de segurança)
- `assets/config.js`: onde ficam a URL e a chave pública do Supabase

Sem o Supabase configurado, o site roda em **modo demonstração** (dados só no navegador).

## Colocar no ar com banco de dados (≈10 min)

1. **Criar o banco**: em <https://supabase.com>, crie um projeto (plano gratuito).
2. **Criar as tabelas**: *SQL Editor → New query*, cole o conteúdo de `supabase/schema.sql`,
   troque `admin@exemplo.com` (última linha) pelo e-mail do administrador e clique em **Run**.
3. **Criar o login do admin**: *Authentication → Users → Add user*, com o mesmo e-mail e uma senha.
   (Recomendado: *Authentication → Sign In / Providers → desligar "Allow new users to sign up"*.)
4. **Ligar o site ao banco**: em *Project Settings → API*, copie a **Project URL** e a chave **anon public**
   e cole em `assets/config.js`.
5. **Publicar**: o site é servido pelo GitHub Pages (Settings → Pages). Cada push atualiza o link.

## Como usar no dia
- Antes: cadastre as vagas (uma a uma ou colando da planilha: *Código · Escola · Regional · Turno · Carga · Observação*).
- Durante: abra o painel público num telão (botão **Modo TV**) e divulgue o link; na área do admin clique
  **Dar baixa** em cada vaga escolhida (o nome de quem escolheu é opcional e só o admin vê).
- Errou? **Desfazer** volta a vaga para disponível.

## Segurança
- Qualquer pessoa pode **ver** as vagas; só e-mails da tabela `admins` conseguem **alterar**.
- A chave *anon* é pública por natureza; a proteção está nas regras (RLS) do `schema.sql`.
