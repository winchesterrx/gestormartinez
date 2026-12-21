"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Users,
  ClipboardList,
  Calendar,
  BookMarked,
  HardDrive,
  AlertTriangle,
  Copy,
  Check,
  Trash2,
  LayoutGrid,
  List,
  KeyRound,
  ShieldCheck,
  Lock,
  X,
  AlertCircle,
  Globe,
  GripVertical,
  History,
  Send,
} from "lucide-react";
import type { ClienteRow, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { formatDateBR, formatDateTimeBR, normalizeText } from "@/lib/utils";
import {
  defaultPermissionsForRole,
  resolvePermissions,
  PERMISSION_LABELS,
  type Perfil,
  type Permissoes,
} from "@/lib/security/permissions";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  LIDER: "Líder",
  TECNICO: "Técnico",
  CONSULTA: "Consulta",
};

function suggestLogin(fullName: string): string {
  const parts = normalizeText(fullName)
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts[0]}.${parts[parts.length - 1]}`;
}

/* ==================== EQUIPE TÉCNICA UNIFICADA (TÉCNICO + LOGIN + PERMISSÕES) ==================== */
export function EquipeView({
  tecnicos,
  user,
  onReload,
}: {
  tecnicos: TecnicoItem[];
  user: UserSession;
  onReload: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [nome, setNome] = useState("");
  const [cargo, setCargo] = useState("Técnico de Suporte");
  const [email, setEmail] = useState("");
  const [sistemas, setSistemas] = useState("SIS, SIE, SAS, SBB");
  const [login, setLogin] = useState("");
  const [loginTouched, setLoginTouched] = useState(false);
  const [senha, setSenha] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("TECNICO");
  const [perms, setPerms] = useState<Permissoes>(defaultPermissionsForRole("TECNICO"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal para criar ou editar acesso/senha/permissões de um técnico já existente
  const [accessTarget, setAccessTarget] = useState<TecnicoItem | null>(null);
  const [edLogin, setEdLogin] = useState("");
  const [edSenha, setEdSenha] = useState("");
  const [edPerfil, setEdPerfil] = useState<Perfil>("TECNICO");
  const [edPerms, setEdPerms] = useState<Permissoes>(defaultPermissionsForRole("TECNICO"));
  const [edError, setEdError] = useState<string | null>(null);
  const [edSaving, setEdSaving] = useState(false);

  function openNewModal() {
    setNome("");
    setCargo("Técnico de Suporte");
    setEmail("");
    setSistemas("SIS, SIE, SAS, SBB");
    setLogin("");
    setLoginTouched(false);
    setSenha("");
    setPerfil("TECNICO");
    setPerms(defaultPermissionsForRole("TECNICO"));
    setError(null);
    setShowAdd(true);
  }

  function openAccessModal(t: TecnicoItem) {
    setAccessTarget(t);
    setEdLogin(t.usuario_login || suggestLogin(t.nome));
    setEdSenha("");
    const p = (t.usuario_perfil as Perfil) || "TECNICO";
    setEdPerfil(p);
    setEdPerms(resolvePermissions(p, t.usuario_permissoes));
    setEdError(null);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/tecnicos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          cargo,
          email,
          sistemas_atendidos: sistemas,
          criar_usuario: true,
          login,
          senha,
          perfil,
          permissoes: perms,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Erro ao cadastrar técnico e usuário.");
        return;
      }
      setShowAdd(false);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!accessTarget) return;
    setEdError(null);
    setEdSaving(true);
    try {
      if (accessTarget.usuario_id) {
        // Editar usuário existente (perfil, permissões e senha opcional)
        const res = await fetch(`/api/usuarios/${accessTarget.usuario_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            perfil: edPerfil,
            permissoes: edPerms,
            nova_senha: edSenha.trim() ? edSenha.trim() : undefined,
          }),
        });
        const d = await res.json();
        if (!res.ok) {
          setEdError(d.error || "Erro ao atualizar acesso.");
          return;
        }
      } else {
        // Criar usuário para técnico já listado
        if (edSenha.length < 8) {
          setEdError("Defina uma senha inicial com no mínimo 8 caracteres.");
          return;
        }
        const res = await fetch("/api/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tecnico_id: accessTarget.id,
            nome: accessTarget.nome,
            email: accessTarget.email || null,
            login: edLogin,
            senha: edSenha,
            perfil: edPerfil,
            permissoes: edPerms,
          }),
        });
        const d = await res.json();
        if (!res.ok) {
          setEdError(d.error || "Erro ao criar conta de acesso.");
          return;
        }
      }
      setAccessTarget(null);
      onReload();
    } finally {
      setEdSaving(false);
    }
  }

  async function toggleBlock(t: TecnicoItem) {
    if (!t.usuario_id) return;
    const next = t.usuario_situacao === "ATIVO" ? "BLOQUEADO" : "ATIVO";
    await fetch(`/api/usuarios/${t.usuario_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ situacao: next }),
    });
    onReload();
  }

  const canSeeTeamAccess =
    user.perfil === "ADMIN" ||
    Boolean(user.permissoes.ver_acessos_equipe) ||
    Boolean(user.permissoes.gerenciar_usuarios);

  const visibleTecnicos = canSeeTeamAccess
    ? tecnicos
    : tecnicos.filter((t) => t.usuario_id === user.id || t.id === user.tecnicoId);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0284C7]" />{" "}
            {canSeeTeamAccess
              ? "Equipe Técnica, Usuários e Permissões"
              : "Meu Acesso — Equipe Técnica"}
          </h2>
          <p className="text-xs text-slate-500">
            {canSeeTeamAccess
              ? "Cadastro unificado: ao incluir um técnico, você já define login, senha, perfil e permissões de acesso."
              : "Por segurança, apenas administradores ou usuários com permissão específica visualizam os acessos dos demais membros da equipe."}
          </p>
        </div>
        {user.permissoes.gerenciar_usuarios && (
          <button
            onClick={openNewModal}
            className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-xl flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Novo Técnico + Acesso
          </button>
        )}
      </div>

      {/* Cards da Equipe */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleTecnicos.map((t) => {
          const hasLogin = Boolean(t.usuario_id);
          const isSelf = t.usuario_id === user.id;
          return (
            <div
              key={t.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#0F294A] text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {t.nome
                        .split(" ")
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join("")}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{t.nome}</h3>
                      <p className="text-xs text-slate-500">{t.cargo || "Técnico"}</p>
                    </div>
                  </div>
                  {hasLogin ? (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        t.usuario_situacao === "ATIVO"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {ROLE_LABELS[t.usuario_perfil || "TECNICO"]} • {t.usuario_situacao}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      Sem login
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-600 space-y-1 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  {hasLogin ? (
                    <>
                      <p>
                        <strong>Login:</strong>{" "}
                        <span className="font-mono text-slate-800">{t.usuario_login}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Último acesso: {formatDateTimeBR(t.usuario_ultimo_acesso)}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-amber-800">
                      Este técnico ainda não tem usuário e senha para entrar na Central.
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Sistemas: {t.sistemas_atendidos || "SIS, SIE, SAS, SBB"}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-50 rounded-lg p-2">
                    <div className="text-base font-bold text-[#0F294A]">
                      {t.total_clientes ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Clientes</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <div className="text-base font-bold text-amber-600">
                      {t.pendencias_abertas ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Pendências</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <div className="text-base font-bold text-teal-600">
                      {t.total_visitas ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-500">Visitas</div>
                  </div>
                </div>
              </div>

              {user.permissoes.gerenciar_usuarios && (
                <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                  <button
                    onClick={() => openAccessModal(t)}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      hasLogin
                        ? "bg-slate-100 hover:bg-slate-200 text-slate-800"
                        : "bg-[#0284C7] hover:bg-[#0369A1] text-white"
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {hasLogin ? "Permissões / Senha" : "Criar Login e Senha"}
                  </button>
                  {hasLogin && !isSelf && (
                    <button
                      onClick={() => toggleBlock(t)}
                      className="py-1.5 px-3 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700"
                    >
                      {t.usuario_situacao === "ATIVO" ? "Bloquear" : "Ativar"}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: Cadastrar Novo Técnico + Usuário + Permissões em 1 passo */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAdd}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="bg-[#0F294A] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-sky-300" />
                <div>
                  <h3 className="text-sm font-bold">Novo Técnico e Acesso ao Sistema</h3>
                  <p className="text-[11px] text-slate-300">
                    Cria o técnico, login, senha e permissões em um único cadastro
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    required
                    value={nome}
                    onChange={(e) => {
                      setNome(e.target.value);
                      if (!loginTouched) setLogin(suggestLogin(e.target.value));
                    }}
                    placeholder="Ex.: Lucas Oliveira"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cargo / Função
                  </label>
                  <input
                    value={cargo}
                    onChange={(e) => setCargo(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail Corporativo
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tecnico@martinez.inf.br"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sistemas Atendidos
                  </label>
                  <input
                    value={sistemas}
                    onChange={(e) => setSistemas(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#0284C7]" /> Credenciais e Nível de Acesso
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Login de Acesso *
                    </label>
                    <input
                      required
                      value={login}
                      onChange={(e) => {
                        setLoginTouched(true);
                        setLogin(e.target.value);
                      }}
                      placeholder="nome.sobrenome"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Senha Inicial (mín. 8 chars) *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Perfil *
                    </label>
                    <select
                      value={perfil}
                      onChange={(e) => {
                        const p = e.target.value as Perfil;
                        setPerfil(p);
                        setPerms(defaultPermissionsForRole(p));
                      }}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ADMIN">Administrador</option>
                      <option value="LIDER">Líder</option>
                      <option value="TECNICO">Técnico</option>
                      <option value="CONSULTA">Consulta</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 uppercase mb-1.5">
                    Permissões Individuais
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {(Object.keys(PERMISSION_LABELS) as (keyof Permissoes)[]).map((pk) => (
                      <label
                        key={pk}
                        className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={perms[pk]}
                          onChange={(e) =>
                            setPerms((prev) => ({ ...prev, [pk]: e.target.checked }))
                          }
                        />
                        {PERMISSION_LABELS[pk]}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white rounded-lg"
                >
                  {saving ? "Salvando..." : "Cadastrar Técnico e Acesso"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Criar ou Editar Login/Senha/Permissões de Técnico já existente */}
      {accessTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveAccess}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="bg-[#0F294A] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">
                  {accessTarget.usuario_id
                    ? `Editar Acesso — ${accessTarget.nome}`
                    : `Criar Login e Senha — ${accessTarget.nome}`}
                </h3>
                <p className="text-[11px] text-slate-300">
                  Configure credenciais, nível de acesso e permissões específicas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccessTarget(null)}
                className="p-1 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {edError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {edError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login
                  </label>
                  <input
                    required
                    disabled={Boolean(accessTarget.usuario_id)}
                    value={edLogin}
                    onChange={(e) => setEdLogin(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {accessTarget.usuario_id
                      ? "Nova Senha (opcional)"
                      : "Senha Inicial (mín. 8) *"}
                  </label>
                  <input
                    type="password"
                    required={!accessTarget.usuario_id}
                    minLength={8}
                    value={edSenha}
                    onChange={(e) => setEdSenha(e.target.value)}
                    placeholder={accessTarget.usuario_id ? "Manter atual" : "••••••••"}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perfil
                  </label>
                  <select
                    value={edPerfil}
                    onChange={(e) => {
                      const p = e.target.value as Perfil;
                      setEdPerfil(p);
                      setEdPerms(defaultPermissionsForRole(p));
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ADMIN">Administrador</option>
                    <option value="LIDER">Líder</option>
                    <option value="TECNICO">Técnico</option>
                    <option value="CONSULTA">Consulta</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <span className="block text-[11px] font-bold text-slate-600 uppercase mb-2">
                  Permissões Individuais
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {(Object.keys(PERMISSION_LABELS) as (keyof Permissoes)[]).map((pk) => (
                    <label
                      key={pk}
                      className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={edPerms[pk]}
                        onChange={(e) =>
                          setEdPerms((prev) => ({ ...prev, [pk]: e.target.checked }))
                        }
                      />
                      {PERMISSION_LABELS[pk]}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAccessTarget(null)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={edSaving}
                  className="px-5 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white rounded-lg"
                >
                  {edSaving ? "Salvando..." : "Salvar Acesso"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==================== PENDÊNCIAS (LISTA + KANBAN) ==================== */
interface PendenciaRow {
  id: number;
  titulo: string;
  descricao: string | null;
  prioridade: string;
  status: string;
  prazo: string | null;
  numero_chamado: string | null;
  cliente_nome: string | null;
  sistema_sigla: string | null;
  responsavel_nome: string | null;
  publica?: boolean;
  participantes?: { id: number; nome: string }[];
  total_eventos?: number;
}

const PEND_STATUS = [
  "ABERTA",
  "EM_ANALISE",
  "EM_ANDAMENTO",
  "AGUARDANDO_CLIENTE",
  "AGUARDANDO_PROGRAMACAO",
  "AGUARDANDO_VALIDACAO",
  "CONCLUIDA",
];

export function PendenciasView({
  tecnicos,
  sistemas,
}: {
  tecnicos: TecnicoItem[];
  sistemas: SistemaItem[];
}) {
  const [items, setItems] = useState<PendenciaRow[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [modo, setModo] = useState<"lista" | "kanban">("lista");
  const [showForm, setShowForm] = useState(false);

  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [sistemaId, setSistemaId] = useState("");
  const [responsavelId, setResponsavelId] = useState("");
  const [prioridade, setPrioridade] = useState("NORMAL");
  const [prazo, setPrazo] = useState("");
  const [chamado, setChamado] = useState("");
  const [publica, setPublica] = useState(false);
  const [participanteIds, setParticipanteIds] = useState<number[]>([]);

  // Drag-and-Drop no Kanban
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Modal de Linha do Tempo
  const [timelineTarget, setTimelineTarget] = useState<PendenciaRow | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<
    { id: number; usuario_nome: string; tipo: string; mensagem: string; criado_em: string }[]
  >([]);
  const [timelineMsg, setTimelineMsg] = useState("");

  async function openTimeline(p: PendenciaRow) {
    setTimelineTarget(p);
    setTimelineEvents([]);
    const res = await fetch(`/api/pendencias/${p.id}/timeline`);
    if (res.ok) setTimelineEvents((await res.json()).eventos || []);
  }

  async function postTimeline(e: React.FormEvent) {
    e.preventDefault();
    if (!timelineTarget || !timelineMsg.trim()) return;
    const res = await fetch(`/api/pendencias/${timelineTarget.id}/timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: timelineMsg.trim() }),
    });
    if (res.ok) {
      setTimelineMsg("");
      openTimeline(timelineTarget);
      load();
    }
  }

  async function load() {
    const [pRes, cRes] = await Promise.all([
      fetch("/api/pendencias"),
      fetch("/api/clientes?situacao=ATIVO"),
    ]);
    if (pRes.ok) setItems((await pRes.json()).pendencias || []);
    if (cRes.ok) setClientes((await cRes.json()).clientes || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const participantes = tecnicos
      .filter((t) => participanteIds.includes(t.id) && String(t.id) !== responsavelId)
      .map((t) => ({ id: t.id, nome: t.nome }));

    const res = await fetch("/api/pendencias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titulo,
        descricao: descricao || null,
        cliente_id: clienteId ? Number(clienteId) : null,
        sistema_id: sistemaId ? Number(sistemaId) : null,
        responsavel_id: responsavelId ? Number(responsavelId) : null,
        prioridade,
        prazo: prazo || null,
        numero_chamado: chamado || null,
        publica,
        participantes,
      }),
    });
    if (res.ok) {
      setTitulo("");
      setDescricao("");
      setChamado("");
      setPublica(false);
      setParticipanteIds([]);
      setShowForm(false);
      load();
    }
  }

  async function updateStatus(id: number, status: string) {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    load();
  }

  const isOverdue = (p: PendenciaRow) =>
    p.prazo &&
    p.status !== "CONCLUIDA" &&
    p.status !== "CANCELADA" &&
    new Date(p.prazo) < new Date(new Date().toDateString());

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#0284C7]" /> Gestão de Pendências
          </h2>
          <p className="text-xs text-slate-500">
            Acompanhamento de demandas internas e referência de chamados do Gestor Fiorilli.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex border border-slate-300 rounded-lg overflow-hidden text-xs">
            <button
              onClick={() => setModo("lista")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "lista" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <List className="w-3.5 h-3.5" /> Lista
            </button>
            <button
              onClick={() => setModo("kanban")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "kanban" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Nova Pendência
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título da pendência *"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              value={chamado}
              onChange={(e) => setChamado(e.target.value)}
              placeholder="Nº Chamado Gestor Fiorilli"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <select
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Cliente (opcional)</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.entidade_nome} ({c.sistema_sigla})
                </option>
              ))}
            </select>
            <select
              value={sistemaId}
              onChange={(e) => setSistemaId(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Sistema (opcional)</option>
              {sistemas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} ({s.sigla})
                </option>
              ))}
            </select>
            <select
              value={responsavelId}
              onChange={(e) => setResponsavelId(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Responsável</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
            <select
              value={prioridade}
              onChange={(e) => setPrioridade(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="BAIXA">Baixa</option>
              <option value="NORMAL">Normal</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
            <input
              type="date"
              value={prazo}
              onChange={(e) => setPrazo(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descrição detalhada..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />

          {/* Vincular mais pessoas + Pendência pública */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#0F294A] mr-1">
                Vincular mais pessoas:
              </span>
              {tecnicos
                .filter((t) => String(t.id) !== responsavelId)
                .map((t) => {
                  const sel = participanteIds.includes(t.id);
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() =>
                        setParticipanteIds((prev) =>
                          prev.includes(t.id)
                            ? prev.filter((x) => x !== t.id)
                            : [...prev, t.id]
                        )
                      }
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        sel
                          ? "bg-[#0284C7] text-white border-[#0284C7]"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {t.nome}
                    </button>
                  );
                })}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={publica}
                onChange={(e) => setPublica(e.target.checked)}
              />
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>Deixar pendência pública para toda a equipe visualizar</span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg"
            >
              Criar Pendência
            </button>
          </div>
        </form>
      )}

      {modo === "lista" ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Pendência</th>
                <th className="px-3 py-2.5">Cliente / Sistema</th>
                <th className="px-3 py-2.5">Responsável</th>
                <th className="px-3 py-2.5">Prioridade</th>
                <th className="px-3 py-2.5">Prazo</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((p) => (
                <tr key={p.id} className={isOverdue(p) ? "bg-red-50/40" : ""}>
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      {isOverdue(p) && (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      )}
                      <button
                        onClick={() => openTimeline(p)}
                        className="hover:text-[#0284C7] text-left"
                      >
                        {p.titulo}
                      </button>
                      {p.publica && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">
                          Pública
                        </span>
                      )}
                    </div>
                    {p.numero_chamado && (
                      <div className="text-[11px] text-slate-500">
                        Chamado Fiorilli: #{p.numero_chamado}
                      </div>
                    )}
                    <button
                      onClick={() => openTimeline(p)}
                      className="text-[10.5px] text-[#0284C7] hover:underline mt-0.5 inline-flex items-center gap-1"
                    >
                      <History className="w-3 h-3" /> Linha do tempo ({p.total_eventos ?? 0})
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    {p.cliente_nome || "Interna"}{" "}
                    {p.sistema_sigla && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                        {p.sistema_sigla}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">{p.responsavel_nome || "—"}</td>
                  <td className="px-3 py-2.5">
                    <PriorityBadge p={p.prioridade} />
                  </td>
                  <td className="px-3 py-2.5">{formatDateBR(p.prazo)}</td>
                  <td className="px-3 py-2.5">
                    <select
                      value={p.status}
                      onChange={(e) => updateStatus(p.id, e.target.value)}
                      className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                    >
                      {PEND_STATUS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Nenhuma pendência cadastrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 overflow-x-auto">
          {["ABERTA", "EM_ANDAMENTO", "AGUARDANDO_CLIENTE", "CONCLUIDA"].map((col) => {
            const colItems = items.filter((i) => i.status === col);
            const isOver = dragOverCol === col;
            return (
              <div
                key={col}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverCol !== col) setDragOverCol(col);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = Number(e.dataTransfer.getData("text/plain")) || draggingId;
                  setDragOverCol(null);
                  setDraggingId(null);
                  if (id) updateStatus(id, col);
                }}
                className={`rounded-xl border p-3 space-y-2 min-h-[340px] transition-all ${
                  isOver
                    ? "bg-sky-50 border-sky-400 ring-2 ring-sky-300"
                    : "bg-slate-100/80 border-slate-200"
                }`}
              >
                <h3 className="text-xs font-bold text-[#0F294A] uppercase">
                  {col.replace(/_/g, " ")} ({colItems.length})
                </h3>
                {colItems.map((p) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingId(p.id);
                      e.dataTransfer.setData("text/plain", String(p.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverCol(null);
                    }}
                    className={`bg-white rounded-lg border border-slate-200 p-3 space-y-1.5 shadow-sm text-xs cursor-grab active:cursor-grabbing ${
                      draggingId === p.id ? "opacity-40" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <GripVertical className="w-3.5 h-3.5 text-slate-300" />
                        <PriorityBadge p={p.prioridade} />
                        {p.publica && (
                          <Globe className="w-3 h-3 text-emerald-600" />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">{formatDateBR(p.prazo)}</span>
                    </div>
                    <button
                      onClick={() => openTimeline(p)}
                      className="font-bold text-slate-900 hover:text-[#0284C7] text-left block w-full"
                    >
                      {p.titulo}
                    </button>
                    <p className="text-[11px] text-slate-500">
                      {p.cliente_nome || "Interna"} • {p.responsavel_nome || "Sem resp."}
                    </p>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Linha do Tempo da Pendência */}
      {timelineTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <History className="w-4 h-4 text-sky-300" /> Linha do Tempo
                </h3>
                <p className="text-[11px] text-slate-300 truncate max-w-sm">
                  {timelineTarget.titulo}
                </p>
              </div>
              <button onClick={() => setTimelineTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto space-y-2.5 bg-slate-50/70">
              {timelineEvents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Nenhum evento registrado ainda.
                </p>
              ) : (
                timelineEvents.map((ev) => (
                  <div key={ev.id} className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs">
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="font-bold text-[#0F294A]">{ev.usuario_nome}</span>
                      <span className="text-slate-400">{formatDateTimeBR(ev.criado_em)}</span>
                    </div>
                    <p className="text-slate-700 whitespace-pre-wrap">{ev.mensagem}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={postTimeline} className="p-3 border-t border-slate-200 flex gap-2 bg-white">
              <input
                value={timelineMsg}
                onChange={(e) => setTimelineMsg(e.target.value)}
                placeholder="Registrar atualização na linha do tempo..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={!timelineMsg.trim()}
                className="px-3.5 py-1.5 bg-[#0284C7] text-white rounded-lg text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Enviar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function PriorityBadge({ p }: { p: string }) {
  const cls: Record<string, string> = {
    URGENTE: "bg-red-100 text-red-800",
    ALTA: "bg-orange-100 text-orange-800",
    NORMAL: "bg-sky-100 text-sky-800",
    BAIXA: "bg-slate-100 text-slate-700",
  };
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${cls[p] || cls.NORMAL}`}>
      {p}
    </span>
  );
}

/* ==================== VISITAS E TREINAMENTOS ==================== */
export function VisitasView({ tecnicos }: { tecnicos: TecnicoItem[] }) {
  const [visitas, setVisitas] = useState<
    {
      id: number;
      cliente_nome: string;
      sistema_sigla: string | null;
      tecnico_nome: string | null;
      tipo_atividade: string;
      modalidade: string;
      data_atividade: string;
      descricao: string;
      modulos_envolvidos: string | null;
      necessita_retorno: number;
    }[]
  >([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [clienteId, setClienteId] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [tipo, setTipo] = useState("VISITA_TECNICA");
  const [modalidade, setModalidade] = useState("PRESENCIAL");
  const [dataAtiv, setDataAtiv] = useState(new Date().toISOString().slice(0, 10));
  const [modulosEnv, setModulosEnv] = useState("");
  const [descricao, setDescricao] = useState("");

  async function load() {
    const [vRes, cRes] = await Promise.all([
      fetch("/api/visitas"),
      fetch("/api/clientes?situacao=ATIVO"),
    ]);
    if (vRes.ok) setVisitas((await vRes.json()).visitas || []);
    if (cRes.ok) setClientes((await cRes.json()).clientes || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteId) return;
    const res = await fetch("/api/visitas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cliente_id: Number(clienteId),
        tecnico_id: tecnicoId ? Number(tecnicoId) : null,
        tipo_atividade: tipo,
        modalidade,
        data_atividade: dataAtiv,
        modulos_envolvidos: modulosEnv || null,
        descricao,
      }),
    });
    if (res.ok) {
      setDescricao("");
      setModulosEnv("");
      setShowForm(false);
      load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#0284C7]" /> Visitas e Treinamentos
          </h2>
          <p className="text-xs text-slate-500">
            Registro de implantações, visitas presenciais e treinamentos nos municípios.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Registrar Atividade
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <select
              required
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              className="sm:col-span-2 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Selecione o cliente *</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.entidade_nome} ({c.sistema_sigla})
                </option>
              ))}
            </select>
            <select
              value={tecnicoId}
              onChange={(e) => setTecnicoId(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Técnico</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="VISITA_TECNICA">Visita Técnica</option>
              <option value="TREINAMENTO">Treinamento</option>
              <option value="IMPLANTACAO">Implantação</option>
              <option value="ACOMPANHAMENTO">Acompanhamento</option>
            </select>
            <input
              type="date"
              required
              value={dataAtiv}
              onChange={(e) => setDataAtiv(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={modalidade}
              onChange={(e) => setModalidade(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="PRESENCIAL">Presencial</option>
              <option value="REMOTO">Remoto</option>
              <option value="HIBRIDO">Híbrido</option>
            </select>
            <input
              value={modulosEnv}
              onChange={(e) => setModulosEnv(e.target.value)}
              placeholder="Módulos envolvidos (ex.: e-SUS, Farmácia)"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            required
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descrição do serviço realizado (não incluir dados pessoais de cidadãos/pacientes)..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg">
              Salvar Registro
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {visitas.map((v) => (
          <div key={v.id} className="bg-white rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-[#0F294A]">{v.cliente_nome}</span>
                {v.sistema_sigla && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                    {v.sistema_sigla}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold">
                  {v.tipo_atividade.replace(/_/g, " ")} • {v.modalidade}
                </span>
              </div>
              <span className="text-slate-500 font-semibold">{formatDateBR(v.data_atividade)}</span>
            </div>
            <p className="text-slate-700">{v.descricao}</p>
            <div className="text-[11px] text-slate-500 flex gap-4">
              <span>Técnico: {v.tecnico_nome || "—"}</span>
              {v.modulos_envolvidos && <span>Módulos: {v.modulos_envolvidos}</span>}
            </div>
          </div>
        ))}
        {visitas.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Nenhuma visita ou treinamento registrado ainda.
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== BASE DE CONHECIMENTO ==================== */
export function ConhecimentoView({ sistemas }: { sistemas: SistemaItem[] }) {
  const [artigos, setArtigos] = useState<
    {
      id: number;
      titulo: string;
      categoria: string;
      sistema_sigla: string | null;
      problema: string | null;
      solucao: string;
      comandos_sql: string | null;
      sql_destrutivo: number;
      autor_nome: string | null;
      atualizado_em: string;
    }[]
  >([]);
  const [fSys, setFSys] = useState("TODOS");
  const [showForm, setShowForm] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [titulo, setTitulo] = useState("");
  const [sistemaId, setSistemaId] = useState("");
  const [categoria, setCategoria] = useState("PROCEDIMENTO");
  const [problema, setProblema] = useState("");
  const [solucao, setSolucao] = useState("");
  const [sql, setSql] = useState("");

  async function load() {
    const res = await fetch(`/api/conhecimento?sistema=${fSys}`);
    if (res.ok) setArtigos((await res.json()).artigos || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fSys]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/conhecimento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titulo,
        sistema_id: sistemaId ? Number(sistemaId) : null,
        categoria,
        problema: problema || null,
        solucao,
        comandos_sql: sql || null,
      }),
    });
    if (res.ok) {
      setTitulo("");
      setProblema("");
      setSolucao("");
      setSql("");
      setShowForm(false);
      load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-[#0284C7]" /> Base de Conhecimento Técnica
          </h2>
          <p className="text-xs text-slate-500">
            Procedimentos, soluções de erros recorrentes e scripts de referência (nunca inclua senhas reais).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={fSys}
            onChange={(e) => setFSys(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="TODOS">Todos os temas</option>
            <option value="SIS">Saúde (SIS)</option>
            <option value="SIE">Ensino (SIE)</option>
            <option value="SAS">Social (SAS)</option>
            <option value="SBB">Biblioteca (SBB)</option>
            <option value="INFRA">Infraestrutura / Geral</option>
          </select>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Novo Artigo
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título do artigo *"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <select
              value={sistemaId}
              onChange={(e) => setSistemaId(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Infraestrutura / Geral</option>
              {sistemas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} ({s.sigla})
                </option>
              ))}
            </select>
            <input
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              placeholder="Categoria (ex.: e-SUS, Firebird)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            rows={2}
            value={problema}
            onChange={(e) => setProblema(e.target.value)}
            placeholder="Problema / Sintomas / Mensagem de erro..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <textarea
            required
            rows={3}
            value={solucao}
            onChange={(e) => setSolucao(e.target.value)}
            placeholder="Solução passo a passo *"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <textarea
            rows={3}
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            placeholder="Comandos SQL de referência (opcional — apresentado apenas como texto)..."
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg">
              Publicar Artigo
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {artigos.map((a) => (
          <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#0F294A] text-white font-bold text-[10px]">
                  {a.sistema_sigla || "INFRA"}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                  {a.categoria}
                </span>
                <h3 className="text-sm font-bold text-slate-900">{a.titulo}</h3>
              </div>
              <span className="text-[11px] text-slate-400">
                Autor: {a.autor_nome || "—"} • {formatDateBR(a.atualizado_em)}
              </span>
            </div>
            {a.problema && (
              <p className="text-slate-600">
                <strong>Problema:</strong> {a.problema}
              </p>
            )}
            <p className="text-slate-800 whitespace-pre-wrap">
              <strong>Solução:</strong> {a.solucao}
            </p>
            {a.comandos_sql && (
              <div className="mt-2">
                {Boolean(a.sql_destrutivo) && (
                  <div className="mb-1.5 px-3 py-1.5 rounded bg-red-50 border border-red-200 text-red-800 flex items-center gap-2 text-[11px] font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Atenção: este script altera ou remove registros. Faça backup completo antes de executar em banco de cliente.
                  </div>
                )}
                <div className="relative bg-slate-900 text-slate-100 rounded-lg p-3 font-mono text-[11px] overflow-x-auto">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(a.comandos_sql!);
                      setCopiedId(a.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="absolute top-2 right-2 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] flex items-center gap-1"
                  >
                    {copiedId === a.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === a.id ? "Copiado" : "Copiar SQL"}
                  </button>
                  <pre className="pr-20">{a.comandos_sql}</pre>
                </div>
              </div>
            )}
          </div>
        ))}
        {artigos.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Nenhum artigo publicado nesta categoria.
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== BASES DE TESTE ==================== */
export function BasesTesteView({
  sistemas,
  tecnicos,
}: {
  sistemas: SistemaItem[];
  tecnicos: TecnicoItem[];
}) {
  const [bases, setBases] = useState<
    {
      id: number;
      nome: string;
      sistema_sigla: string;
      versao_sistema: string | null;
      versao_firebird: string;
      ambiente: string | null;
      data_ultima_atualizacao: string | null;
      prazo_revisao: string | null;
      responsavel_nome: string | null;
      situacao: string;
    }[]
  >([]);
  const [showForm, setShowForm] = useState(false);

  const [nome, setNome] = useState("");
  const [sistemaId, setSistemaId] = useState(String(sistemas[0]?.id || 1));
  const [versaoSys, setVersaoSys] = useState("");
  const [fb, setFb] = useState("5.0");
  const [ambiente, setAmbiente] = useState("Servidor Interno de Testes");
  const [respId, setRespId] = useState("");
  const [prazo, setPrazo] = useState("");

  async function load() {
    const res = await fetch("/api/bases-teste");
    if (res.ok) setBases((await res.json()).bases || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/bases-teste", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome,
        sistema_id: Number(sistemaId),
        versao_sistema: versaoSys || null,
        versao_firebird: fb,
        ambiente,
        responsavel_id: respId ? Number(respId) : null,
        prazo_revisao: prazo || null,
        data_ultima_atualizacao: new Date().toISOString().slice(0, 10),
        situacao: "ATUALIZADA",
      }),
    });
    if (res.ok) {
      setNome("");
      setVersaoSys("");
      setShowForm(false);
      load();
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remover esta base de teste do controle?")) return;
    await fetch(`/api/bases-teste?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#0284C7]" /> Controle das Bases de Teste
          </h2>
          <p className="text-xs text-slate-500">
            Mantenha os ambientes de homologação e teste atualizados (prefira bases anonimizadas).
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Nova Base de Teste
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome da base *"
            className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={sistemaId}
            onChange={(e) => setSistemaId(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {sistemas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome} ({s.sigla})
              </option>
            ))}
          </select>
          <select
            value={fb}
            onChange={(e) => setFb(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="5.0">Firebird 5.0</option>
            <option value="3.0">Firebird 3.0</option>
            <option value="2.5">Firebird 2.5</option>
          </select>
          <input
            value={versaoSys}
            onChange={(e) => setVersaoSys(e.target.value)}
            placeholder="Versão do sistema"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            value={ambiente}
            onChange={(e) => setAmbiente(e.target.value)}
            placeholder="Ambiente"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={respId}
            onChange={(e) => setRespId(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Responsável</option>
            {tecnicos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="date"
              value={prazo}
              onChange={(e) => setPrazo(e.target.value)}
              className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg">
              Salvar
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-2.5">Base</th>
              <th className="px-3 py-2.5">Sistema / FB</th>
              <th className="px-3 py-2.5">Versão</th>
              <th className="px-3 py-2.5">Responsável</th>
              <th className="px-3 py-2.5">Últ. Atualização</th>
              <th className="px-3 py-2.5">Situação</th>
              <th className="px-4 py-2.5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bases.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-2.5 font-bold text-[#0F294A]">
                  {b.nome}
                  {b.ambiente && <div className="text-[11px] font-normal text-slate-500">{b.ambiente}</div>}
                </td>
                <td className="px-3 py-2.5">
                  {b.sistema_sigla} • FB {b.versao_firebird}
                </td>
                <td className="px-3 py-2.5">{b.versao_sistema || "—"}</td>
                <td className="px-3 py-2.5">{b.responsavel_nome || "—"}</td>
                <td className="px-3 py-2.5">{formatDateBR(b.data_ultima_atualizacao)}</td>
                <td className="px-3 py-2.5">
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                      b.situacao === "ATUALIZADA"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {b.situacao}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => handleDelete(b.id)} className="text-slate-400 hover:text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {bases.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  Nenhuma base de teste cadastrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

