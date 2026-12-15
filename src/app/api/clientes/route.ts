import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, queryOne, withTransaction } from "@/lib/db/pool";
import { normalizeText } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const sp = req.nextUrl.searchParams;
  const sistemaSigla = sp.get("sistema");
  const situacao = sp.get("situacao"); // ATIVO | INATIVO | TODOS

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (sistemaSigla) {
    conditions.push("s.sigla = ?");
    params.push(sistemaSigla.toUpperCase());
  }
  if (situacao && situacao !== "TODOS") {
    conditions.push("c.situacao = ?");
    params.push(situacao);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const clientes = await query<{
    id: number;
    entidade_id: number;
    entidade_nome: string;
    entidade_nome_normalizado: string;
    uf: string;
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
    precisa_revisao: number;
    versao: number;
    atualizado_em: string;
    total_acessos: number;
    acessos_validados: number;
    acessos_pendentes: number;
  }>(
    `SELECT
       c.id, c.entidade_id, e.nome AS entidade_nome, e.nome_normalizado AS entidade_nome_normalizado,
       e.uf, e.cep, e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.maps_url,
       e.tipo AS tipo_entidade,
       c.sistema_id, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
       c.tipo_aplicacao, c.hospedagem, c.versao_firebird, c.versao_sistema,
       c.tecnico_responsavel_id, t.nome AS tecnico_nome,
       c.situacao, c.observacoes, c.precisa_revisao, c.versao, c.atualizado_em,
       (SELECT COUNT(*) FROM acessos a WHERE a.cliente_id = c.id AND a.situacao = 'ATIVO') AS total_acessos,
       (SELECT COUNT(*) FROM acessos a WHERE a.cliente_id = c.id AND a.situacao = 'ATIVO' AND a.status_validacao = 'VALIDADO') AS acessos_validados,
       (SELECT COUNT(*) FROM acessos a WHERE a.cliente_id = c.id AND a.situacao = 'ATIVO' AND a.status_validacao IN ('A_VERIFICAR','DESATUALIZADO')) AS acessos_pendentes
     FROM clientes c
     JOIN entidades e ON e.id = c.entidade_id
     JOIN sistemas s ON s.id = c.sistema_id
     LEFT JOIN tecnicos t ON t.id = c.tecnico_responsavel_id
     ${whereClause}
     ORDER BY e.nome ASC`,
    params
  );

  // Buscar status de módulos em lote
  let modulosMap: Record<number, Record<number, string>> = {};
  if (clientes.length > 0) {
    const ids = clientes.map((c) => c.id);
    const placeholders = ids.map(() => "?").join(",");
    const cmRows = await query<{
      cliente_id: number;
      modulo_id: number;
      status: string;
    }>(
      `SELECT cliente_id, modulo_id, status FROM clientes_modulos WHERE cliente_id IN (${placeholders})`,
      ids
    );
    for (const r of cmRows) {
      if (!modulosMap[r.cliente_id]) modulosMap[r.cliente_id] = {};
      modulosMap[r.cliente_id][r.modulo_id] = r.status;
    }
  }

  const enriched = clientes.map((c) => ({
    ...c,
    modulos: modulosMap[c.id] || {},
  }));

  return NextResponse.json({ clientes: enriched });
}

