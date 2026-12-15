import { execute } from "@/lib/db/pool";

export interface AuditEntry {
  usuarioId?: number | null;
  usuarioNome: string;
  operacao: string;
  entidade: string;
  registroId?: string | number | null;
  clienteNome?: string | null;
  sistemaSigla?: string | null;
  campo?: string | null;
  valorAnterior?: string | null;
  valorNovo?: string | null;
  origem?: string;
}

const SENSITIVE_FIELDS = ["senha", "password", "credencial", "secret", "token"];

function sanitizeAuditValue(campo: string | null | undefined, val: string | null | undefined): string | null {
  if (val === undefined || val === null) return null;
  if (campo && SENSITIVE_FIELDS.some((s) => campo.toLowerCase().includes(s))) {
    return "[PROTEGIDO]";
  }
  return String(val).slice(0, 2000);
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await execute(
      `INSERT INTO historico
        (usuario_id, usuario_nome, operacao, entidade, registro_id, cliente_nome, sistema_sigla, campo, valor_anterior, valor_novo, origem)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.usuarioId ?? null,
        entry.usuarioNome,
        entry.operacao,
        entry.entidade,
        entry.registroId != null ? String(entry.registroId) : null,
        entry.clienteNome ?? null,
        entry.sistemaSigla ?? null,
        entry.campo ?? null,
        sanitizeAuditValue(entry.campo, entry.valorAnterior),
        sanitizeAuditValue(entry.campo, entry.valorNovo),
        entry.origem || "WEB",
      ]
    );
  } catch (err) {
    // Nunca quebra a operação principal por falha secundária, mas registra no log técnico do servidor
    console.error("[AUDIT ERROR]", err);
  }
}

