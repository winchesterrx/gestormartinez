import type { Perfil, Permissoes } from "@/lib/security/permissions";

export interface UserSession {
  id: number;
  tecnicoId: number | null;
  nome: string;
  login: string;
  email: string | null;
  perfil: Perfil;
  permissoes: Permissoes;
  situacao: string;
}

export interface SistemaItem {
  id: number;
  sigla: "SIS" | "SIE" | "SAS" | "SBB";
  nome: string;
  nome_completo: string;
  descricao: string | null;
  icone: string;
  cor: string;
  ordem: number;
  total_ativos?: number;
  total_inativos?: number;
  total_web?: number;
  total_desktop?: number;
  total_datacenter?: number;
  total_proprio?: number;
}

export interface ModuloItem {
  id: number;
  sistema_id: number;
  nome: string;
  nome_curto: string | null;
  descricao: string | null;
  grupo: string | null;
  ordem: number;
  ativo: number;
}

export interface ClienteRow {
  id: number;
  entidade_id: number;
  entidade_nome: string;
  entidade_nome_normalizado: string;
  uf: string;
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  maps_url?: string | null;
  tipo_entidade: string;
  sistema_id: number;
  sistema_sigla: "SIS" | "SIE" | "SAS" | "SBB";
  sistema_nome: string;
  tipo_aplicacao: string;
  hospedagem: string;
  versao_firebird: string;
  versao_sistema: string | null;
  tecnico_responsavel_id: number | null;
  tecnico_nome: string | null;
  situacao: "ATIVO" | "INATIVO";
  observacoes: string | null;
  precisa_revisao: number;
  versao: number;
  atualizado_em: string;
  total_acessos: number;
  acessos_validados: number;
  acessos_pendentes: number;
  modulos: Record<number, string>;
}

export interface AcessoItem {
  id: number;
  cliente_id: number;
  entidade_id?: number;
  cliente_nome?: string;
  cliente_uf?: string;
  sistema_sigla?: string;
  sistema_nome?: string;
  descricao: string;
  tipo: string;
  categoria_link: string | null;
  nome_servidor: string | null;
  ip_interno: string | null;
  ip_externo: string | null;
  porta: string | null;
  host: string | null;
  id_remoto: string | null;
  usuario_acesso: string | null;
  tem_credencial: number | boolean;
  url: string | null;
  observacoes: string | null;
  status_validacao: string;
  situacao: string;
  validado_em: string | null;
  atualizado_em: string;
}

export interface TecnicoItem {
  id: number;
  nome: string;
  email: string | null;
  telefone: string | null;
  cargo: string | null;
  especialidades: string | null;
  sistemas_atendidos: string | null;
  situacao: string;
  usuario_id?: number | null;
  usuario_login?: string | null;
  usuario_perfil?: Perfil | null;
  usuario_situacao?: string | null;
  usuario_permissoes?: string | null;
  usuario_ultimo_acesso?: string | null;
  total_clientes?: number;
  pendencias_abertas?: number;
  pendencias_concluidas?: number;
  total_visitas?: number;
}

export interface AtalhoItem {
  id: number;
  titulo: string;
  descricao: string | null;
  url: string;
  icone: string;
  categoria: string;
  ordem: number;
}

export interface AvisoItem {
  id: number;
  titulo: string;
  categoria?: "AVISO" | "ORIENTACAO";
  conteudo: string | null;
  passos?: string[];
  imagem_url: string | null;
  tipo: "INFO" | "ALERTA" | "URGENTE" | "SUCESSO";
  fixado: number;
  autor_nome: string;
  criado_em: string;
}

export type ActiveView =
  | "dashboard"
  | "SIS"
  | "SIE"
  | "SAS"
  | "SBB"
  | "acessos"
  | "equipe"
  | "agenda"
  | "pendencias"
  | "visitas"
  | "conhecimento"
  | "bases-teste"
  | "historico"
  | "importacao"
  | "administracao";

