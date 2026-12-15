import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { queryOne, execute } from "@/lib/db/pool";
import { encryptSecret } from "@/lib/security/crypto";
import { isValidHttpUrl } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

const patchSchema = z.object({
  descricao: z.string().min(2).max(180).optional(),
  tipo: z
    .enum([
      "ANYDESK", "RDP", "TEAMVIEWER", "VNC", "VPN",
      "FIREBIRD", "POSTGRESQL", "SERVIDOR_WEB", "APP_ACS",
      "SISWEB", "SIEWEB", "SASWEB", "SBB", "ESUS_PEC",
      "ESTOQUE_PUBLICO", "FTP_SFTP", "BACKUP", "LINK_WEB", "OUTRO",
    ])
    .optional(),
  categoria_link: z
    .enum([
      "SISTEMA_WEB", "ESTOQUE_PUBLICO", "LINK_INTERNO", "LINK_EXTERNO",
      "APLICATIVO", "BACKUP", "DOCUMENTACAO", "OUTRO",
    ])
    .nullable()
    .optional(),
  nome_servidor: z.string().max(140).nullable().optional(),
  ip_interno: z.string().max(80).nullable().optional(),
  ip_externo: z.string().max(80).nullable().optional(),
  porta: z.string().max(20).nullable().optional(),
  host: z.string().max(200).nullable().optional(),
  id_remoto: z.string().max(120).nullable().optional(),
  usuario_acesso: z.string().max(120).nullable().optional(),
  credencial: z.string().max(500).nullable().optional(),
  url: z.string().max(500).nullable().optional(),
  observacoes: z.string().max(3000).nullable().optional(),
  status_validacao: z
    .enum(["VALIDADO", "A_VERIFICAR", "DESATUALIZADO", "INDISPONIVEL", "INATIVO"])
    .optional(),
  situacao: z.enum(["ATIVO", "INATIVO"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("alterar_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const acessoId = Number(id);

  const existing = await queryOne<{
    id: number;
    descricao: string;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT a.id, a.descricao, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM acessos a
     JOIN clientes c ON c.id = a.cliente_id
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE a.id = ?`,
    [acessoId]
  );

  if (!existing) {
    return NextResponse.json({ error: "Acesso não encontrado." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.url && d.url.trim() !== "" && !isValidHttpUrl(d.url.trim())) {
    return NextResponse.json(
      { error: "A URL informada deve começar com http:// ou https://" },
      { status: 400 }
    );
  }

  const fields: string[] = [];
  const params: unknown[] = [];

  const mapCols: [string, unknown][] = [
    ["descricao", d.descricao?.trim()],
    ["tipo", d.tipo],
    ["categoria_link", d.categoria_link],
    ["nome_servidor", d.nome_servidor],
    ["ip_interno", d.ip_interno],
    ["ip_externo", d.ip_externo],
    ["porta", d.porta],
    ["host", d.host],
    ["id_remoto", d.id_remoto],
    ["usuario_acesso", d.usuario_acesso],
    ["url", d.url !== undefined ? d.url?.trim() || null : undefined],
    ["observacoes", d.observacoes],
    ["status_validacao", d.status_validacao],
    ["situacao", d.situacao],
  ];

  for (const [col, val] of mapCols) {
    if (val !== undefined) {
      fields.push(`${col} = ?`);
      params.push(val);
    }
  }

  if (d.status_validacao === "VALIDADO") {
    fields.push("validado_em = NOW()", "validado_por = ?");
    params.push(auth.user.id);
  }

  let changedCred = false;
  if (d.credencial !== undefined && d.credencial !== null && d.credencial.length > 0) {
    fields.push("credencial_criptografada = ?");
    params.push(encryptSecret(d.credencial));
    changedCred = true;
  }

  if (fields.length > 0) {
    params.push(acessoId);
    await execute(`UPDATE acessos SET ${fields.join(", ")} WHERE id = ?`, params);
  }

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: changedCred ? "ALTERACAO_CREDENCIAL" : "ALTERACAO_ACESSO",
    entidade: "ACESSOS",
    registroId: acessoId,
    clienteNome: existing.entidade_nome,
    sistemaSigla: existing.sistema_sigla,
    campo: d.descricao || existing.descricao,
    valorNovo: changedCred ? "Credencial atualizada [PROTEGIDO]" : "Dados atualizados",
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("excluir_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const acessoId = Number(id);

  const existing = await queryOne<{
    id: number;
    descricao: string;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT a.id, a.descricao, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM acessos a
     JOIN clientes c ON c.id = a.cliente_id
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE a.id = ?`,
    [acessoId]
  );

  if (!existing) {
    return NextResponse.json({ error: "Acesso não encontrado." }, { status: 404 });
  }

  await execute("DELETE FROM acessos WHERE id = ?", [acessoId]);

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "EXCLUSAO_ACESSO",
    entidade: "ACESSOS",
    registroId: acessoId,
    clienteNome: existing.entidade_nome,
    sistemaSigla: existing.sistema_sigla,
    valorAnterior: existing.descricao,
  });

  return NextResponse.json({ ok: true });
}

