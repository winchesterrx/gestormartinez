import nodemailer from "nodemailer";
import { query, queryOne } from "@/lib/db/pool";
import { decryptSecret } from "@/lib/security/crypto";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  try {
    const row = await queryOne<{ valor: string }>(
      "SELECT valor FROM configuracoes WHERE chave = 'smtp_config_json'"
    );
    if (row?.valor) {
      const parsed = JSON.parse(row.valor) as {
        host?: string;
        port?: number;
        secure?: boolean;
        user?: string;
        pass_enc?: string;
        from?: string;
      };
      if (parsed.host && parsed.user && parsed.pass_enc) {
        return {
          host: parsed.host.trim(),
          port: Number(parsed.port || 587),
          secure: Boolean(parsed.secure),
          user: parsed.user.trim(),
          pass: decryptSecret(parsed.pass_enc),
          from: (parsed.from || parsed.user).trim(),
        };
      }
    }
  } catch (err) {
    console.error("[SMTP CONFIG DB]", err);
  }

  // Fallback para variáveis de ambiente (Vercel / .env.local)
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 587);
    return {
      host: process.env.SMTP_HOST.trim(),
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS,
      from: (process.env.SMTP_FROM || process.env.SMTP_USER).trim(),
    };
  }

  return null;
}

export async function sendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: boolean; error?: string; sentCount?: number }> {
  const cfg = await getSmtpConfig();
  if (!cfg) {
    return { ok: false, error: "Servidor SMTP / Webmail ainda não configurado." };
  }

  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((e) => e.trim())
    .filter((e) => e.includes("@"));

  if (recipients.length === 0) {
    return { ok: false, error: "Nenhum destinatário com e-mail válido." };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
    });

    await transporter.sendMail({
      from: `"Central Fiorilli | Martinez & Carvalho" <${cfg.from}>`,
      to: recipients.join(", "),
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    return { ok: true, sentCount: recipients.length };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao enviar e-mail via SMTP.";
    console.error("[SMTP SEND ERROR]", msg);
    return { ok: false, error: msg };
  }
}

export async function sendViagemEmailToTeam(params: {
  tecnicoIds: number[];
  titulo: string;
  dataSaida: string;
  dataRetorno?: string | null;
  horarioSaida?: string | null;
  veiculo?: string | null;
  paradas: {
    cliente_nome: string;
    sistema_sigla: string;
    tecnicos: { id: number; nome: string }[];
    orientacoes?: string | null;
  }[];
  orientacoes?: string | null;
  criadoPorNome: string;
  isUpdate?: boolean;
}): Promise<{ ok: boolean; sentCount?: number; error?: string }> {
  if (!params.tecnicoIds.length) return { ok: false, error: "Sem técnicos." };

  const uniqueIds = Array.from(new Set(params.tecnicoIds));
  const placeholders = uniqueIds.map(() => "?").join(",");

  const rows = await query<{ email_tec: string | null; email_usr: string | null }>(
    `SELECT t.email AS email_tec, u.email AS email_usr
     FROM tecnicos t
     LEFT JOIN usuarios u ON u.tecnico_id = t.id
     WHERE t.id IN (${placeholders})`,
    uniqueIds
  );

  const emails = Array.from(
    new Set(
      rows
        .map((r) => (r.email_tec || r.email_usr || "").trim())
        .filter((e) => e.includes("@"))
    )
  );

  if (emails.length === 0) {
    return { ok: false, error: "Nenhum técnico escalado possui e-mail cadastrado." };
  }

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "Mesmo dia";
    const [y, m, d] = iso.slice(0, 10).split("-");
    return d && m && y ? `${d}/${m}/${y}` : iso;
  };

  const paradasHtml = params.paradas
    .map(
      (p, idx) => `
      <div style="background:#FFF7ED;border:1px solid #FED7AA;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
        <div style="font-weight:700;color:#0F294A;font-size:14px;">
          ${idx + 1}. ${p.cliente_nome} <span style="background:#0F294A;color:#fff;font-size:11px;padding:2px 8px;border-radius:99px;margin-left:6px;">${p.sistema_sigla}</span>
          ${idx > 0 ? '<span style="background:#FFEDD5;color:#C2410C;font-size:10px;padding:2px 8px;border-radius:99px;margin-left:4px;">ENCAIXE</span>' : ""}
        </div>
        <div style="color:#475569;font-size:13px;margin-top:4px;">
          <strong>Técnicos:</strong> ${p.tecnicos.map((t) => t.nome).join(", ")}
        </div>
        ${p.orientacoes ? `<div style="color:#334155;font-size:12.5px;margin-top:4px;"><strong>Obs.:</strong> ${p.orientacoes}</div>` : ""}
      </div>
    `
    )
    .join("");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#F1F5F9;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;">
        <div style="background:linear-gradient(135deg,#EA580C,#F59E0B);color:#FFFFFF;padding:20px 24px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">
            FIORILLI | MARTINEZ &amp; CARVALHO • CENTRAL TÉCNICA
          </div>
          <h2 style="margin:6px 0 0;font-size:20px;">
            ${params.isUpdate ? "Viagem Atualizada:" : "Nova Viagem Agendada:"} ${params.titulo}
          </h2>
        </div>
        <div style="padding:20px 24px;color:#0F172A;font-size:13.5px;line-height:1.5;">
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            <tr>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
                <div style="font-size:11px;color:#64748B;">Saída</div>
                <strong>${fmtDate(params.dataSaida)}${params.horarioSaida ? ` às ${params.horarioSaida}` : ""}</strong>
              </td>
              <td style="width:8px;"></td>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
                <div style="font-size:11px;color:#64748B;">Retorno</div>
                <strong>${fmtDate(params.dataRetorno)}</strong>
              </td>
              <td style="width:8px;"></td>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
                <div style="font-size:11px;color:#64748B;">Veículo / Placa</div>
                <strong>${params.veiculo || "A definir"}</strong>
              </td>
            </tr>
          </table>

          <h3 style="margin:0 0 8px;font-size:13px;text-transform:uppercase;color:#0F294A;">
            Roteiro &amp; Encaixes
          </h3>
          ${paradasHtml}

          ${
            params.orientacoes
              ? `<div style="background:#FEFCE8;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;margin-top:14px;">
                   <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#92400E;margin-bottom:4px;">Orientações da Coordenação</div>
                   <div style="white-space:pre-wrap;color:#1E293B;font-size:13px;">${params.orientacoes}</div>
                 </div>`
              : ""
          }

          <p style="margin-top:18px;font-size:11.5px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:12px;">
            Agendado por <strong>${params.criadoPorNome}</strong> via Central de Gestão Técnica.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendEmail({
    to: emails,
    subject: `[Viagem ${fmtDate(params.dataSaida)}] ${params.titulo}`,
    html,
    text: `${params.titulo} - Saída: ${fmtDate(params.dataSaida)} ${params.horarioSaida || ""} - Carro: ${params.veiculo || "A definir"}`,
  });
}

