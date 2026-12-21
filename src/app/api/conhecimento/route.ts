import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

export interface PassoOrientacao {
  texto: string;
  imagem_url?: string | null;
  link_url?: string | null;
  link_label?: string | null;
}

function parsePassos(raw: string | null | undefined): PassoOrientacao[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (typeof item === "string") {
          return { texto: item.trim(), imagem_url: null, link_url: null, link_label: null };
        }
        return {
          texto: String(item?.texto || "").trim(),
          imagem_url: item?.imagem_url ? String(item.imagem_url).trim() : null,
          link_url: item?.link_url ? String(item.link_url).trim() : null,
          link_label: item?.link_label ? String(item.link_label).trim() : null,
        };
      })
      .filter((p) => p.texto.length > 0 || Boolean(p.imagem_url) || Boolean(p.link_url));
  } catch {
    return [];
  }
}

function isValidHttpUrl(url?: string | null): boolean {
  if (!url || url.trim() === "") return true;
  return /^https?:\/\//i.test(url.trim());
}

function isValidImageUrl(url?: string | null): boolean {
  if (!url || url.trim() === "") return true;
  const val = url.trim();
  return (
    /^https?:\/\//i.test(val) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)
  );
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const sistema = req.nextUrl.searchParams.get("sistema");
  const tipo = req.nextUrl.searchParams.get("tipo");
  const conds: string[] = ["k.situacao != 'INATIVO'"];
  const params: unknown[] = [];

  if (sistema && sistema !== "TODOS") {
    if (sistema === "INFRA") {
      conds.push("k.sistema_id IS NULL");
    } else {
      conds.push("s.sigla = ?");
      params.push(sistema);
    }
  }

  if (tipo === "ARTIGO" || tipo === "ORIENTACAO") {
    conds.push("k.tipo_registro = ?");
    params.push(tipo);
  }

  const rows = await query<{
    id: number;
    sistema_id: number | null;
    modulo_id: number | null;
    tipo_registro: "ARTIGO" | "ORIENTACAO";
    categoria: string;
    titulo: string;
    resumo: string | null;
    problema: string | null;
    mensagem_erro: string | null;
    causa: string | null;
    solucao: string;
    passo_a_passo: string | null;
    passos_json: string | null;
    comandos_sql: string | null;
    sql_destrutivo: number;
    versoes_compativeis: string | null;
    autor_nome: string | null;
    sistema_sigla: string | null;
    sistema_nome: string | null;
    modulo_nome: string | null;
    atualizado_em: string;
  }>(
    `SELECT k.*, s.sigla AS sistema_sigla, s.nome AS sistema_nome,
            m.nome AS modulo_nome, u.nome AS autor_nome
     FROM base_conhecimento k
     LEFT JOIN sistemas s ON s.id = k.sistema_id
     LEFT JOIN modulos m ON m.id = k.modulo_id
     LEFT JOIN usuarios u ON u.id = k.autor_id
     WHERE ${conds.join(" AND ")}
     ORDER BY k.atualizado_em DESC`,
    params
  );

  const artigos = rows.map((r) => ({
    ...r,
    tipo_registro: r.tipo_registro || "ARTIGO",
    passos: parsePassos(r.passos_json),
  }));

  return NextResponse.json({ artigos });
}

const passoSchema = z.object({
  texto: z.string().max(2000).default(""),
  imagem_url: z.string().max(2_500_000).nullable().optional(),
  link_url: z.string().max(1000).nullable().optional(),
  link_label: z.string().max(140).nullable().optional(),
});

