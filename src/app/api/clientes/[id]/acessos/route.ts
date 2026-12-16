import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, execute } from "@/lib/db/pool";
import { encryptSecret } from "@/lib/security/crypto";
import { isValidHttpUrl } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

const createAcessoSchema = z.object({
  descricao: z.string().min(2, "Informe a descrição do acesso").max(180),
  tipo: z.enum([
    "ANYDESK", "RDP", "TEAMVIEWER", "VNC", "VPN",
    "FIREBIRD", "POSTGRESQL", "SERVIDOR_WEB", "APP_ACS",
    "SISWEB", "SIEWEB", "SASWEB", "SBB", "ESUS_PEC",
    "ESTOQUE_PUBLICO", "FTP_SFTP", "BACKUP", "LINK_WEB", "OUTRO",
  ]),
  categoria_link: z
    .enum([
      "SISTEMA_WEB", "ESTOQUE_PUBLICO", "LINK_INTERNO", "LINK_EXTERNO",
      "APLICATIVO", "BACKUP", "DOCUMENTACAO", "OUTRO",
    ])
    .optional()
    .nullable(),
  nome_servidor: z.string().max(140).optional().nullable(),
  ip_interno: z.string().max(80).optional().nullable(),
  ip_externo: z.string().max(80).optional().nullable(),
  porta: z.string().max(20).optional().nullable(),
  host: z.string().max(200).optional().nullable(),
  id_remoto: z.string().max(120).optional().nullable(),
  usuario_acesso: z.string().max(120).optional().nullable(),
  credencial: z.string().max(500).optional().nullable(),
  url: z.string().max(500).optional().nullable(),
  observacoes: z.string().max(3000).optional().nullable(),
  status_validacao: z
    .enum(["VALIDADO", "A_VERIFICAR", "DESATUALIZADO", "INDISPONIVEL", "INATIVO"])
    .default("A_VERIFICAR"),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("consultar_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const cli = await queryOne<{ entidade_nome: string; sistema_sigla: string }>(
    `SELECT e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );

  const acessos = await query(
    `SELECT id, cliente_id, descricao, tipo, categoria_link, nome_servidor,
            ip_interno, ip_externo, porta, host, id_remoto, usuario_acesso,
            (credencial_criptografada IS NOT NULL AND credencial_criptografada != '') AS tem_credencial,
            url, observacoes, status_validacao, situacao, validado_em, atualizado_em
     FROM acessos
     WHERE cliente_id = ?
     ORDER BY situacao ASC, id ASC`,
    [clienteId]
  );

  // Registra em auditoria quem abriu o painel de AnyDesk / Área Remota / Acessos deste cliente
  if (cli) {
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "VISUALIZACAO_ACESSOS",
      entidade: "ACESSOS",
      registroId: clienteId,
      clienteNome: cli.entidade_nome,
      sistemaSigla: cli.sistema_sigla,
      campo: "Painel de Acessos",
      valorNovo: `Visualizou ${acessos.length} acesso(s) (AnyDesk / Área Remota / Links)`,
    });
  }

  return NextResponse.json({ acessos });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("alterar_credenciais");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const cli = await queryOne<{ entidade_nome: string; sistema_sigla: string }>(
    `SELECT e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );
  if (!cli) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = createAcessoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados de acesso inválidos." },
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

  const encrypted =
    d.credencial && d.credencial.length > 0 ? encryptSecret(d.credencial) : null;

  const res = await execute(
    `INSERT INTO acessos
      (cliente_id, descricao, tipo, categoria_link, nome_servidor, ip_interno, ip_externo,
       porta, host, id_remoto, usuario_acesso, credencial_criptografada, url, observacoes,
       status_validacao, validado_em, validado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clienteId,
      d.descricao.trim(),
      d.tipo,
      d.categoria_link || null,
      d.nome_servidor || null,
      d.ip_interno || null,
      d.ip_externo || null,
      d.porta || null,
      d.host || null,
      d.id_remoto || null,
      d.usuario_acesso || null,
      encrypted,
      d.url?.trim() || null,
      d.observacoes || null,
      d.status_validacao,
      d.status_validacao === "VALIDADO" ? new Date() : null,
      d.status_validacao === "VALIDADO" ? auth.user.id : null,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "INCLUSAO_ACESSO",
    entidade: "ACESSOS",
    registroId: res.insertId,
    clienteNome: cli.entidade_nome,
    sistemaSigla: cli.sistema_sigla,
    campo: d.tipo,
    valorNovo: d.descricao.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

