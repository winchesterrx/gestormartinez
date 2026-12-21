import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/security/auth";
import { queryOne, execute } from "@/lib/db/pool";
import { encryptSecret } from "@/lib/security/crypto";
import { sendEmail } from "@/lib/mailer";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const row = await queryOne<{ valor: string }>(
    "SELECT valor FROM configuracoes WHERE chave = 'smtp_config_json'"
  );

  let config = {
    host: process.env.SMTP_HOST || "mail.martinez.inf.br",
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    from: process.env.SMTP_FROM || "",
    has_password: Boolean(process.env.SMTP_PASS),
    source: process.env.SMTP_HOST ? "ENV" : "NONE",
  };

  if (row?.valor) {
    try {
      const parsed = JSON.parse(row.valor);
      config = {
        host: parsed.host || "",
        port: Number(parsed.port || 587),
        secure: Boolean(parsed.secure),
        user: parsed.user || "",
        from: parsed.from || "",
        has_password: Boolean(parsed.pass_enc),
        source: "DB",
      };
    } catch {
      // ignora
    }
  }

  return NextResponse.json({ config });
}

const saveSchema = z.object({
  host: z.string().min(3, "Informe o servidor SMTP (ex.: mail.martinez.inf.br)"),
  port: z.number().int().min(1).max(65535).default(587),
  secure: z.boolean().default(false),
  user: z.string().min(3, "Informe o usuário/e-mail de autenticação SMTP"),
  password: z.string().optional(),
  from: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth("gerenciar_usuarios");
  if (auth.error) return auth.error;

  const body = await req.json();

  // Ação de teste de envio
  if (body.action === "test") {
    const testEmail = String(body.to || auth.user.email || "").trim();
    if (!testEmail || !testEmail.includes("@")) {
      return NextResponse.json(
        { error: "Informe um endereço de e-mail válido para o teste." },
        { status: 400 }
      );
    }
    const result = await sendEmail({
      to: testEmail,
      subject: "Teste de E-mail — Central de Gestão Técnica Fiorilli | Martinez & Carvalho",
      html: `<div style="font-family:Arial,sans-serif;padding:20px;">
        <h3 style="color:#0F294A;">Integração de Webmail funcionando!</h3>
        <p>Este é um e-mail de teste disparado por <strong>${auth.user.nome}</strong> na Central de Gestão Técnica.</p>
        <p style="color:#64748B;font-size:12px;">A partir de agora, todas as viagens agendadas serão enviadas automaticamente para os técnicos escalados.</p>
      </div>`,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error || "Falha ao enviar e-mail de teste." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: `E-mail de teste enviado para ${testEmail}!` });
  }

  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Dados SMTP inválidos." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  // Preservar senha criptografada anterior caso o admin não tenha digitado nova senha
  let passEnc: string | null = null;
  if (d.password && d.password.trim() !== "") {
    passEnc = encryptSecret(d.password.trim());
  } else {
    const prev = await queryOne<{ valor: string }>(
      "SELECT valor FROM configuracoes WHERE chave = 'smtp_config_json'"
    );
    if (prev?.valor) {
      try {
        passEnc = JSON.parse(prev.valor).pass_enc || null;
      } catch {
        passEnc = null;
      }
    }
  }

  if (!passEnc) {
    return NextResponse.json(
      { error: "Informe a senha da conta de e-mail SMTP." },
      { status: 400 }
    );
  }

  const payload = JSON.stringify({
    host: d.host.trim(),
    port: d.port,
    secure: d.secure,
    user: d.user.trim(),
    from: (d.from || d.user).trim(),
    pass_enc: passEnc,
  });

  await execute(
    `INSERT INTO configuracoes (chave, valor, descricao)
     VALUES ('smtp_config_json', ?, 'Configuração SMTP/Webmail criptografada para notificações de viagens')
     ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
    [payload]
  );

  await logAudit({
    usuarioId: auth.user.id,
    usuarioNome: auth.user.nome,
    operacao: "CONFIGURACAO_SMTP",
    entidade: "CONFIGURACOES",
    valorNovo: `${d.host.trim()}:${d.port} (${d.user.trim()})`,
  });

  return NextResponse.json({ ok: true });
}