const createSchema = z.object({
  tipo_registro: z.enum(["ARTIGO", "ORIENTACAO"]).default("ARTIGO"),
  sistema_id: z.number().int().positive().nullable().optional(),
  modulo_id: z.number().int().positive().nullable().optional(),
  categoria: z.string().min(1).max(80).default("PROCEDIMENTO"),
  titulo: z.string().min(3, "Informe um título").max(220),
  resumo: z.string().max(600).nullable().optional(),
  problema: z.string().max(4000).nullable().optional(),
  mensagem_erro: z.string().max(2000).nullable().optional(),
  causa: z.string().max(3000).nullable().optional(),
  solucao: z.string().max(8000).optional().default(""),
  passo_a_passo: z.string().max(8000).nullable().optional(),
  passos: z.array(passoSchema).max(40).optional().default([]),
  comandos_sql: z.string().max(8000).nullable().optional(),
  sql_destrutivo: z.boolean().default(false),
  versoes_compativeis: z.string().max(120).nullable().optional(),
  situacao: z.enum(["PUBLICADO", "RASCUNHO", "INATIVO"]).default("PUBLICADO"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const cleanPassos = (d.passos || [])
    .map((p) => ({
      texto: p.texto.trim(),
      imagem_url: p.imagem_url?.trim() || null,
      link_url: p.link_url?.trim() || null,
      link_label: p.link_label?.trim() || null,
    }))
    .filter((p) => p.texto.length > 0 || Boolean(p.imagem_url) || Boolean(p.link_url));

  for (const p of cleanPassos) {
    if (!isValidImageUrl(p.imagem_url)) {
      return NextResponse.json(
        { error: "Uma das imagens anexadas nos passos é inválida." },
        { status: 400 }
      );
    }
    if (!isValidHttpUrl(p.link_url)) {
      return NextResponse.json(
        { error: "Link inválido no passo. Use um endereço iniciado por http:// ou https://" },
        { status: 400 }
      );
    }
  }

  if (d.tipo_registro === "ORIENTACAO" && cleanPassos.length === 0) {
    return NextResponse.json(
      { error: "Adicione pelo menos 1 passo na orientação." },
      { status: 400 }
    );
  }
  if (d.tipo_registro === "ARTIGO" && d.solucao.trim().length < 3) {
    return NextResponse.json(
      { error: "Informe a solução do artigo." },
      { status: 400 }
    );
  }

  const destructiveDetected =
    d.sql_destrutivo ||
    Boolean(d.comandos_sql && /\b(DELETE|UPDATE|DROP|TRUNCATE|ALTER)\b/i.test(d.comandos_sql));

  const solucaoFinal =
    d.solucao.trim() ||
    cleanPassos.map((p, i) => `${i + 1}. ${p.texto}`).join("\n");

  const res = await execute(
    `INSERT INTO base_conhecimento
      (sistema_id, modulo_id, tipo_registro, categoria, titulo, resumo, problema, mensagem_erro,
       causa, solucao, passo_a_passo, passos_json, comandos_sql, sql_destrutivo, versoes_compativeis,
       autor_id, situacao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.sistema_id || null,
      d.modulo_id || null,
      d.tipo_registro,
      d.categoria.trim(),
      d.titulo.trim(),
      d.resumo?.trim() || null,
      d.problema?.trim() || null,
      d.mensagem_erro?.trim() || null,
      d.causa?.trim() || null,
      solucaoFinal,
      d.passo_a_passo || null,
      cleanPassos.length > 0 ? JSON.stringify(cleanPassos) : null,
      d.comandos_sql || null,
      destructiveDetected ? 1 : 0,
      d.versoes_compativeis || null,
      auth.user.id,
      d.situacao,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: d.tipo_registro === "ORIENTACAO" ? "INCLUSAO_ORIENTACAO_KB" : "INCLUSAO",
    entidade: "BASE_CONHECIMENTO",
    registroId: res.insertId,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const cleanPassos = (d.passos || [])
    .map((p) => ({
      texto: p.texto.trim(),
      imagem_url: p.imagem_url?.trim() || null,
      link_url: p.link_url?.trim() || null,
      link_label: p.link_label?.trim() || null,
    }))
    .filter((p) => p.texto.length > 0 || Boolean(p.imagem_url) || Boolean(p.link_url));

  for (const p of cleanPassos) {
    if (!isValidImageUrl(p.imagem_url)) {
      return NextResponse.json(
        { error: "Uma das imagens anexadas nos passos é inválida." },
        { status: 400 }
      );
    }
    if (!isValidHttpUrl(p.link_url)) {
      return NextResponse.json(
        { error: "Link inválido no passo. Use um endereço iniciado por http:// ou https://" },
        { status: 400 }
      );
    }
  }

  const destructiveDetected =
    d.sql_destrutivo ||
    Boolean(d.comandos_sql && /\b(DELETE|UPDATE|DROP|TRUNCATE|ALTER)\b/i.test(d.comandos_sql));

  const solucaoFinal =
    d.solucao.trim() ||
    cleanPassos.map((p, i) => `${i + 1}. ${p.texto}`).join("\n");

  await execute(
    `UPDATE base_conhecimento
     SET sistema_id = ?, tipo_registro = ?, categoria = ?, titulo = ?, resumo = ?,
         problema = ?, solucao = ?, passos_json = ?, comandos_sql = ?, sql_destrutivo = ?
     WHERE id = ?`,
    [
      d.sistema_id || null,
      d.tipo_registro,
      d.categoria.trim(),
      d.titulo.trim(),
      d.resumo?.trim() || null,
      d.problema?.trim() || null,
      solucaoFinal,
      cleanPassos.length > 0 ? JSON.stringify(cleanPassos) : null,
      d.comandos_sql || null,
      destructiveDetected ? 1 : 0,
      id,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "ALTERACAO",
    entidade: "BASE_CONHECIMENTO",
    registroId: id,
    valorNovo: d.titulo.trim(),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("UPDATE base_conhecimento SET situacao = 'INATIVO' WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}
