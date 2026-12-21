import { query, execute } from "@/lib/db/pool";

export async function notifyTecnicos(opts: {
  tecnicoIds: number[];
  excludeUsuarioId?: number | null;
  tipo: "NOVA_PENDENCIA" | "PENDENCIA_ATUALIZADA" | "NOVA_VIAGEM" | "VIAGEM_ATUALIZADA" | "GERAL";
  titulo: string;
  mensagem?: string | null;
  referenciaId?: number | null;
  targetView?: string;
  criadoPorNome: string;
}): Promise<void> {
  const uniqueIds = Array.from(new Set(opts.tecnicoIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) return;

  try {
    const placeholders = uniqueIds.map(() => "?").join(",");
    const users = await query<{ id: number; tecnico_id: number }>(
      `SELECT id, tecnico_id FROM usuarios WHERE tecnico_id IN (${placeholders}) AND situacao = 'ATIVO'`,
      uniqueIds
    );
    const userByTec = new Map<number, number>();
    for (const u of users) userByTec.set(u.tecnico_id, u.id);

    for (const tecId of uniqueIds) {
      const uid = userByTec.get(tecId) ?? null;
      if (uid && opts.excludeUsuarioId && uid === opts.excludeUsuarioId) {
        continue; // Não notifica quem acabou de criar a própria tarefa
      }
      await execute(
        `INSERT INTO notificacoes_usuario
          (usuario_id, tecnico_id, tipo, titulo, mensagem, referencia_id, target_view, criado_por_nome)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uid,
          tecId,
          opts.tipo,
          opts.titulo.slice(0, 200),
          opts.mensagem ? opts.mensagem.slice(0, 500) : null,
          opts.referenciaId ?? null,
          opts.targetView || "agenda",
          opts.criadoPorNome,
        ]
      );
    }
  } catch (err) {
    console.error("[NOTIFY TECNICOS]", err);
  }
}