export async function sendPendenciaEmailToTeam(params: {
  tecnicoIds: number[];
  titulo: string;
  descricao?: string | null;
  prioridade: string;
  status: string;
  prazo?: string | null;
  clienteNome?: string | null;
  sistemaSigla?: string | null;
  numeroChamado?: string | null;
  criadoPorNome: string;
  isUpdate?: boolean;
}): Promise<{ ok: boolean; sentCount?: number; error?: string }> {
  if (!params.tecnicoIds.length) return { ok: false, error: "Sem técnicos." };

  const uniqueIds = Array.from(new Set(params.tecnicoIds));
  const placeholders = uniqueIds.map(() => "?").join(",");

  const rows = await query<{ email_tec: string | null; email_usr: string | null }>(
    `SELECT t.email AS email_tec, u.email AS email_usr
     FROM tecnicos t
     LEFT JOIN usuarios u ON u.tecnico_id = t.id
     WHERE t.id IN (${placeholders})`,
    uniqueIds
  );

  const emails = Array.from(
    new Set(
      rows
        .map((r) => (r.email_tec || r.email_usr || "").trim())
        .filter((e) => e.includes("@"))
    )
  );

  if (emails.length === 0) {
    return { ok: false, error: "Nenhum técnico vinculado possui e-mail cadastrado." };
  }

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "Sem prazo definido";
    const [y, m, d] = iso.slice(0, 10).split("-");
    return d && m && y ? `${d}/${m}/${y}` : iso;
  };

  const prioColor =
    params.prioridade === "URGENTE"
      ? "#DC2626"
      : params.prioridade === "ALTA"
        ? "#EA580C"
        : "#0284C7";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#F1F5F9;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;">
        <div style="background:linear-gradient(135deg,#0F294A,#0284C7);color:#FFFFFF;padding:20px 24px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">
            FIORILLI | MARTINEZ &amp; CARVALHO • CENTRAL TÉCNICA
          </div>
          <h2 style="margin:6px 0 0;font-size:19px;">
            ${params.isUpdate ? "Pendência Atualizada:" : "Nova Pendência Atribuída:"} ${params.titulo}
          </h2>
        </div>
        <div style="padding:20px 24px;color:#0F172A;font-size:13.5px;line-height:1.5;">
          <div style="margin-bottom:14px;">
            <span style="display:inline-block;background:${prioColor};color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;margin-right:6px;">
              Prioridade: ${params.prioridade}
            </span>
            <span style="display:inline-block;background:#E2E8F0;color:#0F294A;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;">
              Status: ${params.status.replace(/_/g, " ")}
            </span>
          </div>

          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
            <tr>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
                <div style="font-size:11px;color:#64748B;">Município / Cliente</div>
                <strong>${params.clienteNome || "Demanda Interna"}${params.sistemaSigla ? ` (${params.sistemaSigla})` : ""}</strong>
              </td>
              <td style="width:8px;"></td>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
                <div style="font-size:11px;color:#64748B;">Prazo</div>
                <strong>${fmtDate(params.prazo)}</strong>
              </td>
            </tr>
          </table>

          ${
            params.numeroChamado
              ? `<p style="margin:0 0 10px;font-size:13px;"><strong>Chamado Gestor Fiorilli:</strong> #${params.numeroChamado}</p>`
              : ""
          }

          ${
            params.descricao
              ? `<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;margin-top:10px;">
                   <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;margin-bottom:4px;">Detalhes</div>
                   <div style="white-space:pre-wrap;color:#1E293B;font-size:13px;">${params.descricao}</div>
                 </div>`
              : ""
          }

          <p style="margin-top:18px;font-size:11.5px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:12px;">
            Registrado por <strong>${params.criadoPorNome}</strong> via Central de Gestão Técnica. Acesse a aba Agenda / Kanban para acompanhar a linha do tempo.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendEmail({
    to: emails,
    subject: `[Pendência ${params.prioridade}] ${params.titulo}`,
    html,
    text: `${params.titulo} | Prioridade: ${params.prioridade} | Prazo: ${fmtDate(params.prazo)} | ${params.descricao || ""}`,
  });
}
