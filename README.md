# Central de Gestão Técnica — FIORILLI | MARTINEZ & CARVALHO

Aplicação web corporativa interna desenvolvida em **Next.js 15 (React 19 + TypeScript + Tailwind CSS)** com **API REST Node.js** e banco de dados **MySQL** (hospedado na UOL Host), pronta para versionamento no **GitHub** e publicação direta na **Vercel**.

---

## Arquitetura e Segurança

- **Frontend:** React 19 + TypeScript + Tailwind CSS + Lucide Icons, responsivo (Full HD, 1366×768, tablet e celular).
- **Backend:** Next.js App Router API Routes (Node.js serverless/edge-ready para Vercel), validação com `zod` e consultas 100% parametrizadas com `mysql2/promise`.
- **Banco de Dados:** MySQL (`abnermartinez.mysql.uhserver.com`) com 18 tabelas relacionais em `UTF8MB4`, integridade referencial, chaves únicas e controle de concorrência otimista (`versao`).
- **Autenticação:** Sessão assinada com HMAC-SHA256 em cookie `HttpOnly` + `SameSite=Lax` + `Secure` em produção, senhas com hash `scrypt` + salt individual, bloqueio após 5 tentativas inválidas e tela de **Configuração Inicial Segura** (nenhuma senha padrão existe no código-fonte).
- **Cofre de Credenciais:** Senhas de AnyDesk, RDP, banco e servidores são criptografadas em repouso com **AES-256-GCM** usando `ENCRYPTION_KEY` (variável de ambiente fora do banco). Nunca são enviadas na listagem geral, nunca vão para HTML/logs/PDF/Excel e toda revelação é registrada na auditoria.
- **Auditoria Imutável:** Todas as operações (inclusão, edição, módulos, acessos, revelação de credenciais, login/logout, importações) são registradas em `historico` e exibidas no horário de Brasília (`America/Sao_Paulo`).

---

## Como Executar Localmente

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env.local` e preencha suas credenciais do MySQL e chaves secretas:
   ```bash
   # Gerar chaves seguras:
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Execute as migrações e carga inicial (sistemas, 32 módulos oficiais, equipe e atalhos):
   ```bash
   npm run db:migrate
   ```
4. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
5. Acesse `http://localhost:3000`. No primeiro acesso, a tela de **Configuração Inicial** criará a conta administrativa (Abner Fontes) com a senha escolhida por você.

---

## Como Publicar no GitHub + Vercel

1. **GitHub:**
   - Inicialize o repositório (`git init`) e faça commit.
   - **Importante:** O arquivo `.env.local` já está no `.gitignore` — **nunca** envie senhas ou chaves para o GitHub.
2. **Vercel:**
   - Importe o repositório GitHub na Vercel (framework detectado automaticamente: **Next.js**).
   - Em **Settings → Environment Variables**, adicione:
     - `DB_HOST`
     - `DB_PORT` (`3306`)
     - `DB_NAME`
     - `DB_USER`
     - `DB_PASSWORD`
     - `SESSION_SECRET` (64 chars hex)
     - `ENCRYPTION_KEY` (64 chars hex — **faça backup seguro desta chave!**)
     - `NEXT_PUBLIC_APP_VERSION` (`1.0.0`)
   - Clique em **Deploy**. A Vercel fornecerá HTTPS automático!

> **Atenção (UOL Host):** Certifique-se de que o painel da UOL Host permite conexões externas ao MySQL a partir dos IPs da Vercel (ou acesso externo liberado para o usuário do banco).

