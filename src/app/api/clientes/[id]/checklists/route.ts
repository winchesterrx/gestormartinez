import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { query, execute } from "@/lib/db/pool";
import { logAudit } from "@/lib/audit";

const TEMPLATES: Record<"ATUALIZACAO" | "IMPLANTACAO", string[]> = {
  ATUALIZACAO: [
    "Backup completo do banco de dados realizado e verificado",
    "Versão do Firebird e espaço em disco conferidos",
    "Scripts de atualização do banco executados sem erros",
    "Aplicação / IIS / serviços atualizados e reiniciados",
    "Login, telas principais e relatórios testados",
    "Integrações (e-SUS / RNDS / Portal) validadas com o cliente",
  ],
  IMPLANTACAO: [
    "Levantamento de infraestrutura e servidor concluído",
    "Instalação do Firebird e configuração da base inicial",
    "Configuração do sistema (Web/Desktop) e acessos remotos",
    "Cadastro dos módulos contratados e permissões iniciais",
    "Treinamento dos responsáveis municipais concluído",
    "Validação final e acompanhamento pós-virada agendado",
  ],
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);

  const itens = await query(
    `SELECT * FROM clientes_checklists
     WHERE cliente_id = ?
     ORDER BY categoria ASC, ordem ASC, id ASC`,
    [clienteId]
  );

  return NextResponse.json({ itens });
}

const createSchema = z.object({
  template: z.enum(["ATUALIZACAO", "IMPLANTACAO"]).optional(),
  categoria: z.enum(["ATUALIZACAO", "IMPLANTACAO", "ROTINA"]).default("ATUALIZACAO"),
  etapa: z.string().min(2).max(220).optional(),
  observacao: z.string().max(255).nullable().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const clienteId = Number(id);
  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados do checklist inválidos." }, { status: 400 });
  }

  const d = parsed.data;
  if (d.template) {
    const etapas = TEMPLATES[d.template];
    for (let i = 0; i < etapas.length; i++) {
      await execute(
        `INSERT INTO clientes_checklists (cliente_id, categoria, etapa, ordem)
         VALUES (?, ?, ?, ?)`,
        [clienteId, d.template, etapas[i], i + 1]
      );
    }
    await logAudit({
      usuarioId: auth.user.id,
      usuarioNome: auth.user.nome,
      operacao: "CHECKLIST_TEMPLATE",
      entidade: "CLIENTES_CHECKLISTS",
      registroId: clienteId,
      valorNovo: `Aplicado roteiro padrão de ${d.template}`,
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  if (!d.etapa?.trim()) {
    return NextResponse.json({ error: "Informe a descrição da etapa." }, { status: 400 });
  }

  const res = await execute(
    `INSERT INTO clientes_checklists (cliente_id, categoria, etapa, observacao, ordem)
     VALUES (?, ?, ?, ?, 99)`,
    [clienteId, d.categoria, d.etapa.trim(), d.observacao || null]
  );

  return NextResponse.json({ ok: true, id: res.insertId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const body = await req.json();
  const itemId = Number(body.itemId);
  const concluido = Boolean(body.concluido);
  if (!itemId) return NextResponse.json({ error: "itemId obrigatório." }, { status: 400 });

  await execute(
    `UPDATE clientes_checklists
     SET concluido = ?, concluido_por = ?, concluido_em = ?
     WHERE id = ?`,
    [
      concluido ? 1 : 0,
      concluido ? auth.user.nome : null,
      concluido ? new Date() : null,
      itemId,
    ]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth("editar_clientes");
  if (auth.error) return auth.error;

  const itemId = Number(req.nextUrl.searchParams.get("itemId"));
  if (!itemId) return NextResponse.json({ error: "itemId obrigatório." }, { status: 400 });

  await execute("DELETE FROM clientes_checklists WHERE id = ?", [itemId]);
  return NextResponse.json({ ok: true });
}
