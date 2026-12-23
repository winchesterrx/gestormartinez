"use client";

import React, { useEffect, useState } from "react";
import {
  History,
  Upload,
  Shield,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Trash2,
  Layers,
} from "lucide-react";
import type { AtalhoItem, TecnicoItem, UserSession } from "@/types";
import { formatDateTimeBR } from "@/lib/utils";
import {
  defaultPermissionsForRole,
  PERMISSION_LABELS,
  type Perfil,
  type Permissoes,
} from "@/lib/security/permissions";

/* ==================== HISTÓRICO E AUDITORIA ==================== */
export function HistoricoView({ user }: { user: UserSession }) {
  const [rows, setRows] = useState<
    {
      id: number;
      usuario_nome: string;
      operacao: string;
      entidade: string;
      cliente_nome: string | null;
      sistema_sigla: string | null;
      campo: string | null;
      valor_anterior: string | null;
      valor_novo: string | null;
      criado_em: string;
    }[]
  >([]);
  const [categoria, setCategoria] = useState<"TODOS" | "ACESSOS" | "VERSOES" | "CLIENTES" | "SEGURANCA">("TODOS");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fUsuario, setFUsuario] = useState("");
  const [fCliente, setFCliente] = useState("");

  async function load() {
    const qs = new URLSearchParams();
    if (categoria !== "TODOS") qs.set("categoria", categoria);
    if (fSistema !== "TODOS") qs.set("sistema", fSistema);
    if (fUsuario.trim()) qs.set("usuario", fUsuario.trim());
    if (fCliente.trim()) qs.set("cliente", fCliente.trim());
    const res = await fetch(`/api/historico?${qs.toString()}`);
    if (res.ok) setRows((await res.json()).registros || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fSistema, categoria]);

  if (!user.permissoes.consultar_auditoria) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Você não possui permissão para consultar o histórico de auditoria.
      </div>
    );
  }

  function opBadgeStyle(op: string): string {
    if (op.includes("REVELACAO") || op.includes("COPIA_CREDENCIAL")) {
      return "bg-red-100 text-red-800 border border-red-200";
    }
    if (op.includes("VISUALIZACAO_ACESSOS") || op.includes("COPIA_ACESSO")) {
      return "bg-amber-100 text-amber-900 border border-amber-200";
    }
    if (op.includes("ATUALIZACAO_VERSAO")) {
      return "bg-sky-100 text-sky-900 border border-sky-200";
    }
    if (op.includes("EXCLUSAO")) {
      return "bg-red-50 text-red-700";
    }
    return "bg-slate-100 text-slate-700";
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
              <History className="w-5 h-5 text-[#0284C7]" /> Histórico e Auditoria Completa
            </h2>
            <p className="text-xs text-slate-500">
              Rastreamento de quem visualizou AnyDesk/Área Remota, revelou/copiou senhas, atualizou versões ou alterou cadastros (horário de Brasília).
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {rows.length} evento(s)
          </span>
        </div>

        {/* Abas rápidas de categoria de auditoria */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ["TODOS", "Todos os Eventos"],
              ["ACESSOS", "Acessos / AnyDesk / RDP / Senhas"],
              ["VERSOES", "Atualizações de Versão"],
              ["CLIENTES", "Alterações de Clientes e Módulos"],
              ["SEGURANCA", "Logins e Usuários"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setCategoria(k)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                categoria === k
                  ? "bg-[#0F294A] text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <input
            value={fUsuario}
            onChange={(e) => setFUsuario(e.target.value)}
            placeholder="Filtrar por técnico/usuário..."
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          />
          <input
            value={fCliente}
            onChange={(e) => setFCliente(e.target.value)}
            placeholder="Filtrar por município..."
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={fSistema}
            onChange={(e) => setFSistema(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="TODOS">Sistema: Todos</option>
            <option value="SIS">SIS</option>
            <option value="SIE">SIE</option>
            <option value="SAS">SAS</option>
            <option value="SBB">SBB</option>
          </select>
          <button
            onClick={load}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg"
          >
            Aplicar Filtros
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-2.5">Data / Hora (BRT)</th>
              <th className="px-3 py-2.5">Quem executou</th>
              <th className="px-3 py-2.5">Operação</th>
              <th className="px-3 py-2.5">Município / Sistema</th>
              <th className="px-3 py-2.5">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2 whitespace-nowrap text-slate-500">
                  {formatDateTimeBR(r.criado_em)}
                </td>
                <td className="px-3 py-2 font-bold text-slate-800">{r.usuario_nome}</td>
                <td className="px-3 py-2">
                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${opBadgeStyle(r.operacao)}`}>
                    {r.operacao}
                  </span>
                </td>
                <td className="px-3 py-2">
                  {r.cliente_nome || r.entidade}{" "}
                  {r.sistema_sigla && (
                    <span className="text-[10px] font-bold text-[#0284C7]">({r.sistema_sigla})</span>
                  )}
                </td>
                <td className="px-3 py-2 text-slate-600">
                  {r.campo && <strong>{r.campo}: </strong>}
                  {r.valor_anterior ? `${r.valor_anterior} → ` : ""}
                  {r.valor_novo || "—"}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-500">
                  Nenhum evento de auditoria encontrado com os filtros selecionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ==================== IMPORTAÇÃO ADMINISTRATIVA ==================== */
export function ImportacaoView({ user }: { user: UserSession }) {
  const [tipo, setTipo] = useState<"HTML_LEGADO" | "FAVORITOS">("HTML_LEGADO");
  const [arquivoNome, setArquivoNome] = useState("");
  const [conteudo, setConteudo] = useState("");
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [resultado, setResultado] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  if (!user.permissoes.realizar_importacoes) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Você não possui permissão para realizar importações administrativas.
      </div>
    );
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setArquivoNome(file.name);
    const reader = new FileReader();
    reader.onload = () => setConteudo(String(reader.result || ""));
    reader.readAsText(file, "utf-8");
  }

  async function runImport(modo: "preview" | "executar") {
    setLoading(true);
    setResultado(null);
    try {
      const res = await fetch("/api/importacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo, tipo, arquivoNome, conteudo }),
      });
      const data = await res.json();
      if (modo === "preview") setPreview(data);
      else setResultado(data);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
          <Upload className="w-5 h-5 text-[#0284C7]" /> Importação Administrativa
        </h2>
        <p className="text-xs text-slate-500">
          Importe dados dos arquivos HTML originais (V19/V21 com PORTAL_DATA) ou Favoritos exportados do navegador com prévia, deduplicação e criptografia automática de credenciais.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as "HTML_LEGADO" | "FAVORITOS");
              setPreview(null);
              setResultado(null);
            }}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
          >
            <option value="HTML_LEGADO">HTML Legado (V19 / V21 — PORTAL_DATA)</option>
            <option value="FAVORITOS">Favoritos do Navegador (HTML)</option>
          </select>

          <input
            type="file"
            accept=".html,.htm,.json,.txt"
            onChange={handleFile}
            className="text-xs text-slate-600"
          />

          <button
            disabled={!conteudo || loading}
            onClick={() => runImport("preview")}
            className="px-4 py-2 text-xs font-semibold bg-[#0F294A] hover:bg-[#163A66] disabled:opacity-50 text-white rounded-lg"
          >
            1. Gerar Prévia
          </button>

          {preview && (
            <button
              disabled={loading}
              onClick={() => runImport("executar")}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
            >
              2. Confirmar e Importar no Banco
            </button>
          )}
        </div>

        {preview && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
            <p className="font-bold text-[#0F294A]">
              Prévia da Importação — Total identificado: {String(preview.total ?? 0)}
            </p>
            {Array.isArray(preview.rejeitados) && preview.rejeitados.length > 0 && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
                <p className="font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Avisos / Itens ignorados:
                </p>
                <ul className="list-disc ml-5 mt-1">
                  {(preview.rejeitados as string[]).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {resultado && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Importação concluída! Resumo: {JSON.stringify(resultado.resumo)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== ADMINISTRAÇÃO (USUÁRIOS, PERMISSÕES, ATALHOS, MÓDULOS) ==================== */
export function AdministracaoView({
  user,
  tecnicos,
  onSystemsChanged,
}: {
  user: UserSession;
  tecnicos: TecnicoItem[];
  onSystemsChanged: () => void;
}) {
  const [tab, setTab] = useState<"usuarios" | "modulos" | "atalhos" | "email">("usuarios");
  const [usuarios, setUsuarios] = useState<
    {
      id: number;
      nome: string;
      login: string;
      email: string | null;
      perfil: Perfil;
      situacao: string;
      ultimo_acesso: string | null;
    }[]
  >([]);
  const [atalhos, setAtalhos] = useState<AtalhoItem[]>([]);

  // Novo usuário
  const [uNome, setUNome] = useState("");
  const [uLogin, setULogin] = useState("");
  const [uSenha, setUSenha] = useState("");
  const [uPerfil, setUPerfil] = useState<Perfil>("TECNICO");
  const [uTecId, setUTecId] = useState("");
  const [uPerms, setUPerms] = useState<Permissoes>(defaultPermissionsForRole("TECNICO"));
  const [msg, setMsg] = useState<string | null>(null);

  // Novo módulo
  const [mSys, setMSys] = useState("SIS");
  const [mNome, setMNome] = useState("");
  const [mCurto, setMCurto] = useState("");
  const [mGrupo, setMGrupo] = useState("Geral");

  // Novo atalho
  const [aTitulo, setATitulo] = useState("");
  const [aDesc, setADesc] = useState("");
  const [aUrl, setAUrl] = useState("");

  // Configuração SMTP / Webmail
  const [smtpHost, setSmtpHost] = useState("mail.martinez.inf.br");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [smtpHasPass, setSmtpHasPass] = useState(false);
  const [smtpTestTo, setSmtpTestTo] = useState(user.email || "");
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpTesting, setSmtpTesting] = useState(false);

  async function loadUsers() {
    const res = await fetch("/api/usuarios");
    if (res.ok) setUsuarios((await res.json()).usuarios || []);
  }
  async function loadAtalhos() {
    const res = await fetch("/api/atalhos");
    if (res.ok) setAtalhos((await res.json()).atalhos || []);
  }
  async function loadSmtp() {
    const res = await fetch("/api/admin/smtp");
    if (res.ok) {
      const c = (await res.json()).config;
      if (c) {
        setSmtpHost(c.host || "mail.martinez.inf.br");
        setSmtpPort(String(c.port || 587));
        setSmtpSecure(Boolean(c.secure));
        setSmtpUser(c.user || "");
        setSmtpFrom(c.from || "");
        setSmtpHasPass(Boolean(c.has_password));
      }
    }
  }

  useEffect(() => {
    loadUsers();
    loadAtalhos();
    loadSmtp();
  }, []);

  async function saveSmtp(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setSmtpSaving(true);
    try {
      const res = await fetch("/api/admin/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host: smtpHost,
          port: Number(smtpPort || 587),
          secure: smtpSecure,
          user: smtpUser,
          password: smtpPass || undefined,
          from: smtpFrom || smtpUser,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error || "Erro ao salvar configuração SMTP.");
        return;
      }
      setSmtpPass("");
      setSmtpHasPass(true);
      setMsg("Configuração de Webmail (SMTP) salva com senha criptografada!");
    } finally {
      setSmtpSaving(false);
    }
  }

  async function testSmtp() {
    setMsg(null);
    setSmtpTesting(true);
    try {
      const res = await fetch("/api/admin/smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", to: smtpTestTo }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error || "Falha no envio de teste.");
        return;
      }
      setMsg(d.message || "E-mail de teste enviado com sucesso!");
    } finally {
      setSmtpTesting(false);
    }
  }

  if (!user.permissoes.gerenciar_usuarios) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        Área restrita a administradores.
      </div>
    );
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: uNome,
        login: uLogin,
        senha: uSenha,
        perfil: uPerfil,
        tecnico_id: uTecId ? Number(uTecId) : null,
        permissoes: uPerms,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Erro ao criar usuário.");
      return;
    }
    setUNome("");
    setULogin("");
    setUSenha("");
    setMsg("Usuário criado com sucesso!");
    loadUsers();
  }

  async function toggleUserStatus(id: number, current: string) {
    const next = current === "ATIVO" ? "BLOQUEADO" : "ATIVO";
    await fetch(`/api/usuarios/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ situacao: next }),
    });
    loadUsers();
  }

  async function resetUserPassword(u: { id: number; nome: string; login: string }) {
    const nova = window.prompt(
      `Digite a nova senha para ${u.nome} (${u.login}) — mínimo 8 caracteres:`
    );
    if (!nova) return;
    if (nova.trim().length < 8) {
      setMsg("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }
    setMsg(null);
    const res = await fetch(`/api/usuarios/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nova_senha: nova.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Erro ao redefinir senha.");
      return;
    }
    setMsg(`Senha de ${u.nome} (${u.login}) redefinida e conta desbloqueada com sucesso!`);
    loadUsers();
  }

  async function createModulo(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/modulos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sistema_sigla: mSys,
        nome: mNome,
        nome_curto: mCurto || null,
        grupo: mGrupo,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Erro ao criar módulo.");
      return;
    }
    setMNome("");
    setMCurto("");
    setMsg("Novo módulo cadastrado!");
    onSystemsChanged();
  }

  async function createAtalho(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/atalhos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: aTitulo, descricao: aDesc, url: aUrl }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Erro ao criar atalho.");
      return;
    }
    setATitulo("");
    setADesc("");
    setAUrl("");
    loadAtalhos();
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#0284C7]" /> Administração do Sistema
          </h2>
          <p className="text-xs text-slate-500">
            Contas individuais, permissões granulares, cadastro de módulos e atalhos da página inicial.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              ["usuarios", "Usuários e Permissões"],
              ["modulos", "Cadastrar Módulos"],
              ["atalhos", "Atalhos Rápidos"],
              ["email", "Webmail / E-mail (SMTP)"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                setMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === k ? "bg-[#0F294A] text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900">
          {msg}
        </div>
      )}

      {tab === "usuarios" && (
        <div className="space-y-4">
          <form onSubmit={createUser} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#0F294A] uppercase">Criar Nova Conta Individual</h3>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                required
                value={uNome}
                onChange={(e) => setUNome(e.target.value)}
                placeholder="Nome *"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                required
                value={uLogin}
                onChange={(e) => setULogin(e.target.value)}
                placeholder="Login (ex.: gabriel.santos) *"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                required
                type="password"
                minLength={8}
                value={uSenha}
                onChange={(e) => setUSenha(e.target.value)}
                placeholder="Senha inicial (mín. 8 chars) *"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={uPerfil}
                onChange={(e) => {
                  const p = e.target.value as Perfil;
                  setUPerfil(p);
                  setUPerms(defaultPermissionsForRole(p));
                }}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ADMIN">Administrador</option>
                <option value="LIDER">Líder</option>
                <option value="TECNICO">Técnico</option>
                <option value="CONSULTA">Consulta</option>
              </select>
              <select
                value={uTecId}
                onChange={(e) => setUTecId(e.target.value)}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Vincular técnico...</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-2 border-t border-slate-100">
              {(Object.keys(PERMISSION_LABELS) as (keyof Permissoes)[]).map((pk) => (
                <label key={pk} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uPerms[pk]}
                    onChange={(e) =>
                      setUPerms((prev) => ({ ...prev, [pk]: e.target.checked }))
                    }
                  />
                  {PERMISSION_LABELS[pk]}
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Criar Usuário
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Nome</th>
                  <th className="px-3 py-2.5">Login</th>
                  <th className="px-3 py-2.5">Perfil</th>
                  <th className="px-3 py-2.5">Situação</th>
                  <th className="px-3 py-2.5">Último Acesso</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{u.nome}</td>
                    <td className="px-3 py-2.5 font-mono">{u.login}</td>
                    <td className="px-3 py-2.5 font-semibold">{u.perfil}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          u.situacao === "ATIVO"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {u.situacao}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">
                      {formatDateTimeBR(u.ultimo_acesso)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => resetUserPassword(u)}
                          className="px-2.5 py-1 rounded border border-sky-300 bg-sky-50 hover:bg-sky-100 text-[#0284C7] font-semibold"
                        >
                          Redefinir senha
                        </button>
                        {u.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u.id, u.situacao)}
                            className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 font-semibold"
                          >
                            {u.situacao === "ATIVO" ? "Bloquear" : "Ativar"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "modulos" && (
        <form onSubmit={createModulo} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#0284C7]" /> Cadastrar Novo Módulo
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={mSys}
              onChange={(e) => setMSys(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="SIS">Saúde (SIS)</option>
              <option value="SIE">Ensino (SIE)</option>
              <option value="SAS">Social (SAS)</option>
              <option value="SBB">Biblioteca (SBB)</option>
            </select>
            <input
              required
              value={mNome}
              onChange={(e) => setMNome(e.target.value)}
              placeholder="Nome completo do módulo *"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              value={mCurto}
              onChange={(e) => setMCurto(e.target.value)}
              placeholder="Nome curto para cabeçalho"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              value={mGrupo}
              onChange={(e) => setMGrupo(e.target.value)}
              placeholder="Grupo"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg">
              Adicionar Módulo
            </button>
          </div>
        </form>
      )}

      {tab === "atalhos" && (
        <div className="space-y-4">
          <form onSubmit={createAtalho} className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={aTitulo}
              onChange={(e) => setATitulo(e.target.value)}
              placeholder="Título *"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              required
              type="url"
              value={aUrl}
              onChange={(e) => setAUrl(e.target.value)}
              placeholder="URL permanente (https://...) *"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              placeholder="Descrição"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center justify-center gap-1">
              <Link2 className="w-3.5 h-3.5" /> Adicionar Atalho
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {atalhos.map((a) => (
              <div key={a.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900">{a.titulo}</p>
                  <p className="text-[#0284C7]">{a.url}</p>
                </div>
                <button
                  onClick={async () => {
                    await fetch(`/api/atalhos?id=${a.id}`, { method: "DELETE" });
                    loadAtalhos();
                  }}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "email" && (
        <div className="space-y-4">
          <form onSubmit={saveSmtp} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-[#0F294A]">
                Integração com Webmail Corporativo (SMTP)
              </h3>
              <p className="text-slate-500 mt-0.5">
                Configure a conta SMTP do seu escritório (ex.: <span className="font-mono">mail.martinez.inf.br</span>). Toda vez que uma <strong>Viagem</strong> for agendada ou alterada, um e-mail completo com roteiro, encaixes, carro/placa e orientações será enviado automaticamente para o e-mail de cada técnico escalado.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Servidor SMTP *</label>
                <input
                  required
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="Ex.: mail.martinez.inf.br ou smtp.kinghost.net"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Porta *</label>
                <input
                  required
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="587 ou 465"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">E-mail / Usuário SMTP *</label>
                <input
                  required
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="central@martinez.inf.br"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Senha {smtpHasPass ? "(já salva — deixe vazio para manter)" : "*"}
                </label>
                <input
                  type="password"
                  required={!smtpHasPass}
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={smtpHasPass ? "•••••••• (criptografada)" : "Senha da conta de e-mail"}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remetente (From)</label>
                <input
                  value={smtpFrom}
                  onChange={(e) => setSmtpFrom(e.target.value)}
                  placeholder="Mesmo do usuário se vazio"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={smtpSecure}
                onChange={(e) => setSmtpSecure(e.target.checked)}
              />
              Usar SSL/TLS direto (marque para porta 465; deixe desmarcado para porta 587 STARTTLS)
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <input
                  type="email"
                  value={smtpTestTo}
                  onChange={(e) => setSmtpTestTo(e.target.value)}
                  placeholder="E-mail para receber o teste..."
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={smtpTesting || !smtpHasPass}
                  onClick={testSmtp}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-semibold rounded-lg"
                >
                  {smtpTesting ? "Enviando..." : "Testar Envio"}
                </button>
              </div>
              <button
                type="submit"
                disabled={smtpSaving}
                className="px-5 py-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold rounded-lg"
              >
                {smtpSaving ? "Salvando..." : "Salvar Configuração SMTP"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

