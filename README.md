# Painel de vagas da contratação

Painel público que mostra, ao vivo, as vagas que **ainda restam** no dia da contratação.
As vagas vêm dos editais divulgados no portal do Estado (Quadro de Pessoal). Na véspera, o administrador
importa essas vagas e, no dia, vai **dando baixa** conforme são escolhidas: elas somem do painel para todo mundo.

| Arquivo | Para que serve |
|---|---|
| `index.html` | Painel público (link para os candidatos; telão: `index.html?tv`) |
| `admin.html` | Área do administrador: importar, dar baixa, desfazer, editar, exportar, apagar tudo |
| `assets/config.js` | URL e chave pública do Supabase, título e subtítulo do painel |
| `assets/db.js` | Acesso ao banco (Supabase) ou modo demonstração |
| `assets/importar.js` | Leitura da tabela do portal, do Excel ou de CSV |
| `supabase/schema.sql` | Tabelas e regras de segurança do banco |
| `render.yaml` | Configuração da hospedagem no Render (site estático) |
| `.github/workflows/manter-banco-ativo.yml` | Consulta o banco a cada 3 dias para o Supabase grátis não pausar |

Sem o Supabase configurado, o site roda em **modo demonstração** (dados de exemplo, salvos só no navegador).

## 1. Banco de dados (Supabase, plano grátis)

1. Em <https://supabase.com>, crie um projeto.
2. **SQL Editor → New query**: cole `supabase/schema.sql`, troque `admin@exemplo.com` (último item) pelo
   e-mail do administrador e clique em **Run**. Pode rodar de novo depois sem perder dados.
3. **Authentication → Users → Add user**: crie o login com o mesmo e-mail e uma senha (marque *Auto Confirm User*).
4. **Authentication → Sign In / Providers**: desligue *Allow new users to sign up*.
5. **Project Settings → API**: copie a **Project URL** e a chave **anon public** para `assets/config.js`
   e envie para o GitHub. A chave anon é pública por natureza; quem protege os dados são as regras do `schema.sql`.

Para mais de um administrador: repita a linha `insert into public.admins ...` com cada e-mail e crie um usuário para cada.

## 2. Hospedagem (Render, plano grátis)

1. Em <https://render.com>: **New → Static Site** e escolha este repositório.
2. **Build Command**: em branco. **Publish Directory**: `.`
3. **Create Static Site**. O link fica `https://<nome>.onrender.com`.

Site estático no Render **não dorme**. Cada envio ao GitHub atualiza o site sozinho.
(Alternativa: **New → Blueprint**, que usa o `render.yaml`.)

## 3. Antes do dia

- **Importar as vagas**: no portal do Estado, filtre os editais, selecione a tabela de resultado com o mouse,
  copie e cole em **Importar vagas**. Quando um edital lista vários conteúdos, cada conteúdo vira uma vaga
  (dá para desligar). Também aceita colar do Excel ou um arquivo `.csv`; as colunas são reconhecidas pelo nome
  (Código, Escola, Município, Regional, Conteúdo, Categoria, Nível, Turno, Carga, Início, Fim, Local, Data,
  Horário, Telefone, Observação, Quantidade).
- Confira a pré-visualização, importe e complete o que faltar em **Editar** (por exemplo, local e horário de comparecimento).
- **Teste**: depois do teste, **Exportar planilha** e **Apagar todas** para carregar as vagas definitivas.
- **Véspera**: abra o painel e o admin para confirmar que o banco está ativo.

## 4. No dia

- Divulgue o link do painel e abra-o no telão (botão **Modo telão**: tela cheia com rolagem automática).
- No admin, digite o código da vaga e aperte **Enter** para dar baixa (o nome de quem escolheu é opcional e só o admin vê).
- Errou? O aviso de baixa tem **Desfazer**; ou filtre por *Escolhidas* e clique em *Desfazer*.
- No fim, **Exportar planilha (CSV)**: todas as vagas, horário da escolha e nome.

O painel público consulta o banco a cada 15 segundos (10 no telão), sem limite de pessoas conectadas.
O admin recebe as mudanças na hora.

## Se algo der errado

| Situação | O que fazer |
|---|---|
| Painel mostra "Sem conexão" | Verifique a internet. Se for o banco: Supabase → projeto → **Restore project** (não perde dados) |
| Admin diz "sem permissão" | O e-mail do login não está na tabela `admins`: rode o item 6 do `schema.sql` com esse e-mail |
| E-mail de "workflow falhou" do GitHub | A rotina não conseguiu falar com o banco: veja se o projeto do Supabase está pausado |
| Vaga baixada por engano | *Escolhidas* → *Desfazer* |

## Segurança

- Qualquer pessoa pode **ver** as vagas; só e-mails da tabela `admins` conseguem **alterar**.
- O nome de quem escolheu fica numa tabela que só o administrador lê.
- O `schema.sql` foi testado num PostgreSQL com a mesma estrutura de permissões do Supabase.
