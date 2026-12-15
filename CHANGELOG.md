# CHANGELOG — Central de Gestão Técnica

## [1.0.0] — 2026-12-15
### Adicionado
- Arquitetura completa Full Stack em **Next.js 15 + React 19 + TypeScript + Tailwind CSS + MySQL**.
- 18 tabelas relacionais no MySQL (UOL Host) com carga inicial dos 4 sistemas (`SIS`, `SIE`, `SAS`, `SBB`), 32 módulos oficiais (17 Saúde, 6 Ensino, 5 Social, 4 Biblioteca — sem coluna `SISWEB` como módulo), equipe técnica inicial e atalhos rápidos.
- Autenticação segura sem senhas fixas no código, tela de configuração inicial do administrador, bloqueio temporário por tentativas inválidas e troca de senha.
- Perfis (`ADMIN`, `LIDER`, `TECNICO`, `CONSULTA`) e permissões granulares por funcionalidade.
- Cofre de credenciais com criptografia **AES-256-GCM**, revelação sob demanda com auditoria e separação de links em seção própria.
- Dashboard gerencial com indicadores dinâmicos, 4 cartões de sistemas, equipe técnica abaixo dos cartões, atalhos rápidos na página inicial e mensagem de rotina diária.
- Tabelas comparativas por sistema com cabeçalho e primeira coluna fixos, etiquetas discretas (`WEB | DC FIORILLI | FB 5.0`), linha compacta com apenas botão **Acesso** e menu de três pontos (`...`), modo de edição rápida em lote, filtros combinados sem distinção de acentos e controle de concorrência otimista.
- Ficha completa do cliente com 7 abas e exportação de resumo PDF sem credenciais.
- Exportação corporativa em **PDF (paisagem)** e **Excel (.xlsx)** por sistema.
- Módulos operacionais: Central de Acessos, Equipe Técnica, Pendências (Lista + Kanban), Visitas e Treinamentos, Base de Conhecimento (com alerta de SQL destrutivo), Bases de Teste, Histórico/Auditoria, Importação Administrativa (HTML V19/V21 e Favoritos) e Administração.

