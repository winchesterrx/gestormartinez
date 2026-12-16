import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, execute } from "@/lib/db/pool";
import { normalizeText } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);
  if (!Number.isInteger(clienteId) || clienteId <= 0) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }

  const cliente = await queryOne<{
    id: number;
    entidade_id: number;
    entidade_nome: string;
    uf: string;
    codigo_ibge: string | null;
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string | null;
    maps_url: string | null;
    tipo_entidade: string;
    sistema_id: number;
    sistema_sigla: string;
    sistema_nome: string;
    tipo_aplicacao: string;
    hospedagem: string;
    versao_firebird: string;
    versao_sistema: string | null;
    tecnico_responsavel_id: number | null;
    tecnico_nome: string | null;
    situacao: string;
    observacoes: string | null;
    data_implantacao: string | null;
    data_ultima_revisao: string | null;
    versao: number;
    criado_em: string;
    atualizado_em: string;
  }>(
    `SELECT c.*, e.nome AS entidade_nome, e.uf, e.codigo_ibge,
            e.cep, e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.maps_url,
            e.tipo AS tipo_entidade,
            s.sigla AS sistema_sigla, s.nome AS sistema_nome, t.nome AS tecnico_nome
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     LEFT JOIN tecnicos t ON t.id = c.tecnico_responsavel_id
     WHERE c.id = ?`,
    [clienteId]
  );

  if (!cliente) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  const [modulos, acessos, contatos, pendencias, visitas, historico, outrosSistemas] =
    await Promise.all([
      query(
        `SELECT m.id, m.nome, m.nome_curto, m.grupo, m.ordem,
                COALESCE(cm.status, 'A_VERIFICAR') AS status,
                cm.observacao, cm.validado_em
         FROM modulos m
         LEFT JOIN clientes_modulos cm ON cm.modulo_id = m.id AND cm.cliente_id = ?
         WHERE m.sistema_id = ? AND m.ativo = 1
         ORDER BY m.ordem ASC, m.id ASC`,
        [clienteId, cliente.sistema_id]
      ),
      auth.user.permissoes.consultar_credenciais
        ? query(
            `SELECT id, cliente_id, descricao, tipo, categoria_link, nome_servidor,
                    ip_interno, ip_externo, porta, host, id_remoto, usuario_acesso,
                    (credencial_criptografada IS NOT NULL AND credencial_criptografada != '') AS tem_credencial,
                    url, observacoes, status_validacao, situacao, validado_em, atualizado_em
             FROM acessos
             WHERE cliente_id = ?
             ORDER BY situacao ASC, id ASC`,
            [clienteId]
          )
        : Promise.resolve([]),
      query(
        "SELECT * FROM contatos WHERE cliente_id = ? AND situacao = 'ATIVO' ORDER BY nome ASC",
        [clienteId]
      ),
      query(
        `SELECT p.*, t.nome AS responsavel_nome
         FROM pendencias p
         LEFT JOIN tecnicos t ON t.id = p.responsavel_id
         WHERE p.cliente_id = ?
         ORDER BY p.data_abertura DESC`,
        [clienteId]
      ),
      query(
        `SELECT v.*, t.nome AS tecnico_nome
         FROM visitas_treinamentos v
         LEFT JOIN tecnicos t ON t.id = v.tecnico_id
         WHERE v.cliente_id = ?
         ORDER BY v.data_atividade DESC`,
        [clienteId]
      ),
      query(
        `SELECT id, usuario_nome, operacao, entidade, campo, valor_anterior, valor_novo, criado_em
         FROM historico
         WHERE (entidade IN ('CLIENTES','CLIENTES_MODULOS','ACESSOS','CONTATOS') AND registro_id = ?)
            OR (cliente_nome = ? AND sistema_sigla = ?)
         ORDER BY criado_em DESC
         LIMIT 60`,
        [String(clienteId), cliente.entidade_nome, cliente.sistema_sigla]
      ),
      query(
        `SELECT c.id, s.sigla, s.nome, c.situacao
         FROM clientes c
         JOIN sistemas s ON s.id = c.sistema_id
         WHERE c.entidade_id = ? AND c.id != ?
         ORDER BY s.ordem ASC`,
        [cliente.entidade_id, clienteId]
      ),
    ]);

  return NextResponse.json({
    cliente,
    modulos,
    acessos,
    contatos,
    pendencias,
    visitas,
    historico,
    outrosSistemas,
  });
}

