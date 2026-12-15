import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/security/auth";
import { queryOne } from "@/lib/db/pool";

export async function GET() {
  try {
    const countRow = await queryOne<{ total: number }>(
      "SELECT COUNT(*) AS total FROM usuarios"
    );
    const needsSetup = !countRow || Number(countRow.total) === 0;
    const user = needsSetup ? null : await getCurrentUser();
    return NextResponse.json({
      authenticated: Boolean(user),
      needsSetup,
      user,
      version: process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0",
    });
  } catch (err) {
    console.error("[AUTH ME]", err);
    return NextResponse.json(
      { error: "Falha ao verificar autenticação ou conexão com o banco." },
      { status: 500 }
    );
  }
}