const createClienteSchema = z.object({
  entidade_id: z.number().int().positive().optional().nullable(),
  nome: z.string().min(2, "Informe o nome do município ou entidade").max(180).optional(),
  uf: z.string().length(2).default("SP"),
  codigo_ibge: z.string().max(10).optional().nullable(),
  cep: z.string().max(12).optional().nullable(),
  logradouro: z.string().max(200).optional().nullable(),
  numero: z.string().max(30).optional().nullable(),
  complemento: z.string().max(120).optional().nullable(),
  bairro: z.string().max(120).optional().nullable(),
  cidade: z.string().max(120).optional().nullable(),
  maps_url: z.string().max(500).optional().nullable(),
  tipo_entidade: z
    .enum(["PREFEITURA", "CONSORCIO", "AUTARQUIA", "CAMARA", "INSTITUICAO_PUBLICA", "OUTRO"])
    .default("PREFEITURA"),
  sistema_sigla: z.enum(["SIS", "SIE", "SAS", "SBB"]),
  tipo_aplicacao: z.enum(["WEB", "DESKTOP", "HIBRIDO", "A_VERIFICAR"]).default("A_VERIFICAR"),
  hospedagem: z
    .enum(["SERVIDOR_PROPRIO", "DATA_CENTER_FIORILLI", "A_VERIFICAR"])
    .default("A_VERIFICAR"),
  versao_firebird: z
    .enum(["5.0", "3.0", "2.5", "NAO_INFORMADO", "A_VERIFICAR"])
    .default("NAO_INFORMADO"),
  versao_sistema: z.string().max(60).optional().nullable(),
  tecnico_responsavel_id: z.number().int().positive().optional().nullable(),
  situacao: z.enum(["ATIVO", "INATIVO"]).default("ATIVO"),
  observacoes: z.string().max(4000).optional().nullable(),
  modulos: z
    .record(z.string(), z.enum(["UTILIZA", "NAO_UTILIZA", "A_VERIFICAR", "NAO_SE_APLICA"]))
    .optional(),
  contatos: z
    .array(
      z.object({
        nome: z.string().min(2).max(140),
        cargo: z.string().max(100).optional().nullable(),
        setor: z.string().max(100).optional().nullable(),
        telefone: z.string().max(40).optional().nullable(),
        whatsapp: z.string().max(40).optional().nullable(),
        email: z.string().max(160).optional().nullable(),
        observacoes: z.string().max(1000).optional().nullable(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("cadastrar_clientes");
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createClienteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Dados inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const sistema = await queryOne<{ id: number; sigla: string }>(
      "SELECT id, sigla FROM sistemas WHERE sigla = ?",
      [d.sistema_sigla]
    );
    if (!sistema) {
      return NextResponse.json({ error: "Sistema não encontrado." }, { status: 404 });
    }

    const result = await withTransaction(async (conn) => {
      let entidadeId = d.entidade_id || null;
      let entidadeNome = d.nome?.trim() || "";

      if (entidadeId) {
        const [rows] = await conn.execute(
          "SELECT id, nome FROM entidades WHERE id = ?",
          [entidadeId]
        );
        const found = (rows as { id: number; nome: string }[])[0];
        if (!found) throw new Error("ENTIDADE_NAO_ENCONTRADA");
        entidadeNome = found.nome;
      } else {
        if (!entidadeNome) throw new Error("NOME_OBRIGATORIO");
        const norm = normalizeText(entidadeNome);
        const ufUpper = d.uf.toUpperCase();
        const [existingEnt] = await conn.execute(
          "SELECT id, nome FROM entidades WHERE nome_normalizado = ? AND uf = ?",
          [norm, ufUpper]
        );
        const found = (existingEnt as { id: number; nome: string }[])[0];
        if (found) {
          entidadeId = found.id;
          entidadeNome = found.nome;
        } else {
          const [insEnt] = await conn.execute(
            `INSERT INTO entidades (nome, nome_normalizado, uf, codigo_ibge, cep, logradouro, numero, complemento, bairro, cidade, maps_url, tipo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              entidadeNome,
              norm,
              ufUpper,
              d.codigo_ibge || null,
              d.cep || null,
              d.logradouro || null,
              d.numero || null,
              d.complemento || null,
              d.bairro || null,
              d.cidade || null,
              d.maps_url || null,
              d.tipo_entidade,
            ]
          );
          entidadeId = (insEnt as { insertId: number }).insertId;
        }
      }

      // Verificar duplicidade entidade + sistema
      const [dupRows] = await conn.execute(
        "SELECT id FROM clientes WHERE entidade_id = ? AND sistema_id = ?",
        [entidadeId, sistema.id]
      );
      if ((dupRows as unknown[]).length > 0) {
        throw new Error("CLIENTE_DUPLICADO");
      }

      const [insCli] = await conn.execute(
        `INSERT INTO clientes
          (entidade_id, sistema_id, tipo_aplicacao, hospedagem, versao_firebird, versao_sistema,
           tecnico_responsavel_id, situacao, observacoes, atualizado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entidadeId,
          sistema.id,
          d.tipo_aplicacao,
          d.hospedagem,
          d.versao_firebird,
          d.versao_sistema || null,
          d.tecnico_responsavel_id || null,
          d.situacao,
          d.observacoes || null,
          auth.user.id,
        ]
      );
      const clienteId = (insCli as { insertId: number }).insertId;

      // Inserir status dos módulos
      const [sysMods] = await conn.execute(
        "SELECT id FROM modulos WHERE sistema_id = ? AND ativo = 1",
        [sistema.id]
      );
      for (const m of sysMods as { id: number }[]) {
        const status = d.modulos?.[String(m.id)] || "A_VERIFICAR";
        await conn.execute(
          `INSERT INTO clientes_modulos (cliente_id, modulo_id, status, validado_em, validado_por)
           VALUES (?, ?, ?, NOW(), ?)`,
          [clienteId, m.id, status, auth.user.id]
        );
      }

      // Inserir contatos iniciais (pessoas/cargos/telefones) se enviados
      if (d.contatos && d.contatos.length > 0) {
        for (const ct of d.contatos) {
          if (!ct.nome?.trim()) continue;
          await conn.execute(
            `INSERT INTO contatos (cliente_id, nome, cargo, setor, telefone, whatsapp, email, observacoes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              clienteId,
              ct.nome.trim(),
              ct.cargo || null,
              ct.setor || null,
              ct.telefone || null,
              ct.whatsapp || null,
              ct.email || null,
              ct.observacoes || null,
            ]
          );
        }
      }

      return { clienteId, entidadeNome };
    });

    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "INCLUSAO",
      entidade: "CLIENTES",
      registroId: result.clienteId,
      clienteNome: result.entidadeNome,
      sistemaSigla: sistema.sigla,
      valorNovo: `${result.entidadeNome} (${sistema.sigla})`,
    });

    return NextResponse.json({ ok: true, id: result.clienteId }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "CLIENTE_DUPLICADO") {
      return NextResponse.json(
        { error: "Este município/entidade já está cadastrado neste sistema." },
        { status: 409 }
      );
    }
    if (msg === "NOME_OBRIGATORIO") {
      return NextResponse.json(
        { error: "Informe o nome do município ou selecione uma entidade existente." },
        { status: 400 }
      );
    }
    console.error("[POST CLIENTES]", err);
    return NextResponse.json({ error: "Erro ao cadastrar cliente." }, { status: 500 });
  }
}