const updateSchema = z.object({
  nome: z.string().min(2).max(180).optional(),
  uf: z.string().length(2).optional(),
  cep: z.string().max(12).nullable().optional(),
  logradouro: z.string().max(200).nullable().optional(),
  numero: z.string().max(30).nullable().optional(),
  complemento: z.string().max(120).nullable().optional(),
  bairro: z.string().max(120).nullable().optional(),
  cidade: z.string().max(120).nullable().optional(),
  maps_url: z.string().max(500).nullable().optional(),
  tipo_aplicacao: z.enum(["WEB", "DESKTOP", "HIBRIDO", "A_VERIFICAR"]).optional(),
  hospedagem: z.enum(["SERVIDOR_PROPRIO", "DATA_CENTER_FIORILLI", "A_VERIFICAR"]).optional(),
  versao_firebird: z.enum(["5.0", "3.0", "2.5", "NAO_INFORMADO", "A_VERIFICAR"]).optional(),
  versao_sistema: z.string().max(60).nullable().optional(),
  tecnico_responsavel_id: z.number().int().positive().nullable().optional(),
  situacao: z.enum(["ATIVO", "INATIVO"]).optional(),
  observacoes: z.string().max(4000).nullable().optional(),
  versao: z.number().int().positive().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const clienteId = Number(id);
  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  // Permissão específica se estiver inativando/reativando
  const requiredPerm = d.situacao !== undefined ? "inativar_clientes" : "editar_clientes";
  const auth = await requireAuth(requiredPerm);
  if (auth.error) return auth.error;

  const current = await queryOne<{
    id: number;
    entidade_id: number;
    entidade_nome: string;
    sistema_sigla: string;
    tipo_aplicacao: string;
    hospedagem: string;
    versao_firebird: string;
    versao_sistema: string | null;
    tecnico_responsavel_id: number | null;
    situacao: string;
    observacoes: string | null;
    versao: number;
  }>(
    `SELECT c.*, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );

  if (!current) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  // Controle de concorrência otimista!
  if (d.versao !== undefined && d.versao !== current.versao) {
    return NextResponse.json(
      {
        error:
          "Conflito de edição: outro técnico alterou este cadastro enquanto você editava. Atualize os dados antes de salvar novamente.",
        code: "CONCURRENCY_CONFLICT",
      },
      { status: 409 }
    );
  }

  if (d.nome && d.nome.trim() !== current.entidade_nome) {
    const newName = d.nome.trim();
    await execute(
      "UPDATE entidades SET nome = ?, nome_normalizado = ? WHERE id = ?",
      [newName, normalizeText(newName), current.entidade_id]
    );
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO",
      entidade: "ENTIDADES",
      registroId: clienteId,
      clienteNome: newName,
      sistemaSigla: current.sistema_sigla,
      campo: "nome",
      valorAnterior: current.entidade_nome,
      valorNovo: newName,
    });
  }

  const entFields: string[] = [];
  const entParams: unknown[] = [];
  if (d.uf) {
    entFields.push("uf = ?");
    entParams.push(d.uf.toUpperCase());
  }
  for (const [col, val] of [
    ["cep", d.cep],
    ["logradouro", d.logradouro],
    ["numero", d.numero],
    ["complemento", d.complemento],
    ["bairro", d.bairro],
    ["cidade", d.cidade],
    ["maps_url", d.maps_url],
  ] as [string, string | null | undefined][]) {
    if (val !== undefined) {
      entFields.push(`${col} = ?`);
      entParams.push(val || null);
    }
  }
  if (entFields.length > 0) {
    entParams.push(current.entidade_id);
    await execute(`UPDATE entidades SET ${entFields.join(", ")} WHERE id = ?`, entParams);
  }

  const fields: string[] = ["versao = versao + 1", "atualizado_por = ?"];
  const params: unknown[] = [auth.user.id];

  const auditChanges: { campo: string; antes: string | null; depois: string | null }[] = [];

  const checkField = (
    col: string,
    newVal: string | number | null | undefined,
    oldVal: string | number | null
  ) => {
    if (newVal !== undefined && newVal !== oldVal) {
      fields.push(`${col} = ?`);
      params.push(newVal);
      auditChanges.push({
        campo: col,
        antes: oldVal != null ? String(oldVal) : null,
        depois: newVal != null ? String(newVal) : null,
      });
    }
  };

  checkField("tipo_aplicacao", d.tipo_aplicacao, current.tipo_aplicacao);
  checkField("hospedagem", d.hospedagem, current.hospedagem);
  checkField("versao_firebird", d.versao_firebird, current.versao_firebird);
  checkField("versao_sistema", d.versao_sistema, current.versao_sistema);
  checkField("tecnico_responsavel_id", d.tecnico_responsavel_id, current.tecnico_responsavel_id);
  checkField("situacao", d.situacao, current.situacao);
  checkField("observacoes", d.observacoes, current.observacoes);

  params.push(clienteId);
  await execute(`UPDATE clientes SET ${fields.join(", ")} WHERE id = ?`, params);

  // Se a versão do sistema mudou, grava automaticamente no histórico de versões do município
  if (
    d.versao_sistema !== undefined &&
    d.versao_sistema !== null &&
    d.versao_sistema.trim() !== "" &&
    d.versao_sistema.trim() !== (current.versao_sistema || "")
  ) {
    await execute(
      `INSERT INTO clientes_versoes
        (cliente_id, versao_anterior, versao_nova, versao_firebird, tecnico_nome, usuario_id, observacoes, data_atualizacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())`,
      [
        clienteId,
        current.versao_sistema || "Não informada",
        d.versao_sistema.trim(),
        d.versao_firebird || current.versao_firebird,
        auth.user.nome,
        auth.user.id,
        "Atualizado pelo cadastro do cliente",
      ]
    );
  }

  const clientNameForLog = d.nome?.trim() || current.entidade_nome;
  for (const ch of auditChanges) {
    const op =
      ch.campo === "situacao"
        ? ch.depois === "INATIVO"
          ? "INATIVACAO"
          : "REATIVACAO"
        : "ALTERACAO";
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: op,
      entidade: "CLIENTES",
      registroId: clienteId,
      clienteNome: clientNameForLog,
      sistemaSigla: current.sistema_sigla,
      campo: ch.campo,
      valorAnterior: ch.antes,
      valorNovo: ch.depois,
    });
  }

  return NextResponse.json({ ok: true, versao: current.versao + 1 });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("excluir_clientes");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const current = await queryOne<{
    id: number;
    entidade_nome: string;
    sistema_sigla: string;
  }>(
    `SELECT c.id, e.nome AS entidade_nome, s.sigla AS sistema_sigla
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     WHERE c.id = ?`,
    [clienteId]
  );

  if (!current) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  await execute("DELETE FROM clientes WHERE id = ?", [clienteId]);

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "EXCLUSAO",
    entidade: "CLIENTES",
    registroId: clienteId,
    clienteNome: current.entidade_nome,
    sistemaSigla: current.sistema_sigla,
    valorAnterior: `${current.entidade_nome} (${current.sistema_sigla})`,
  });

  return NextResponse.json({ ok: true });
}

