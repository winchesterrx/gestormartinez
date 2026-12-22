export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function formatDateBR(date: string | Date | null | undefined): string {
  if (!date) return "—";
  if (typeof date === "string") {
    const m = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeBR(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const TIPO_APLICACAO_LABELS: Record<string, string> = {
  WEB: "Web",
  DESKTOP: "Desktop",
  HIBRIDO: "Híbrido",
  A_VERIFICAR: "A verificar",
};

export const HOSPEDAGEM_LABELS: Record<string, string> = {
  SERVIDOR_PROPRIO: "Servidor Próprio",
  DATA_CENTER_FIORILLI: "Data Center Fiorilli",
  A_VERIFICAR: "A verificar",
};

export const FIREBIRD_LABELS: Record<string, string> = {
  "5.0": "FB 5.0",
  "3.0": "FB 3.0",
  "2.5": "FB 2.5",
  NAO_INFORMADO: "Não informado",
  A_VERIFICAR: "A verificar",
};

export const STATUS_MODULO_LABELS: Record<string, string> = {
  UTILIZA: "Utiliza",
  NAO_UTILIZA: "Não utiliza",
  A_VERIFICAR: "A verificar",
  NAO_SE_APLICA: "Não se aplica",
};

export const TIPO_ACESSO_LABELS: Record<string, string> = {
  ANYDESK: "AnyDesk",
  RDP: "Área de Trabalho Remota (RDP)",
  TEAMVIEWER: "TeamViewer",
  VNC: "VNC",
  VPN: "VPN",
  FIREBIRD: "Servidor Firebird",
  POSTGRESQL: "Servidor PostgreSQL",
  SERVIDOR_WEB: "Servidor Web",
  APP_ACS: "Aplicativo ACS",
  SISWEB: "SISWEB",
  SIEWEB: "SIEWEB",
  SASWEB: "SASWEB",
  SBB: "SBB",
  ESUS_PEC: "e-SUS PEC",
  ESTOQUE_PUBLICO: "Estoque Público",
  FTP_SFTP: "FTP / SFTP",
  BACKUP: "Backup",
  LINK_WEB: "Link Web",
  OUTRO: "Outro",
};

export const VALIDACAO_ACESSO_LABELS: Record<string, string> = {
  VALIDADO: "Validado",
  A_VERIFICAR: "A verificar",
  DESATUALIZADO: "Desatualizado",
  INDISPONIVEL: "Indisponível",
  INATIVO: "Inativo",
};

