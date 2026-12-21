import mysql from "mysql2/promise";
import fs from "fs";
import path from "path";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS entidades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(180) NOT NULL,
    nome_normalizado VARCHAR(180) NOT NULL,
    uf CHAR(2) NOT NULL DEFAULT 'SP',
    codigo_ibge VARCHAR(10) NULL,
    cep VARCHAR(12) NULL,
    logradouro VARCHAR(200) NULL,
    numero VARCHAR(30) NULL,
    complemento VARCHAR(120) NULL,
    bairro VARCHAR(120) NULL,
    cidade VARCHAR(120) NULL,
    maps_url VARCHAR(500) NULL,
    tipo ENUM('PREFEITURA','CONSORCIO','AUTARQUIA','CAMARA','INSTITUICAO_PUBLICA','OUTRO') NOT NULL DEFAULT 'PREFEITURA',
    situacao ENUM('ATIVO','INATIVO') NOT NULL DEFAULT 'ATIVO',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_entidade_norm_uf (nome_normalizado, uf),
    INDEX idx_entidade_nome (nome)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sistemas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sigla VARCHAR(10) NOT NULL,
    nome VARCHAR(80) NOT NULL,
    nome_completo VARCHAR(150) NOT NULL,
    descricao VARCHAR(255) NULL,
    icone VARCHAR(40) NOT NULL DEFAULT 'layers',
    cor VARCHAR(20) NOT NULL DEFAULT '#0284C7',
    ordem INT NOT NULL DEFAULT 1,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    UNIQUE KEY uq_sistema_sigla (sigla)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS tecnicos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(140) NOT NULL,
    email VARCHAR(160) NULL,
    telefone VARCHAR(40) NULL,
    avatar_url VARCHAR(255) NULL,
    cargo VARCHAR(100) NULL,
    especialidades TEXT NULL,
    sistemas_atendidos VARCHAR(100) NULL,
    situacao ENUM('ATIVO','INATIVO') NOT NULL DEFAULT 'ATIVO',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tecnico_nome (nome)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id INT NULL,
    nome VARCHAR(140) NOT NULL,
    login VARCHAR(80) NOT NULL,
    email VARCHAR(160) NULL,
    senha_hash VARCHAR(255) NOT NULL,
    perfil ENUM('ADMIN','LIDER','TECNICO','CONSULTA') NOT NULL DEFAULT 'TECNICO',
    permissoes_json TEXT NULL,
    situacao ENUM('ATIVO','INATIVO','BLOQUEADO') NOT NULL DEFAULT 'ATIVO',
    tentativas_login INT NOT NULL DEFAULT 0,
    bloqueado_ate DATETIME NULL,
    ultimo_acesso DATETIME NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_usuario_login (login),
    CONSTRAINT fk_usuario_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clientes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entidade_id INT NOT NULL,
    sistema_id INT NOT NULL,
    tipo_aplicacao ENUM('WEB','DESKTOP','HIBRIDO','A_VERIFICAR') NOT NULL DEFAULT 'A_VERIFICAR',
    hospedagem ENUM('SERVIDOR_PROPRIO','DATA_CENTER_FIORILLI','A_VERIFICAR') NOT NULL DEFAULT 'A_VERIFICAR',
    versao_firebird ENUM('5.0','3.0','2.5','NAO_INFORMADO','A_VERIFICAR') NOT NULL DEFAULT 'NAO_INFORMADO',
    versao_sistema VARCHAR(60) NULL,
    tecnico_responsavel_id INT NULL,
    situacao ENUM('ATIVO','INATIVO') NOT NULL DEFAULT 'ATIVO',
    observacoes TEXT NULL,
    origem_dados VARCHAR(80) NULL DEFAULT 'MANUAL',
    precisa_revisao TINYINT(1) NOT NULL DEFAULT 0,
    data_implantacao DATE NULL,
    data_ultima_revisao DATETIME NULL,
    versao INT NOT NULL DEFAULT 1,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    atualizado_por INT NULL,
    UNIQUE KEY uq_cliente_entidade_sistema (entidade_id, sistema_id),
    INDEX idx_cliente_sistema (sistema_id),
    INDEX idx_cliente_situacao (situacao),
    CONSTRAINT fk_cliente_entidade FOREIGN KEY (entidade_id) REFERENCES entidades(id) ON DELETE RESTRICT,
    CONSTRAINT fk_cliente_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE RESTRICT,
    CONSTRAINT fk_cliente_tecnico FOREIGN KEY (tecnico_responsavel_id) REFERENCES tecnicos(id) ON DELETE SET NULL,
    CONSTRAINT fk_cliente_usuario FOREIGN KEY (atualizado_por) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clientes_tecnicos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    tecnico_id INT NOT NULL,
    papel ENUM('PRINCIPAL','AUXILIAR','ESPECIALISTA_MODULO') NOT NULL DEFAULT 'AUXILIAR',
    observacao VARCHAR(200) NULL,
    UNIQUE KEY uq_cliente_tecnico (cliente_id, tecnico_id, papel),
    CONSTRAINT fk_ct_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_ct_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS modulos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sistema_id INT NOT NULL,
    nome VARCHAR(120) NOT NULL,
    nome_curto VARCHAR(50) NULL,
    descricao VARCHAR(255) NULL,
    grupo VARCHAR(60) NULL,
    ordem INT NOT NULL DEFAULT 1,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_modulo_sistema_nome (sistema_id, nome),
    CONSTRAINT fk_modulo_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clientes_modulos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    modulo_id INT NOT NULL,
    status ENUM('UTILIZA','NAO_UTILIZA','A_VERIFICAR','NAO_SE_APLICA') NOT NULL DEFAULT 'A_VERIFICAR',
    observacao VARCHAR(255) NULL,
    validado_em DATETIME NULL,
    validado_por INT NULL,
    UNIQUE KEY uq_cliente_modulo (cliente_id, modulo_id),
    INDEX idx_cm_status (status),
    CONSTRAINT fk_cm_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_cm_modulo FOREIGN KEY (modulo_id) REFERENCES modulos(id) ON DELETE RESTRICT,
    CONSTRAINT fk_cm_usuario FOREIGN KEY (validado_por) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS acessos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    descricao VARCHAR(180) NOT NULL,
    tipo ENUM(
      'ANYDESK','RDP','TEAMVIEWER','VNC','VPN',
      'FIREBIRD','POSTGRESQL','SERVIDOR_WEB','APP_ACS',
      'SISWEB','SIEWEB','SASWEB','SBB','ESUS_PEC',
      'ESTOQUE_PUBLICO','FTP_SFTP','BACKUP','LINK_WEB','OUTRO'
    ) NOT NULL DEFAULT 'OUTRO',
    categoria_link ENUM('SISTEMA_WEB','ESTOQUE_PUBLICO','LINK_INTERNO','LINK_EXTERNO','APLICATIVO','BACKUP','DOCUMENTACAO','OUTRO') NULL,
    nome_servidor VARCHAR(140) NULL,
    ip_interno VARCHAR(80) NULL,
    ip_externo VARCHAR(80) NULL,
    porta VARCHAR(20) NULL,
    host VARCHAR(200) NULL,
    id_remoto VARCHAR(120) NULL,
    usuario_acesso VARCHAR(120) NULL,
    credencial_criptografada TEXT NULL,
    url VARCHAR(500) NULL,
    observacoes TEXT NULL,
    status_validacao ENUM('VALIDADO','A_VERIFICAR','DESATUALIZADO','INDISPONIVEL','INATIVO') NOT NULL DEFAULT 'A_VERIFICAR',
    situacao ENUM('ATIVO','INATIVO') NOT NULL DEFAULT 'ATIVO',
    validado_em DATETIME NULL,
    validado_por INT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_acesso_cliente (cliente_id),
    INDEX idx_acesso_tipo (tipo),
    CONSTRAINT fk_acesso_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_acesso_validado_por FOREIGN KEY (validado_por) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS contatos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    nome VARCHAR(140) NOT NULL,
    cargo VARCHAR(100) NULL,
    setor VARCHAR(100) NULL,
    telefone VARCHAR(40) NULL,
    whatsapp VARCHAR(40) NULL,
    email VARCHAR(160) NULL,
    observacoes TEXT NULL,
    situacao ENUM('ATIVO','INATIVO') NOT NULL DEFAULT 'ATIVO',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_contato_cliente (cliente_id),
    CONSTRAINT fk_contato_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS pendencias (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NULL,
    sistema_id INT NULL,
    modulo_id INT NULL,
    categoria VARCHAR(60) NOT NULL DEFAULT 'SUPORTE',
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT NULL,
    prioridade ENUM('BAIXA','NORMAL','ALTA','URGENTE') NOT NULL DEFAULT 'NORMAL',
    responsavel_id INT NULL,
    data_abertura DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    prazo DATE NULL,
    status ENUM('ABERTA','EM_ANALISE','EM_ANDAMENTO','AGUARDANDO_CLIENTE','AGUARDANDO_PROGRAMACAO','AGUARDANDO_VALIDACAO','CONCLUIDA','CANCELADA') NOT NULL DEFAULT 'ABERTA',
    numero_chamado VARCHAR(60) NULL,
    publica TINYINT(1) NOT NULL DEFAULT 0,
    participantes_json TEXT NULL,
    observacoes TEXT NULL,
    data_conclusao DATETIME NULL,
    criado_por INT NULL,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pendencia_status (status),
    INDEX idx_pendencia_cliente (cliente_id),
    CONSTRAINT fk_pend_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL,
    CONSTRAINT fk_pend_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE SET NULL,
    CONSTRAINT fk_pend_modulo FOREIGN KEY (modulo_id) REFERENCES modulos(id) ON DELETE SET NULL,
    CONSTRAINT fk_pend_resp FOREIGN KEY (responsavel_id) REFERENCES tecnicos(id) ON DELETE SET NULL,
    CONSTRAINT fk_pend_criado_por FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS visitas_treinamentos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    sistema_id INT NULL,
    tecnico_id INT NULL,
    tipo_atividade ENUM('VISITA_TECNICA','TREINAMENTO','IMPLANTACAO','ACOMPANHAMENTO','SUPORTE_LOCAL','REUNIAO') NOT NULL DEFAULT 'VISITA_TECNICA',
    modalidade ENUM('PRESENCIAL','REMOTO','HIBRIDO') NOT NULL DEFAULT 'PRESENCIAL',
    data_atividade DATE NOT NULL,
    modulos_envolvidos VARCHAR(255) NULL,
    descricao TEXT NOT NULL,
    participantes TEXT NULL,
    orientacoes TEXT NULL,
    pendencias_identificadas TEXT NULL,
    necessita_retorno TINYINT(1) NOT NULL DEFAULT 0,
    proximo_acompanhamento DATE NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_visita_cliente (cliente_id),
    INDEX idx_visita_data (data_atividade),
    CONSTRAINT fk_visita_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_visita_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE SET NULL,
    CONSTRAINT fk_visita_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS base_conhecimento (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sistema_id INT NULL,
    modulo_id INT NULL,
    categoria VARCHAR(80) NOT NULL DEFAULT 'PROCEDIMENTO',
    titulo VARCHAR(220) NOT NULL,
    resumo VARCHAR(400) NULL,
    problema TEXT NULL,
    mensagem_erro TEXT NULL,
    causa TEXT NULL,
    solucao TEXT NOT NULL,
    passo_a_passo TEXT NULL,
    comandos_sql TEXT NULL,
    sql_destrutivo TINYINT(1) NOT NULL DEFAULT 0,
    versoes_compativeis VARCHAR(120) NULL,
    autor_id INT NULL,
    revisor_id INT NULL,
    versao INT NOT NULL DEFAULT 1,
    situacao ENUM('PUBLICADO','RASCUNHO','INATIVO') NOT NULL DEFAULT 'PUBLICADO',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_kb_sistema (sistema_id),
    INDEX idx_kb_situacao (situacao),
    CONSTRAINT fk_kb_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE SET NULL,
    CONSTRAINT fk_kb_modulo FOREIGN KEY (modulo_id) REFERENCES modulos(id) ON DELETE SET NULL,
    CONSTRAINT fk_kb_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    CONSTRAINT fk_kb_revisor FOREIGN KEY (revisor_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS bases_teste (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(160) NOT NULL,
    sistema_id INT NOT NULL,
    cliente_referencia_id INT NULL,
    versao_sistema VARCHAR(60) NULL,
    versao_firebird ENUM('5.0','3.0','2.5','NAO_INFORMADO','A_VERIFICAR') NOT NULL DEFAULT '5.0',
    ambiente VARCHAR(120) NULL,
    data_ultima_restauracao DATE NULL,
    data_ultima_atualizacao DATE NULL,
    responsavel_id INT NULL,
    intervalo_dias INT NOT NULL DEFAULT 30,
    prazo_revisao DATE NULL,
    observacoes TEXT NULL,
    situacao ENUM('ATUALIZADA','DESATUALIZADA','A_VERIFICAR','EM_MANUTENCAO','INATIVA') NOT NULL DEFAULT 'A_VERIFICAR',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bt_sistema FOREIGN KEY (sistema_id) REFERENCES sistemas(id) ON DELETE RESTRICT,
    CONSTRAINT fk_bt_cliente FOREIGN KEY (cliente_referencia_id) REFERENCES clientes(id) ON DELETE SET NULL,
    CONSTRAINT fk_bt_resp FOREIGN KEY (responsavel_id) REFERENCES tecnicos(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS atalhos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(140) NOT NULL,
    descricao VARCHAR(255) NULL,
    url VARCHAR(500) NOT NULL,
    icone VARCHAR(40) NOT NULL DEFAULT 'external-link',
    categoria VARCHAR(60) NOT NULL DEFAULT 'GERAL',
    ordem INT NOT NULL DEFAULT 1,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_atalho_titulo (titulo)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS historico (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NULL,
    usuario_nome VARCHAR(140) NOT NULL,
    operacao VARCHAR(60) NOT NULL,
    entidade VARCHAR(60) NOT NULL,
    registro_id VARCHAR(60) NULL,
    cliente_nome VARCHAR(180) NULL,
    sistema_sigla VARCHAR(10) NULL,
    campo VARCHAR(80) NULL,
    valor_anterior TEXT NULL,
    valor_novo TEXT NULL,
    origem VARCHAR(40) NOT NULL DEFAULT 'WEB',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_hist_data (criado_em),
    INDEX idx_hist_entidade (entidade, registro_id),
    INDEX idx_hist_usuario (usuario_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS importacoes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    arquivo_origem VARCHAR(255) NOT NULL,
    tipo_importacao VARCHAR(40) NOT NULL,
    usuario_id INT NULL,
    usuario_nome VARCHAR(140) NOT NULL,
    total_registros INT NOT NULL DEFAULT 0,
    registros_importados INT NOT NULL DEFAULT 0,
    duplicidades INT NOT NULL DEFAULT 0,
    divergencias INT NOT NULL DEFAULT 0,
    rejeitados INT NOT NULL DEFAULT 0,
    relatorio_json LONGTEXT NULL,
    resultado ENUM('CONCLUIDA','PARCIAL','ERRO') NOT NULL DEFAULT 'CONCLUIDA',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_imp_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS configuracoes (
    chave VARCHAR(80) PRIMARY KEY,
    valor TEXT NOT NULL,
    descricao VARCHAR(255) NULL,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS avisos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(180) NOT NULL,
    categoria ENUM('AVISO','ORIENTACAO') NOT NULL DEFAULT 'AVISO',
    conteudo TEXT NULL,
    passos_json LONGTEXT NULL,
    imagem_url LONGTEXT NULL,
    tipo ENUM('INFO','ALERTA','URGENTE','SUCESSO') NOT NULL DEFAULT 'INFO',
    fixado TINYINT(1) NOT NULL DEFAULT 0,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    autor_id INT NULL,
    autor_nome VARCHAR(140) NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_aviso_ativo (ativo, fixado, criado_em),
    CONSTRAINT fk_aviso_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clientes_checklists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    categoria ENUM('ATUALIZACAO','IMPLANTACAO','ROTINA') NOT NULL DEFAULT 'ATUALIZACAO',
    etapa VARCHAR(220) NOT NULL,
    concluido TINYINT(1) NOT NULL DEFAULT 0,
    concluido_por VARCHAR(140) NULL,
    concluido_em DATETIME NULL,
    observacao VARCHAR(255) NULL,
    ordem INT NOT NULL DEFAULT 1,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_chk_cliente (cliente_id, categoria),
    CONSTRAINT fk_chk_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clientes_versoes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    versao_anterior VARCHAR(60) NULL,
    versao_nova VARCHAR(60) NOT NULL,
    versao_firebird VARCHAR(20) NULL,
    tecnico_nome VARCHAR(140) NOT NULL,
    usuario_id INT NULL,
    observacoes TEXT NULL,
    data_atualizacao DATE NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ver_cliente (cliente_id, data_atualizacao),
    CONSTRAINT fk_ver_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_ver_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS viagens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    titulo VARCHAR(180) NOT NULL,
    objetivo VARCHAR(120) NOT NULL DEFAULT 'VISITA_PRESENCIAL',
    data_saida DATE NOT NULL,
    data_retorno DATE NULL,
    horario_saida VARCHAR(20) NULL,
    veiculo VARCHAR(120) NULL,
    veiculo_nome VARCHAR(120) NULL,
    veiculo_placa VARCHAR(20) NULL,
    paradas_json LONGTEXT NULL,
    equipe_json TEXT NOT NULL,
    orientacoes TEXT NULL,
    status ENUM('AGENDADA','EM_ANDAMENTO','CONCLUIDA','CANCELADA') NOT NULL DEFAULT 'AGENDADA',
    criado_por INT NULL,
    criado_por_nome VARCHAR(140) NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_viagem_data (data_saida, status),
    CONSTRAINT fk_viagem_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
    CONSTRAINT fk_viagem_criado FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS pendencias_timeline (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pendencia_id INT NOT NULL,
    usuario_id INT NULL,
    usuario_nome VARCHAR(140) NOT NULL,
    tipo ENUM('CRIACAO','STATUS','COMENTARIO','PARTICIPANTES','EDICAO') NOT NULL DEFAULT 'COMENTARIO',
    mensagem TEXT NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ptl_pend (pendencia_id, criado_em),
    CONSTRAINT fk_ptl_pendencia FOREIGN KEY (pendencia_id) REFERENCES pendencias(id) ON DELETE CASCADE,
    CONSTRAINT fk_ptl_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notificacoes_usuario (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NULL,
    tecnico_id INT NULL,
    tipo ENUM('NOVA_PENDENCIA','PENDENCIA_ATUALIZADA','NOVA_VIAGEM','VIAGEM_ATUALIZADA','GERAL') NOT NULL DEFAULT 'GERAL',
    titulo VARCHAR(200) NOT NULL,
    mensagem VARCHAR(500) NULL,
    referencia_id INT NULL,
    target_view VARCHAR(40) NOT NULL DEFAULT 'agenda',
    lida TINYINT(1) NOT NULL DEFAULT 0,
    criado_por_nome VARCHAR(140) NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_not_user (usuario_id, lida, criado_em),
    INDEX idx_not_tec (tecnico_id, lida, criado_em),
    CONSTRAINT fk_not_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    CONSTRAINT fk_not_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS ramais (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    setor VARCHAR(100) NOT NULL,
    ramal VARCHAR(40) NOT NULL,
    grupo_posicao ENUM('TOPO','SETOR','RODAPE') NOT NULL DEFAULT 'SETOR',
    ordem INT NOT NULL DEFAULT 0,
    observacao VARCHAR(200) NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ramais_pos (grupo_posicao, setor, ordem)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

const INITIAL_SISTEMAS = [
  { sigla: "SIS", nome: "Saúde", nome_completo: "Saúde — SIS / SISWEB", descricao: "Gestão Municipal de Saúde", icone: "heart-pulse", cor: "#0D9488", ordem: 1 },
  { sigla: "SIE", nome: "Ensino", nome_completo: "Ensino — SIE / SIEWEB", descricao: "Gestão Escolar e Ensino", icone: "graduation-cap", cor: "#2563EB", ordem: 2 },
  { sigla: "SAS", nome: "Social", nome_completo: "Assistência Social — SAS / SASWEB", descricao: "Gestão de Assistência Social", icone: "users", cor: "#D97706", ordem: 3 },
  { sigla: "SBB", nome: "Biblioteca", nome_completo: "Biblioteca — SBB", descricao: "Gestão de Biblioteca Pública", icone: "book-open", cor: "#7C3AED", ordem: 4 },
];

const INITIAL_MODULOS: Record<string, { nome: string; nome_curto: string; grupo: string }[]> = {
  SIS: [
    { nome: "Atenção Primária (e-SUS)", nome_curto: "Atenção Primária", grupo: "Atenção Básica" },
    { nome: "Vacinas — Exportação RNDS", nome_curto: "Vacinas RNDS", grupo: "Atenção Básica" },
    { nome: "Atendimento de Especialistas", nome_curto: "Especialistas", grupo: "Assistencial" },
    { nome: "UPA / Pronto Socorro", nome_curto: "UPA / PS", grupo: "Urgência" },
    { nome: "APAC", nome_curto: "APAC", grupo: "Faturamento" },
    { nome: "Transporte", nome_curto: "Transporte", grupo: "Apoio" },
    { nome: "Regulação", nome_curto: "Regulação", grupo: "Assistencial" },
    { nome: "Aplicativo ACS", nome_curto: "App ACS", grupo: "Atenção Básica" },
    { nome: "Farmácia", nome_curto: "Farmácia", grupo: "Assistência Farm." },
    { nome: "Exportação SI-BNAFAR", nome_curto: "SI-BNAFAR", grupo: "Assistência Farm." },
    { nome: "Exportação REDFM", nome_curto: "REDFM", grupo: "Assistência Farm." },
    { nome: "Estoque Público", nome_curto: "Estoque Público", grupo: "Assistência Farm." },
    { nome: "Hospital", nome_curto: "Hospital", grupo: "Urgência" },
    { nome: "Atende Convênio", nome_curto: "Convênio", grupo: "Faturamento" },
    { nome: "Laboratório", nome_curto: "Laboratório", grupo: "Apoio" },
    { nome: "Radiologia", nome_curto: "Radiologia", grupo: "Apoio" },
    { nome: "Faturamento BPA", nome_curto: "BPA", grupo: "Faturamento" },
  ],
  SIE: [
    { nome: "Secretaria", nome_curto: "Secretaria", grupo: "Acadêmico" },
    { nome: "Professor", nome_curto: "Professor", grupo: "Acadêmico" },
    { nome: "Merenda", nome_curto: "Merenda", grupo: "Operacional" },
    { nome: "Almoxarifado", nome_curto: "Almoxarifado", grupo: "Operacional" },
    { nome: "Transporte", nome_curto: "Transporte", grupo: "Operacional" },
    { nome: "e-Município", nome_curto: "e-Município", grupo: "Portal" },
  ],
  SAS: [
    { nome: "CRAS", nome_curto: "CRAS", grupo: "Proteção Básica" },
    { nome: "CREAS", nome_curto: "CREAS", grupo: "Proteção Especial" },
    { nome: "Fundo Social / Secretaria Social", nome_curto: "Fundo Social", grupo: "Gestão" },
    { nome: "Realiza Atendimentos", nome_curto: "Atendimentos", grupo: "Atendimento" },
    { nome: "Benefício Eventual", nome_curto: "Benef. Eventual", grupo: "Benefícios" },
  ],
  SBB: [
    { nome: "Cadastro de Obras", nome_curto: "Obras", grupo: "Acervo" },
    { nome: "Empréstimos", nome_curto: "Empréstimos", grupo: "Circulação" },
    { nome: "Multas", nome_curto: "Multas", grupo: "Circulação" },
    { nome: "Reservas Online", nome_curto: "Reservas Online", grupo: "Portal" },
  ],
};

const INITIAL_TECNICOS = [
  { nome: "Abner Fontes", cargo: "Líder do Setor", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "Gabriel Santos", cargo: "Técnico de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "Lyciani Alonso", cargo: "Técnica de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "Carlos Bueno", cargo: "Técnico de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "Rodrigo Faria", cargo: "Técnico de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "João Pedro", cargo: "Técnico de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
  { nome: "Miguel Nunes", cargo: "Técnico de Suporte", sistemas_atendidos: "SIS, SIE, SAS, SBB" },
];

const INITIAL_ATALHOS = [
  {
    titulo: "Webmail Martinez",
    descricao: "Acesso ao e-mail corporativo Martinez & Carvalho",
    url: "http://webmail.martinez.inf.br/",
    icone: "mail",
    categoria: "ROTINA",
    ordem: 1,
  },
  {
    titulo: "Gestor / Suporte Fiorilli",
    descricao: "Portal oficial de chamados (atualize o endereço permanente nas configurações se necessário)",
    url: "https://www.fiorilli.com.br/",
    icone: "headset",
    categoria: "ROTINA",
    ordem: 2,
  },
  {
    titulo: "Regras do e-SUS",
    descricao: "Regras do e-SUS — Documentação de registros Thrift e XSD por ficha.",
    url: "https://integracao.esusab.ufsc.br/ledi/documentacao/thrift-xsd.html",
    icone: "file-text",
    categoria: "DOCUMENTACAO",
    ordem: 3,
  },
];

export async function runMigrations(externalConn?: mysql.Connection) {
  loadEnvLocal();
  const conn =
    externalConn ||
    (await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      charset: "utf8mb4",
    }));

  try {
    console.log("Executando migrações no MySQL...");
    for (const stmt of SCHEMA_STATEMENTS) {
      await conn.execute(stmt);
    }

    // Migrações incrementais seguras (ADD COLUMN se não existir)
    const entidadeCols: [string, string][] = [
      ["cep", "VARCHAR(12) NULL"],
      ["logradouro", "VARCHAR(200) NULL"],
      ["numero", "VARCHAR(30) NULL"],
      ["complemento", "VARCHAR(120) NULL"],
      ["bairro", "VARCHAR(120) NULL"],
      ["cidade", "VARCHAR(120) NULL"],
      ["maps_url", "VARCHAR(500) NULL"],
    ];
    for (const [col, def] of entidadeCols) {
      const [colRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'entidades' AND COLUMN_NAME = ?`,
        [col]
      );
      const exists = Number((colRows as { cnt: number }[])[0]?.cnt || 0) > 0;
      if (!exists) {
        await conn.execute(`ALTER TABLE entidades ADD COLUMN ${col} ${def}`);
      }
    }

    const viagemCols: [string, string][] = [
      ["veiculo_nome", "VARCHAR(120) NULL"],
      ["veiculo_placa", "VARCHAR(20) NULL"],
      ["paradas_json", "LONGTEXT NULL"],
    ];
    for (const [col, def] of viagemCols) {
      const [colRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'viagens' AND COLUMN_NAME = ?`,
        [col]
      );
      const exists = Number((colRows as { cnt: number }[])[0]?.cnt || 0) > 0;
      if (!exists) {
        await conn.execute(`ALTER TABLE viagens ADD COLUMN ${col} ${def}`);
      }
    }

    const pendCols: [string, string][] = [
      ["publica", "TINYINT(1) NOT NULL DEFAULT 0"],
      ["participantes_json", "TEXT NULL"],
    ];
    for (const [col, def] of pendCols) {
      const [colRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pendencias' AND COLUMN_NAME = ?`,
        [col]
      );
      const exists = Number((colRows as { cnt: number }[])[0]?.cnt || 0) > 0;
      if (!exists) {
        await conn.execute(`ALTER TABLE pendencias ADD COLUMN ${col} ${def}`);
      }
    }

    const avisoCols: [string, string][] = [
      ["categoria", "ENUM('AVISO','ORIENTACAO') NOT NULL DEFAULT 'AVISO'"],
      ["passos_json", "LONGTEXT NULL"],
    ];
    for (const [col, def] of avisoCols) {
      const [colRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'avisos' AND COLUMN_NAME = ?`,
        [col]
      );
      const exists = Number((colRows as { cnt: number }[])[0]?.cnt || 0) > 0;
      if (!exists) {
        await conn.execute(`ALTER TABLE avisos ADD COLUMN ${col} ${def}`);
      }
    }

    const kbCols: [string, string][] = [
      ["tipo_registro", "ENUM('ARTIGO','ORIENTACAO') NOT NULL DEFAULT 'ARTIGO'"],
      ["passos_json", "LONGTEXT NULL"],
    ];
    for (const [col, def] of kbCols) {
      const [colRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'base_conhecimento' AND COLUMN_NAME = ?`,
        [col]
      );
      const exists = Number((colRows as { cnt: number }[])[0]?.cnt || 0) > 0;
      if (!exists) {
        await conn.execute(`ALTER TABLE base_conhecimento ADD COLUMN ${col} ${def}`);
      }
    }

    // Seed Sistemas
    for (const s of INITIAL_SISTEMAS) {
      await conn.execute(
        `INSERT INTO sistemas (sigla, nome, nome_completo, descricao, icone, cor, ordem)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE nome = VALUES(nome), nome_completo = VALUES(nome_completo), cor = VALUES(cor), ordem = VALUES(ordem)`,
        [s.sigla, s.nome, s.nome_completo, s.descricao, s.icone, s.cor, s.ordem]
      );
    }

    const [sysRows] = await conn.execute("SELECT id, sigla FROM sistemas");
    const sysMap = new Map<string, number>();
    for (const r of sysRows as { id: number; sigla: string }[]) {
      sysMap.set(r.sigla, r.id);
    }

    // Seed Módulos
    for (const [sigla, mods] of Object.entries(INITIAL_MODULOS)) {
      const sysId = sysMap.get(sigla);
      if (!sysId) continue;
      for (let i = 0; i < mods.length; i++) {
        const m = mods[i];
        await conn.execute(
          `INSERT INTO modulos (sistema_id, nome, nome_curto, grupo, ordem)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE nome_curto = VALUES(nome_curto), grupo = VALUES(grupo), ordem = VALUES(ordem)`,
          [sysId, m.nome, m.nome_curto, m.grupo, i + 1]
        );
      }
    }

    // Seed Técnicos (sem senhas fixas!)
    for (const t of INITIAL_TECNICOS) {
      await conn.execute(
        `INSERT IGNORE INTO tecnicos (nome, cargo, sistemas_atendidos) VALUES (?, ?, ?)`,
        [t.nome, t.cargo, t.sistemas_atendidos]
      );
    }

    // Seed Atalhos
    for (const a of INITIAL_ATALHOS) {
      await conn.execute(
        `INSERT IGNORE INTO atalhos (titulo, descricao, url, icone, categoria, ordem) VALUES (?, ?, ?, ?, ?, ?)`,
        [a.titulo, a.descricao, a.url, a.icone, a.categoria, a.ordem]
      );
    }

    // Seed Configuracao de rotina
    await conn.execute(
      `INSERT IGNORE INTO configuracoes (chave, valor, descricao) VALUES (?, ?, ?)`,
      [
        "mensagem_rotina_diaria",
        "Verifique diariamente o Webmail e o Gestor Fiorilli. Mantenha as bases de teste atualizadas.",
        "Mensagem exibida no painel inicial",
      ]
    );

    console.log("Migração e dados iniciais aplicados com sucesso!");
  } finally {
    if (!externalConn) {
      await conn.end();
    }
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Erro na migração:", err);
      process.exit(1);
    });
}
