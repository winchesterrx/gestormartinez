import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";
import { notifyTecnicos } from "@/lib/notifications";
import { sendViagemEmailToTeam } from "@/lib/mailer";

const paradaSchema = z.object({
  cliente_id: z.number().int().positive(),
  cliente_nome: z.string().min(1),
  sistema_sigla: z.enum(["SIS", "SIE", "SAS", "SBB"]),
  tecnicos: z
    .array(z.object({ id: z.number().int().positive(), nome: z.string().min(1) }))
    .min(1, "Defina ao menos 1 técnico para cada parada/encaixe"),
  orientacoes: z.string().max(2000).optional().nullable(),
});

const viagemSchema = z.object({
  cliente_id: z.number().int().positive().optional(),
  titulo: z.string().min(2, "Informe um título para a viagem").max(180),
  objetivo: z.string().max(120).default("VISITA_PRESENCIAL"),
  data_saida: z.string().min(8, "Informe a data de saída"),
  data_retorno: z.string().nullable().optional(),
  horario_saida: z.string().max(20).nullable().optional(),
  veiculo: z.string().max(120).nullable().optional(),
  veiculo_nome: z.string().max(120).nullable().optional(),
  veiculo_placa: z.string().max(20).nullable().optional(),
  paradas: z.array(paradaSchema).min(1, "Adicione ao menos 1 destino/parada na viagem"),
  orientacoes: z.string().max(4000).nullable().optional(),
  status: z.enum(["AGENDADA", "EM_ANDAMENTO", "CONCLUIDA", "CANCELADA"]).default("AGENDADA"),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const rows = await query<{
    id: number;
    cliente_id: number;
    cliente_nome: string;
    cliente_uf: string;
    sistema_sigla: string;
    titulo: string;
    objetivo: string;
    data_saida: string;
    data_retorno: string | null;
    horario_saida: string | null;
    veiculo: string | null;
    veiculo_nome: string | null;
    veiculo_placa: string | null;
    paradas_json: string | null;
    equipe_json: string;
    orientacoes: string | null;
    status: string;
    criado_por_nome: string;
    criado_em: string;
  }>(`
    SELECT v.*, e.nome AS cliente_nome, e.uf AS cliente_uf, s.sigla AS sistema_sigla
    FROM viagens v
    JOIN clientes c ON c.id = v.cliente_id
    JOIN entidades e ON e.id = c.entidade_id
    JOIN sistemas s ON s.id = c.sistema_id
    WHERE v.status != 'CANCELADA'
    ORDER BY v.data_saida ASC, v.id DESC
  `);

  const viagens = rows.map((r) => {
    let equipe: { id: number; nome: string }[] = [];
    let paradas: {
      cliente_id: number;
      cliente_nome: string;
      sistema_sigla: "SIS" | "SIE" | "SAS" | "SBB";
      tecnicos: { id: number; nome: string }[];
      orientacoes?: string | null;
    }[] = [];

    try {
      equipe = JSON.parse(r.equipe_json || "[]");
    } catch {
      equipe = [];
    }
    try {
      if (r.paradas_json) {
        paradas = JSON.parse(r.paradas_json);
      }
    } catch {
      paradas = [];
    }

    // Retrocompatibilidade com viagens antigas sem paradas_json
    if (paradas.length === 0) {
      paradas = [
        {
          cliente_id: r.cliente_id,
          cliente_nome: r.cliente_nome,
          sistema_sigla: r.sistema_sigla as "SIS" | "SIE" | "SAS" | "SBB",
          tecnicos: equipe,
          orientacoes: null,
        },
      ];
    }

    return {
      ...r,
      veiculo_nome: r.veiculo_nome || r.veiculo || null,
      equipe,
      paradas,
    };
  });

  return NextResponse.json({ viagens });
}

function collectUniqueTeam(
  paradas: { tecnicos: { id: number; nome: string }[] }[]
): { id: number; nome: string }[] {
  const map = new Map<number, { id: number; nome: string }>();
  for (const p of paradas) {
    for (const t of p.tecnicos) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
  }
  return Array.from(map.values());
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode agendar viagens da equipe." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = viagemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados da viagem inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const primaryClienteId = d.paradas[0].cliente_id;
  const equipeUnica = collectUniqueTeam(d.paradas);
  const veicDisplay = [d.veiculo_nome, d.veiculo_placa].filter(Boolean).join(" • ") || d.veiculo || null;

  const res = await execute(
    `INSERT INTO viagens
      (cliente_id, titulo, objetivo, data_saida, data_retorno, horario_saida,
       veiculo, veiculo_nome, veiculo_placa, paradas_json, equipe_json, orientacoes,
       status, criado_por, criado_por_nome)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      primaryClienteId,
      d.titulo.trim(),
      d.objetivo,
      d.data_saida,
      d.data_retorno || null,
      d.horario_saida || null,
      veicDisplay,
      d.veiculo_nome?.trim() || null,
      d.veiculo_placa?.trim().toUpperCase() || null,
      JSON.stringify(d.paradas),
      JSON.stringify(equipeUnica),
      d.orientacoes || null,
      d.status,
      auth.user.id,
      auth.user.nome,
    ]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "AGENDAMENTO_VIAGEM",
    entidade: "VIAGENS",
    registroId: res.insertId,
    valorNovo: `${d.titulo.trim()} (${d.data_saida}) — Paradas: ${d.paradas
      .map((p) => `${p.cliente_nome} [${p.sistema_sigla}]`)
      .join(" + ")}`,
  });

  const paradasResumo = d.paradas
    .map((p) => `${p.cliente_nome} (${p.sistema_sigla})`)
    .join(" + ");
  await notifyTecnicos({
    tecnicoIds: equipeUnica.map((m) => m.id),
    excludeUsuarioId: auth.user.id,
    tipo: "NOVA_VIAGEM",
    titulo: `Viagem agendada: ${d.titulo.trim()}`,
    mensagem: `${auth.user.nome} escalou você para ${d.data_saida}${
      d.horario_saida ? ` às ${d.horario_saida}` : ""
    }${veicDisplay ? ` • Carro: ${veicDisplay}` : ""} • Roteiro: ${paradasResumo}`,
    referenciaId: res.insertId,
    targetView: "agenda",
    criadoPorNome: auth.user.nome,
  });

  // Disparo automático para o Webmail vinculado de cada técnico escalado (não bloqueia em caso de SMTP não configurado)
  const emailResult = await sendViagemEmailToTeam({
    tecnicoIds: equipeUnica.map((m) => m.id),
    titulo: d.titulo.trim(),
    dataSaida: d.data_saida,
    dataRetorno: d.data_retorno || null,
    horarioSaida: d.horario_saida || null,
    veiculo: veicDisplay,
    paradas: d.paradas,
    orientacoes: d.orientacoes || null,
    criadoPorNome: auth.user.nome,
    isUpdate: false,
  });

  return NextResponse.json(
    { ok: true, id: res.insertId, emailSent: emailResult.ok, emailCount: emailResult.sentCount || 0 },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode alterar viagens." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const fields: string[] = [];
  const params: unknown[] = [];

  for (const col of [
    "titulo", "objetivo", "data_saida", "data_retorno",
    "horario_saida", "veiculo", "veiculo_nome", "orientacoes", "status",
  ]) {
    if (body[col] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(body[col] === "" ? null : body[col]);
    }
  }
  if (body.veiculo_placa !== undefined) {
    fields.push("veiculo_placa = ?");
    params.push(body.veiculo_placa ? String(body.veiculo_placa).trim().toUpperCase() : null);
  }
  if (Array.isArray(body.paradas) && body.paradas.length > 0) {
    const equipeUnica = collectUniqueTeam(body.paradas);
    fields.push("cliente_id = ?", "paradas_json = ?", "equipe_json = ?");
    params.push(
      body.paradas[0].cliente_id,
      JSON.stringify(body.paradas),
      JSON.stringify(equipeUnica)
    );
  }

  if (fields.length > 0) {
    params.push(id);
    await execute(`UPDATE viagens SET ${fields.join(", ")} WHERE id = ?`, params);
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "ALTERACAO_VIAGEM",
      entidade: "VIAGENS",
      registroId: id,
      valorNovo: body.titulo || body.status || "Viagem atualizada",
    });

    if (Array.isArray(body.paradas) && body.paradas.length > 0) {
      const equipeUnica = collectUniqueTeam(body.paradas);
      await notifyTecnicos({
        tecnicoIds: equipeUnica.map((m) => m.id),
        excludeUsuarioId: auth.user.id,
        tipo: "VIAGEM_ATUALIZADA",
        titulo: `Viagem atualizada: ${body.titulo || `#${id}`}`,
        mensagem: `${auth.user.nome} atualizou os detalhes/encaixes da viagem (${body.data_saida || "confira na agenda"}).`,
        referenciaId: id,
        targetView: "agenda",
        criadoPorNome: auth.user.nome,
      });

      const veicUpd = [body.veiculo_nome, body.veiculo_placa].filter(Boolean).join(" • ") || body.veiculo || null;
      await sendViagemEmailToTeam({
        tecnicoIds: equipeUnica.map((m) => m.id),
        titulo: body.titulo || `Viagem #${id}`,
        dataSaida: body.data_saida || "",
        dataRetorno: body.data_retorno || null,
        horarioSaida: body.horario_saida || null,
        veiculo: veicUpd,
        paradas: body.paradas,
        orientacoes: body.orientacoes || null,
        criadoPorNome: auth.user.nome,
        isUpdate: true,
      });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.perfil !== "ADMIN" && auth.user.perfil !== "LIDER") {
    return NextResponse.json(
      { error: "Apenas o Líder ou Administrador pode cancelar viagens." },
      { status: 403 }
    );
  }

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await execute("DELETE FROM viagens WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}
