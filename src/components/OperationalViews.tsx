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
  ListChecks,
  Image as ImageIcon,
  Upload,
  Edit3,
  Search,
  ChevronRight,
  ExternalLink,
  Link2,
  CarFront,
  Briefcase,
  MapPin,
  Clock,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import type { ClienteRow, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { formatDateBR, formatDateTimeBR, normalizeText } from "@/lib/utils";
import { cachedFetch, getCached, invalidateCache } from "@/lib/clientCache";
import { CardsSkeleton } from "./LoadingSkeletons";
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

  // Modal para criar ou editar acesso/senha/permissões/e-mail de um técnico já existente
  const [accessTarget, setAccessTarget] = useState<TecnicoItem | null>(null);
  const [edEmail, setEdEmail] = useState("");
  const [edLogin, setEdLogin] = useState("");
  const [edSenha, setEdSenha] = useState("");
  const [edPerfil, setEdPerfil] = useState<Perfil>("TECNICO");
  const [edPerms, setEdPerms] = useState<Permissoes>(defaultPermissionsForRole("TECNICO"));
  const [edError, setEdError] = useState<string | null>(null);
  const [edSaving, setEdSaving] = useState(false);
  const [showEdSenha, setShowEdSenha] = useState(false);
  const [teamToast, setTeamToast] = useState<string | null>(null);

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
    setEdEmail(t.email || "");
    setEdLogin(t.usuario_login || suggestLogin(t.nome));
    setEdSenha("");
    const p = (t.usuario_perfil as Perfil) || "TECNICO";
    setEdPerfil(p);
    setEdPerms(resolvePermissions(p, t.usuario_permissoes));
    setEdError(null);
    setShowEdSenha(false);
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
      // Atualiza o e-mail corporativo vinculado ao técnico (para receber viagens e pendências)
      const resTec = await fetch("/api/tecnicos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: accessTarget.id, email: edEmail.trim() || null }),
      });
      if (!resTec.ok) {
        const dt = await resTec.json();
        setEdError(dt.error || "Erro ao salvar e-mail do técnico.");
        return;
      }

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
            email: edEmail.trim() || null,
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
      const senhaFoiAlterada = Boolean(edSenha.trim());
      const nomeSalvo = accessTarget.nome;
      setAccessTarget(null);
      setTeamToast(
        senhaFoiAlterada
          ? `Acesso de ${nomeSalvo} salvo! Nova senha definida e conta desbloqueada.`
          : `Cadastro e permissões de ${nomeSalvo} atualizados com sucesso.`
      );
      setTimeout(() => setTeamToast(null), 6000);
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

      {teamToast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{teamToast}</span>
          <button
            type="button"
            onClick={() => setTeamToast(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
                  <p className="text-[11px] text-slate-600">
                    <strong>E-mail:</strong>{" "}
                    {t.email ? (
                      <span className="font-mono text-[#0284C7]">{t.email}</span>
                    ) : (
                      <span className="text-amber-600 font-medium">Não vinculado</span>
                    )}
                  </p>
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
                <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail Corporativo (Webmail para receber viagens e pendências)
                </label>
                <input
                  type="email"
                  value={edEmail}
                  onChange={(e) => setEdEmail(e.target.value)}
                  placeholder="ex.: gabrielsantos@martinez.inf.br"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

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
            autoComplete="off"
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail Corporativo (Webmail para receber viagens e pendências)
                </label>
                <input
                  type="text"
                  inputMode="email"
                  name="tecnico_webmail_contato"
                  autoComplete="off"
                  value={edEmail}
                  onChange={(e) => setEdEmail(e.target.value)}
                  placeholder="ex.: gabrielsantos@martinez.inf.br"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Login
                  </label>
                  <input
                    required
                    disabled={Boolean(accessTarget.usuario_id)}
                    name="tecnico_login_sistema"
                    autoComplete="off"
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
                  <div className="relative">
                    <input
                      type={showEdSenha ? "text" : "password"}
                      name="tecnico_nova_senha"
                      autoComplete="new-password"
                      required={!accessTarget.usuario_id}
                      minLength={8}
                      value={edSenha}
                      onChange={(e) => setEdSenha(e.target.value)}
                      placeholder={accessTarget.usuario_id ? "Manter atual" : "••••••••"}
                      className="w-full px-3 pr-14 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEdSenha((v) => !v)}
                      className="absolute right-2 top-1.5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-800 rounded"
                    >
                      {showEdSenha ? "Ocultar" : "Ver"}
                    </button>
                  </div>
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

/* ==================== PENDÊNCIAS (LISTA + KANBAN COM ESCOPO MINHAS / PÚBLICAS / EQUIPE) ==================== */
interface PendenciaRow {
  id: number;
  cliente_id?: number | null;
  sistema_id?: number | null;
  responsavel_id?: number | null;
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
  user,
  tecnicos,
  sistemas,
}: {
  user?: UserSession;
  tecnicos: TecnicoItem[];
  sistemas: SistemaItem[];
}) {
  const isLeaderOrAdmin = user?.perfil === "ADMIN" || user?.perfil === "LIDER";

  const [items, setItems] = useState<PendenciaRow[]>([]);
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [escopo, setEscopo] = useState<"MINHAS" | "PUBLICAS" | "EQUIPE">("MINHAS");
  const [fTecnico, setFTecnico] = useState("TODOS");
  const [modo, setModo] = useState<"lista" | "kanban">("kanban");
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
  const [notificarEmail, setNotificarEmail] = useState(false);
  const [participanteIds, setParticipanteIds] = useState<number[]>([]);

  // Drag-and-Drop no Kanban
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  // Modal Completo: Detalhes + Edição + Linha do Tempo
  const [timelineTarget, setTimelineTarget] = useState<PendenciaRow | null>(null);
  const [edTitulo, setEdTitulo] = useState("");
  const [edDesc, setEdDesc] = useState("");
  const [edStatus, setEdStatus] = useState("ABERTA");
  const [edPrio, setEdPrio] = useState("NORMAL");
  const [edPrazo, setEdPrazo] = useState("");
  const [edRespId, setEdRespId] = useState("");
  const [edChamado, setEdChamado] = useState("");
  const [edPublica, setEdPublica] = useState(false);
  const [edNotificarEmail, setEdNotificarEmail] = useState(false);
  const [edPartIds, setEdPartIds] = useState<number[]>([]);
  const [edSaving, setEdSaving] = useState(false);

  const [timelineEvents, setTimelineEvents] = useState<
    { id: number; usuario_nome: string; tipo: string; mensagem: string; criado_em: string }[]
  >([]);
  const [timelineMsg, setTimelineMsg] = useState("");

  async function openTimeline(p: PendenciaRow) {
    setTimelineTarget(p);
    setEdTitulo(p.titulo);
    setEdDesc(p.descricao || "");
    setEdStatus(p.status);
    setEdPrio(p.prioridade);
    setEdPrazo(p.prazo ? String(p.prazo).slice(0, 10) : "");
    setEdRespId(p.responsavel_id ? String(p.responsavel_id) : "");
    setEdChamado(p.numero_chamado || "");
    setEdPublica(Boolean(p.publica));
    setEdNotificarEmail(false);
    setEdPartIds((p.participantes || []).map((m) => m.id));
    setTimelineEvents([]);
    const res = await fetch(`/api/pendencias/${p.id}/timeline`);
    if (res.ok) setTimelineEvents((await res.json()).eventos || []);
  }

  async function savePendenciaDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!timelineTarget) return;
    setEdSaving(true);
    try {
      const participantes = tecnicos
        .filter((t) => edPartIds.includes(t.id) && String(t.id) !== edRespId)
        .map((t) => ({ id: t.id, nome: t.nome }));
      const res = await fetch("/api/pendencias", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: timelineTarget.id,
          titulo: edTitulo,
          descricao: edDesc || null,
          status: edStatus,
          prioridade: edPrio,
          prazo: edPrazo || null,
          responsavel_id: edRespId ? Number(edRespId) : null,
          numero_chamado: edChamado || null,
          publica: edPublica,
          participantes,
          notificar_email: edNotificarEmail,
        }),
      });
      if (res.ok) {
        invalidateCache("/api/pendencias");
        setTimelineTarget(null);
        load();
      }
    } finally {
      setEdSaving(false);
    }
  }

  async function deletePendenciaModal() {
    if (!timelineTarget || !confirm("Excluir esta pendência definitivamente?")) return;
    await fetch(`/api/pendencias?id=${timelineTarget.id}`, { method: "DELETE" });
    invalidateCache("/api/pendencias");
    setTimelineTarget(null);
    load();
  }

  async function assumirPendencia(id: number) {
    if (!user?.tecnicoId) return;
    await fetch("/api/pendencias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, responsavel_id: user.tecnicoId }),
    });
    invalidateCache("/api/pendencias");
    load();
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
        notificar_email: notificarEmail,
      }),
    });
    if (res.ok) {
      setTitulo("");
      setDescricao("");
      setChamado("");
      setPublica(false);
      setNotificarEmail(false);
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

  const myTecId = user?.tecnicoId;
  const minhasCount = items.filter(
    (p) =>
      p.status !== "CONCLUIDA" &&
      p.status !== "CANCELADA" &&
      (!myTecId ||
        p.responsavel_id === myTecId ||
        (p.participantes || []).some((m) => m.id === myTecId))
  ).length;
  const publicasCount = items.filter(
    (p) => Boolean(p.publica) && p.status !== "CONCLUIDA" && p.status !== "CANCELADA"
  ).length;

  const visibleItems = items.filter((p) => {
    if (escopo === "MINHAS") {
      if (!myTecId) return true;
      return (
        p.responsavel_id === myTecId ||
        (p.participantes || []).some((m) => m.id === myTecId)
      );
    }
    if (escopo === "PUBLICAS") {
      return Boolean(p.publica);
    }
    if (escopo === "EQUIPE" && fTecnico !== "TODOS") {
      const tecNum = Number(fTecnico);
      return (
        p.responsavel_id === tecNum ||
        (p.participantes || []).some((m) => m.id === tecNum)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#0284C7]" /> Pendências
          </h2>

          {/* Seletor de Escopo: Minhas (particular) | Públicas | Equipe */}
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
            <button
              onClick={() => setEscopo("MINHAS")}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                escopo === "MINHAS"
                  ? "bg-white text-[#0F294A] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Lock className="w-3 h-3 text-[#0284C7]" /> Minhas ({minhasCount})
            </button>
            <button
              onClick={() => setEscopo("PUBLICAS")}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                escopo === "PUBLICAS"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Globe className="w-3 h-3 text-emerald-600" /> Públicas ({publicasCount})
            </button>
            {isLeaderOrAdmin && (
              <button
                onClick={() => setEscopo("EQUIPE")}
                className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                  escopo === "EQUIPE"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Users className="w-3 h-3 text-indigo-600" /> Equipe
              </button>
            )}
          </div>

          {isLeaderOrAdmin && escopo === "EQUIPE" && (
            <select
              value={fTecnico}
              onChange={(e) => setFTecnico(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="TODOS">Todos os técnicos</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex border border-slate-300 rounded-lg overflow-hidden text-xs">
            <button
              onClick={() => setModo("kanban")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "kanban" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              onClick={() => setModo("lista")}
              className={`px-3 py-1.5 flex items-center gap-1 ${
                modo === "lista" ? "bg-[#0F294A] text-white" : "bg-white text-slate-700"
              }`}
            >
              <List className="w-3.5 h-3.5" /> Lista
            </button>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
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
            <label className="flex items-center gap-2 text-xs text-[#0284C7] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={notificarEmail}
                onChange={(e) => setNotificarEmail(e.target.checked)}
              />
              <span>Enviar aviso por e-mail (Webmail) para os demais técnicos vinculados</span>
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
              {visibleItems.map((p) => (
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
              {visibleItems.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Nenhuma pendência nesta visualização.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 overflow-x-auto">
          {["ABERTA", "EM_ANDAMENTO", "AGUARDANDO_CLIENTE", "CONCLUIDA"].map((col) => {
            const colItems = visibleItems.filter((i) => i.status === col);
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
                    {p.descricao && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">{p.descricao}</p>
                    )}
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                      <span className="text-[10.5px] text-slate-500 truncate">
                        {p.cliente_nome || "Interna"} • {p.responsavel_nome?.split(" ")[0] || "Sem resp."}
                      </span>
                      {escopo === "PUBLICAS" && myTecId && p.responsavel_id !== myTecId && (
                        <button
                          type="button"
                          onClick={() => assumirPendencia(p.id)}
                          className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0"
                        >
                          Assumir
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Completo: Detalhes + Edição + Linha do Tempo */}
      {timelineTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-sky-300" /> Detalhes e Linha do Tempo da Pendência
                </h3>
                <p className="text-[11px] text-slate-300">
                  {timelineTarget.cliente_nome || "Demanda Interna"}
                  {timelineTarget.sistema_sigla ? ` (${timelineTarget.sistema_sigla})` : ""}
                </p>
              </div>
              <button onClick={() => setTimelineTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* Esquerda: Detalhes completos e edição */}
              <form onSubmit={savePendenciaDetails} className="lg:col-span-7 p-5 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Título *</label>
                  <input
                    required
                    value={edTitulo}
                    onChange={(e) => setEdTitulo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={edStatus}
                      onChange={(e) => setEdStatus(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      {PEND_STATUS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Prioridade</label>
                    <select
                      value={edPrio}
                      onChange={(e) => setEdPrio(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="BAIXA">Baixa</option>
                      <option value="NORMAL">Normal</option>
                      <option value="ALTA">Alta</option>
                      <option value="URGENTE">Urgente</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Prazo</label>
                    <input
                      type="date"
                      value={edPrazo}
                      onChange={(e) => setEdPrazo(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Responsável</label>
                    <select
                      value={edRespId}
                      onChange={(e) => setEdRespId(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">Sem responsável</option>
                      {tecnicos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Chamado Fiorilli</label>
                    <input
                      value={edChamado}
                      onChange={(e) => setEdChamado(e.target.value)}
                      placeholder="Nº do chamado"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Descrição / Detalhes</label>
                  <textarea
                    rows={4}
                    value={edDesc}
                    onChange={(e) => setEdDesc(e.target.value)}
                    placeholder="Sem descrição detalhada..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#0F294A] mr-1">
                      Participantes vinculados:
                    </span>
                    {tecnicos
                      .filter((t) => String(t.id) !== edRespId)
                      .map((t) => {
                        const sel = edPartIds.includes(t.id);
                        return (
                          <button
                            type="button"
                            key={t.id}
                            onClick={() =>
                              setEdPartIds((prev) =>
                                prev.includes(t.id)
                                  ? prev.filter((x) => x !== t.id)
                                  : [...prev, t.id]
                              )
                            }
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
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
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer pt-1 border-t border-slate-200">
                    <input
                      type="checkbox"
                      checked={edPublica}
                      onChange={(e) => setEdPublica(e.target.checked)}
                    />
                    <Globe className="w-3.5 h-3.5 text-emerald-600" />
                    Pendência pública (visível na aba Públicas para toda a equipe)
                  </label>
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-[#0284C7] cursor-pointer pt-1 border-t border-slate-200">
                    <input
                      type="checkbox"
                      checked={edNotificarEmail}
                      onChange={(e) => setEdNotificarEmail(e.target.checked)}
                    />
                    Enviar aviso por e-mail (Webmail) para os demais técnicos vinculados
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={deletePendenciaModal}
                    className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                  </button>
                  <button
                    type="submit"
                    disabled={edSaving}
                    className="px-4 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg font-semibold disabled:opacity-60"
                  >
                    {edSaving ? "Salvando..." : "Salvar Alterações"}
                  </button>
                </div>
              </form>

              {/* Direita: Linha do Tempo */}
              <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50/70">
                <div className="p-4 flex-1 overflow-y-auto space-y-2.5 max-h-[460px]">
                  <p className="text-[11px] font-bold uppercase text-[#0F294A] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#0284C7]" /> Linha do Tempo ({timelineEvents.length})
                  </p>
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
                    placeholder="Adicionar atualização..."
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

/* ==================== VISITAS, TREINAMENTOS E VIAGENS (PADRÃO VISUAL DA AGENDA) ==================== */
interface VisitaRow {
  id: number;
  cliente_id: number;
  tecnico_id: number | null;
  cliente_nome: string;
  sistema_sigla: string | null;
  tecnico_nome: string | null;
  tipo_atividade: string;
  modalidade: string;
  data_atividade: string;
  descricao: string;
  modulos_envolvidos: string | null;
  necessita_retorno: number;
  proximo_acompanhamento: string | null;
}

interface ViagemResumoRow {
  id: number;
  titulo: string;
  objetivo: string;
  data_saida: string;
  data_retorno: string | null;
  horario_saida: string | null;
  veiculo: string | null;
  veiculo_nome: string | null;
  veiculo_placa: string | null;
  status: string;
  orientacoes: string | null;
  criado_por_nome: string;
  sistema_sigla: string;
  cliente_nome: string;
  paradas: {
    cliente_id: number;
    cliente_nome: string;
    sistema_sigla: string;
    tecnicos: { id: number; nome: string }[];
    orientacoes?: string | null;
  }[];
  equipe: { id: number; nome: string }[];
}

const SETOR_BADGE: Record<string, string> = {
  SIS: "bg-teal-100 text-teal-800",
  SIE: "bg-blue-100 text-blue-800",
  SAS: "bg-amber-100 text-amber-800",
  SBB: "bg-purple-100 text-purple-800",
};

export function VisitasView({
  user,
  tecnicos,
  onOpenAgenda,
}: {
  user?: UserSession;
  tecnicos: TecnicoItem[];
  onOpenAgenda?: () => void;
}) {
  const isLeaderOrAdmin = user?.perfil === "ADMIN" || user?.perfil === "LIDER";

  const [visitas, setVisitas] = useState<VisitaRow[]>(
    () => getCached<{ visitas?: VisitaRow[] }>("/api/visitas")?.visitas || []
  );
  const [viagens, setViagens] = useState<ViagemResumoRow[]>(
    () => getCached<{ viagens?: ViagemResumoRow[] }>("/api/viagens")?.viagens || []
  );
  const [clientes, setClientes] = useState<ClienteRow[]>(
    () => getCached<{ clientes?: ClienteRow[] }>("/api/clientes?situacao=ATIVO")?.clientes || []
  );
  const [loading, setLoading] = useState(
    () => !getCached("/api/visitas") && !getCached("/api/viagens")
  );

  // Abas + Filtros minimalistas (mesmo padrão da Agenda)
  const [tab, setTab] = useState<"TUDO" | "VIAGENS" | "VISITAS">("TUDO");
  const [showFilters, setShowFilters] = useState(false);
  const [busca, setBusca] = useState("");
  const [fSistema, setFSistema] = useState("TODOS");
  const [fTecnico, setFTecnico] = useState("TODOS");
  const [fModalidade, setFModalidade] = useState("TODOS");

  // Modal de Criar / Editar Visita ou Treinamento
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [clienteId, setClienteId] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [tipo, setTipo] = useState("VISITA_TECNICA");
  const [modalidade, setModalidade] = useState("PRESENCIAL");
  const [dataAtiv, setDataAtiv] = useState(new Date().toISOString().slice(0, 10));
  const [modulosEnv, setModulosEnv] = useState("");
  const [descricao, setDescricao] = useState("");
  const [necessitaRetorno, setNecessitaRetorno] = useState(false);
  const [proximoAcomp, setProximoAcomp] = useState("");
  const [saving, setSaving] = useState(false);

  async function load(force = false) {
    if (force) {
      invalidateCache("/api/visitas");
      invalidateCache("/api/viagens");
    }
    if (!force && !getCached("/api/visitas") && !getCached("/api/viagens")) {
      setLoading(true);
    }
    try {
      const [vD, vgD, cD] = await Promise.all([
        cachedFetch<{ visitas?: VisitaRow[] }>("/api/visitas", { force }),
        cachedFetch<{ viagens?: ViagemResumoRow[] }>("/api/viagens", { force }),
        cachedFetch<{ clientes?: ClienteRow[] }>("/api/clientes?situacao=ATIVO", { force }),
      ]);
      if (vD?.visitas) setVisitas(vD.visitas);
      if (vgD?.viagens) setViagens(vgD.viagens);
      if (cD?.clientes) setClientes(cD.clientes);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(false);
  }, []);

  function openNewModal() {
    setEditingId(null);
    setClienteId("");
    setTecnicoId(user?.tecnicoId ? String(user.tecnicoId) : "");
    setTipo("VISITA_TECNICA");
    setModalidade("PRESENCIAL");
    setDataAtiv(new Date().toISOString().slice(0, 10));
    setModulosEnv("");
    setDescricao("");
    setNecessitaRetorno(false);
    setProximoAcomp("");
    setModalOpen(true);
  }

  function openEditModal(v: VisitaRow) {
    setEditingId(v.id);
    setClienteId(String(v.cliente_id));
    setTecnicoId(v.tecnico_id ? String(v.tecnico_id) : "");
    setTipo(v.tipo_atividade);
    setModalidade(v.modalidade);
    setDataAtiv(String(v.data_atividade).slice(0, 10));
    setModulosEnv(v.modulos_envolvidos || "");
    setDescricao(v.descricao);
    setNecessitaRetorno(Boolean(v.necessita_retorno));
    setProximoAcomp(v.proximo_acompanhamento ? String(v.proximo_acompanhamento).slice(0, 10) : "");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/visitas", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          cliente_id: Number(clienteId),
          tecnico_id: tecnicoId ? Number(tecnicoId) : null,
          tipo_atividade: tipo,
          modalidade,
          data_atividade: dataAtiv,
          modulos_envolvidos: modulosEnv || null,
          descricao,
          necessita_retorno: necessitaRetorno,
          proximo_acompanhamento: necessitaRetorno && proximoAcomp ? proximoAcomp : null,
        }),
      });
      if (res.ok) {
        setModalOpen(false);
        load(true);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteVisita(id: number) {
    if (!confirm("Remover este registro de visita/treinamento?")) return;
    await fetch(`/api/visitas?id=${id}`, { method: "DELETE" });
    load(true);
  }

  const qNorm = normalizeText(busca);
  const filteredViagens = viagens.filter((vg) => {
    if (fSistema !== "TODOS") {
      const hasSys =
        vg.sistema_sigla === fSistema ||
        (vg.paradas || []).some((p) => p.sistema_sigla === fSistema);
      if (!hasSys) return false;
    }
    if (fTecnico !== "TODOS") {
      const hasTec = (vg.equipe || []).some((m) => String(m.id) === fTecnico);
      if (!hasTec) return false;
    }
    if (qNorm) {
      const hay = normalizeText(
        `${vg.titulo} ${vg.cliente_nome} ${vg.veiculo_nome || ""} ${vg.veiculo_placa || ""} ${(vg.paradas || []).map((p) => p.cliente_nome).join(" ")} ${(vg.equipe || []).map((m) => m.nome).join(" ")}`
      );
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  const filteredVisitas = visitas.filter((v) => {
    if (fSistema !== "TODOS" && v.sistema_sigla !== fSistema) return false;
    if (fTecnico !== "TODOS" && String(v.tecnico_id || "") !== fTecnico) return false;
    if (fModalidade !== "TODOS" && v.modalidade !== fModalidade) return false;
    if (qNorm) {
      const hay = normalizeText(
        `${v.cliente_nome} ${v.tecnico_nome || ""} ${v.descricao} ${v.modulos_envolvidos || ""} ${v.tipo_atividade}`
      );
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  const hasFilters = fSistema !== "TODOS" || fTecnico !== "TODOS" || fModalidade !== "TODOS" || Boolean(busca);

  return (
    <div className="space-y-3">
      {/* Barra Única Compacta e Moderna (mesmo padrão da Agenda) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
            <button
              onClick={() => setTab("TUDO")}
              className={`px-2.5 py-1 rounded-md transition-all ${
                tab === "TUDO" ? "bg-white text-[#0F294A] shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tudo ({filteredViagens.length + filteredVisitas.length})
            </button>
            <button
              onClick={() => setTab("VIAGENS")}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                tab === "VIAGENS" ? "bg-white text-orange-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CarFront className="w-3 h-3" /> Viagens ({filteredViagens.length})
            </button>
            <button
              onClick={() => setTab("VISITAS")}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition-all ${
                tab === "VISITAS" ? "bg-white text-teal-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Briefcase className="w-3 h-3" /> Visitas ({filteredVisitas.length})
            </button>
          </div>

          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar município, técnico ou carro..."
              className="pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg w-56 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 relative">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border flex items-center gap-1.5 transition-colors ${
              hasFilters || showFilters
                ? "bg-sky-50 border-sky-300 text-[#0284C7]"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filtros
            {hasFilters && <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />}
          </button>

          {showFilters && (
            <div className="absolute right-0 top-10 z-40 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0F294A] text-[11px] uppercase">Filtros</span>
                <button onClick={() => setShowFilters(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar município ou técnico..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg sm:hidden"
              />
              <select
                value={fSistema}
                onChange={(e) => setFSistema(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="TODOS">Sistema: Todos</option>
                <option value="SIS">Saúde (SIS)</option>
                <option value="SIE">Ensino (SIE)</option>
                <option value="SAS">Social (SAS)</option>
                <option value="SBB">Biblioteca (SBB)</option>
              </select>
              <select
                value={fTecnico}
                onChange={(e) => setFTecnico(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="TODOS">Técnico: Todos</option>
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
              <select
                value={fModalidade}
                onChange={(e) => setFModalidade(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="TODOS">Modalidade: Todas</option>
                <option value="PRESENCIAL">Presencial</option>
                <option value="REMOTO">Remoto</option>
                <option value="HIBRIDO">Híbrido</option>
              </select>
              {hasFilters && (
                <button
                  onClick={() => {
                    setFSistema("TODOS");
                    setFTecnico("TODOS");
                    setFModalidade("TODOS");
                    setBusca("");
                  }}
                  className="w-full py-1.5 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Limpar filtros
                </button>
              )}
            </div>
          )}

          {isLeaderOrAdmin && onOpenAgenda && (
            <button
              onClick={onOpenAgenda}
              className="px-3 py-1.5 text-[11px] font-bold bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-lg flex items-center gap-1 shadow-sm"
            >
              <CarFront className="w-3.5 h-3.5" /> Agendar Viagem
            </button>
          )}
          <button
            onClick={openNewModal}
            className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Registrar Visita
          </button>
        </div>
      </div>

      {/* Conteúdo Principal */}
      {loading ? (
        <CardsSkeleton count={4} />
      ) : (
        <div className="space-y-4">
          {/* SEÇÃO 1: VIAGENS DA EQUIPE (Padrão Laranja com Encaixes e Veículo) */}
          {(tab === "TUDO" || tab === "VIAGENS") && filteredViagens.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-orange-700 flex items-center gap-1.5">
                  <CarFront className="w-4 h-4 text-orange-500" /> Viagens da Equipe ({filteredViagens.length})
                </h3>
                {onOpenAgenda && (
                  <button
                    onClick={onOpenAgenda}
                    className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                  >
                    Ver no Calendário →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredViagens.map((vg) => {
                  const isDone = vg.status === "CONCLUIDA";
                  return (
                    <div
                      key={vg.id}
                      className={`bg-white rounded-xl border shadow-sm overflow-hidden flex flex-col justify-between transition-all ${
                        isDone
                          ? "border-emerald-200 opacity-85"
                          : "border-orange-200/90"
                      }`}
                    >
                      <div>
                        {/* Faixa compacta da Viagem */}
                        <div
                          className={`px-3 py-2 text-white flex items-center justify-between gap-2 ${
                            isDone
                              ? "bg-emerald-600"
                              : "bg-gradient-to-r from-orange-500 to-amber-500"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isDone ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <CarFront className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <h4
                              className={`text-xs font-extrabold truncate ${
                                isDone ? "line-through" : ""
                              }`}
                            >
                              {vg.titulo}
                            </h4>
                          </div>
                          <span className="text-[10px] font-bold bg-black/20 px-2 py-0.5 rounded-full shrink-0">
                            {formatDateBR(vg.data_saida)}
                            {vg.horario_saida ? ` • ${vg.horario_saida}` : ""}
                          </span>
                        </div>

                        <div className="p-3 space-y-2 text-xs">
                          {/* Resumo compacto Carro / Placa / Retorno */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1">
                              <CarFront className="w-3 h-3 text-orange-500" />
                              {vg.veiculo_nome || vg.veiculo || "A definir"}
                            </span>
                            {vg.veiculo_placa && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white font-mono text-[9.5px] font-bold">
                                {vg.veiculo_placa}
                              </span>
                            )}
                            {vg.data_retorno && (
                              <span className="text-slate-500 flex items-center gap-0.5">
                                <Clock className="w-3 h-3" /> {formatDateBR(vg.data_retorno)}
                              </span>
                            )}
                          </div>

                          {/* Paradas compactas */}
                          <div className="space-y-1">
                            {(vg.paradas || []).map((p, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-4 h-4 rounded-full bg-orange-500 text-white text-[9.5px] font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <span className="font-bold text-[#0F294A] truncate">
                                    {p.cliente_nome}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                                      SETOR_BADGE[p.sistema_sigla] || "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {p.sistema_sigla}
                                  </span>
                                </div>
                                <span className="text-[10.5px] text-slate-500 truncate">
                                  {p.tecnicos.map((t) => t.nome.split(" ")[0]).join(", ")}
                                </span>
                              </div>
                            ))}
                          </div>

                          {vg.orientacoes && (
                            <p className="text-[11px] text-slate-600 line-clamp-2">
                              <strong>Obs.:</strong> {vg.orientacoes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 text-[10.5px]">
                        <span
                          className={`font-bold ${
                            isDone ? "text-emerald-600" : "text-orange-600"
                          }`}
                        >
                          {isDone ? "✓ CONCLUÍDA" : vg.status}
                        </span>
                        {isLeaderOrAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={async () => {
                                const next = isDone ? "AGENDADA" : "CONCLUIDA";
                                const res = await fetch("/api/viagens", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ id: vg.id, status: next }),
                                });
                                if (res.ok) load(true);
                              }}
                              className={`px-2 py-0.5 rounded font-semibold inline-flex items-center gap-1 ${
                                isDone
                                  ? "bg-amber-50 hover:bg-amber-100 text-amber-700"
                                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              {isDone ? "Reabrir" : "Concluir"}
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm("Excluir esta viagem?")) return;
                                const res = await fetch(`/api/viagens?id=${vg.id}`, {
                                  method: "DELETE",
                                });
                                if (res.ok) load(true);
                              }}
                              className="px-2 py-0.5 rounded bg-red-50 hover:bg-red-100 text-red-600 font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Excluir
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* SEÇÃO 2: VISITAS E TREINAMENTOS (Padrão Teal/Azul-Marinho) */}
          {(tab === "TUDO" || tab === "VISITAS") && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-teal-700 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-teal-600" /> Visitas e Treinamentos ({filteredVisitas.length})
                </h3>
              </div>

              {filteredVisitas.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                  Nenhuma visita ou treinamento encontrado com os filtros atuais.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {filteredVisitas.map((v) => (
                    <div
                      key={v.id}
                      className="bg-white rounded-2xl border border-slate-200/90 hover:border-teal-300 shadow-sm transition-all overflow-hidden flex flex-col justify-between"
                    >
                      <div className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#0F294A] flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              {v.cliente_nome}
                            </span>
                            {v.sistema_sigla && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  SETOR_BADGE[v.sistema_sigla] || "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {v.sistema_sigla}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200/70 text-[10px] font-bold">
                              {v.tipo_atividade.replace(/_/g, " ")} • {v.modalidade}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500 shrink-0">
                            {formatDateBR(v.data_atividade)}
                          </span>
                        </div>

                        <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                          {v.descricao}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                            Técnico: {v.tecnico_nome || "—"}
                          </span>
                          {v.modulos_envolvidos && (
                            <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 font-medium">
                              Módulos: {v.modulos_envolvidos}
                            </span>
                          )}
                          {v.proximo_acompanhamento && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 font-semibold">
                              Retorno: {formatDateBR(v.proximo_acompanhamento)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(v)}
                          className="px-2.5 py-1 rounded-lg hover:bg-slate-200/70 text-slate-600 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Editar
                        </button>
                        <button
                          onClick={() => handleDeleteVisita(v.id)}
                          className="px-2.5 py-1 rounded-lg hover:bg-red-50 text-red-600 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Excluir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Modal Moderno de Registrar / Editar Visita ou Treinamento */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-[#0F294A] to-teal-700 text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-teal-200" />
                <div>
                  <h3 className="text-sm font-bold">
                    {editingId ? "Editar Visita / Treinamento" : "Registrar Visita ou Treinamento"}
                  </h3>
                  <p className="text-[11px] text-slate-200">
                    O técnico vinculado recebe notificação no sino e no Webmail corporativo
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Município / Cliente *</label>
                  <select
                    required
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Selecione o cliente...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.entidade_nome} ({c.sistema_sigla})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Técnico Responsável</label>
                  <select
                    value={tecnicoId}
                    onChange={(e) => setTecnicoId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Selecione o técnico...</option>
                    {tecnicos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="VISITA_TECNICA">Visita Técnica</option>
                    <option value="TREINAMENTO">Treinamento</option>
                    <option value="IMPLANTACAO">Implantação</option>
                    <option value="ACOMPANHAMENTO">Acompanhamento</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Modalidade</label>
                  <select
                    value={modalidade}
                    onChange={(e) => setModalidade(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="PRESENCIAL">Presencial</option>
                    <option value="REMOTO">Remoto</option>
                    <option value="HIBRIDO">Híbrido</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={dataAtiv}
                    onChange={(e) => setDataAtiv(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Módulos Envolvidos</label>
                <input
                  value={modulosEnv}
                  onChange={(e) => setModulosEnv(e.target.value)}
                  placeholder="Ex.: e-SUS, Farmácia, Secretaria Escolar..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição do Serviço *</label>
                <textarea
                  required
                  rows={3}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descreva o serviço realizado ou planejado (sem dados pessoais de cidadãos/pacientes)..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={necessitaRetorno}
                    onChange={(e) => setNecessitaRetorno(e.target.checked)}
                  />
                  Agendar data de retorno
                </label>
                {necessitaRetorno && (
                  <input
                    type="date"
                    value={proximoAcomp}
                    onChange={(e) => setProximoAcomp(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 rounded-xl font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white rounded-xl font-semibold"
                >
                  {saving ? "Salvando..." : editingId ? "Salvar Alterações" : "Registrar Atividade"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ==================== BASE DE CONHECIMENTO (ORIENTAÇÕES PASSO A PASSO + ARTIGOS/SQL) ==================== */
interface KbPasso {
  texto: string;
  imagem_url?: string | null;
  link_url?: string | null;
  link_label?: string | null;
}

interface KbItem {
  id: number;
  sistema_id: number | null;
  tipo_registro?: "ARTIGO" | "ORIENTACAO";
  titulo: string;
  resumo: string | null;
  categoria: string;
  sistema_sigla: string | null;
  problema: string | null;
  solucao: string;
  passos?: KbPasso[];
  comandos_sql: string | null;
  sql_destrutivo: number;
  autor_nome: string | null;
  atualizado_em: string;
}

export function ConhecimentoView({
  sistemas,
  initialOrientacaoId,
  initialOpenNewOrientacao,
  onConsumedInitial,
}: {
  sistemas: SistemaItem[];
  initialOrientacaoId?: number | null;
  initialOpenNewOrientacao?: boolean;
  onConsumedInitial?: () => void;
}) {
  const [artigos, setArtigos] = useState<KbItem[]>(
    () => getCached<{ artigos?: KbItem[] }>("/api/conhecimento?sistema=TODOS")?.artigos || []
  );
  const [tab, setTab] = useState<"ORIENTACAO" | "ARTIGO">("ORIENTACAO");
  const [fSys, setFSys] = useState("TODOS");
  const [busca, setBusca] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Campos comuns
  const [titulo, setTitulo] = useState("");
  const [sistemaId, setSistemaId] = useState("");
  const [categoria, setCategoria] = useState("Farmácia");
  const [resumo, setResumo] = useState("");

  // Campos de Artigo / SQL
  const [problema, setProblema] = useState("");
  const [solucao, setSolucao] = useState("");
  const [sql, setSql] = useState("");

  // Campos de Orientação Passo a Passo (cada passo com texto + link + imagem/print opcional!)
  const [passos, setPassos] = useState<KbPasso[]>([
    { texto: "", imagem_url: null, link_url: "", link_label: "" },
    { texto: "", imagem_url: null, link_url: "", link_label: "" },
    { texto: "", imagem_url: null, link_url: "", link_label: "" },
  ]);

  // Modal de Leitura Interativa da Orientação + Lightbox de imagem
  const [readingItem, setReadingItem] = useState<KbItem | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [zoomImg, setZoomImg] = useState<string | null>(null);

  async function load(force = false) {
    if (force) invalidateCache("/api/conhecimento");
    const key = `/api/conhecimento?sistema=${fSys}`;
    const d = await cachedFetch<{ artigos?: KbItem[] }>(key, { force });
    if (d?.artigos) setArtigos(d.artigos);
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fSys]);

  useEffect(() => {
    if (initialOpenNewOrientacao) {
      openNewForm("ORIENTACAO");
      onConsumedInitial?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenNewOrientacao]);

  useEffect(() => {
    if (initialOrientacaoId && artigos.length > 0) {
      const found = artigos.find((a) => a.id === initialOrientacaoId);
      if (found) {
        setTab("ORIENTACAO");
        setReadingItem(found);
        setCheckedSteps({});
        onConsumedInitial?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrientacaoId, artigos]);

  function openNewForm(targetTab: "ORIENTACAO" | "ARTIGO") {
    setTab(targetTab);
    setEditingId(null);
    setTitulo("");
    setSistemaId("");
    setCategoria(targetTab === "ORIENTACAO" ? "" : "PROCEDIMENTO");
    setResumo("");
    setProblema("");
    setSolucao("");
    setSql("");
    setPassos([
      { texto: "", imagem_url: null, link_url: "", link_label: "" },
      { texto: "", imagem_url: null, link_url: "", link_label: "" },
      { texto: "", imagem_url: null, link_url: "", link_label: "" },
    ]);
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(item: KbItem) {
    const isOri = item.tipo_registro === "ORIENTACAO" || (item.passos && item.passos.length > 0);
    setTab(isOri ? "ORIENTACAO" : "ARTIGO");
    setEditingId(item.id);
    setTitulo(item.titulo);
    setSistemaId(item.sistema_id ? String(item.sistema_id) : "");
    setCategoria(item.categoria || "");
    setResumo(item.resumo || "");
    setProblema(item.problema || "");
    setSolucao(item.solucao || "");
    setSql(item.comandos_sql || "");
    setPassos(
      item.passos && item.passos.length > 0
        ? item.passos.map((p) => ({
            texto: p.texto,
            imagem_url: p.imagem_url || null,
            link_url: p.link_url || "",
            link_label: p.link_label || "",
          }))
        : [{ texto: "", imagem_url: null, link_url: "", link_label: "" }]
    );
    setFormError(null);
    setShowForm(true);
  }

  function handleStepImageUpload(idx: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError("Cada imagem deve ter no máximo 1,5 MB.");
      return;
    }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setPassos((prev) =>
        prev.map((p, i) => (i === idx ? { ...p, imagem_url: dataUrl } : p))
      );
    };
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanPassos =
      tab === "ORIENTACAO"
        ? passos
            .map((p) => ({
              texto: p.texto.trim(),
              imagem_url: p.imagem_url || null,
              link_url: p.link_url?.trim() || null,
              link_label: p.link_label?.trim() || null,
            }))
            .filter((p) => p.texto.length > 0 || Boolean(p.imagem_url) || Boolean(p.link_url))
        : [];

    if (tab === "ORIENTACAO" && cleanPassos.length === 0) {
      setFormError("Adicione pelo menos 1 passo na orientação.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/conhecimento", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          tipo_registro: tab,
          titulo,
          sistema_id: sistemaId ? Number(sistemaId) : null,
          categoria: categoria.trim() || (tab === "ORIENTACAO" ? "GERAL" : "PROCEDIMENTO"),
          resumo: resumo || null,
          problema: tab === "ARTIGO" ? problema || null : null,
          solucao: tab === "ARTIGO" ? solucao : "",
          passos: cleanPassos,
          comandos_sql: sql || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFormError(d.error || "Erro ao salvar.");
        return;
      }
      setShowForm(false);
      setEditingId(null);
      invalidateCache("/api/dashboard");
      load(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remover este registro da Base de Conhecimento?")) return;
    await fetch(`/api/conhecimento?id=${id}`, { method: "DELETE" });
    invalidateCache("/api/dashboard");
    load(true);
  }

  const qNorm = normalizeText(busca);
  const orientacoes = artigos.filter((a) => {
    const isOri = a.tipo_registro === "ORIENTACAO" || (a.passos && a.passos.length > 0);
    if (!isOri) return false;
    if (!qNorm) return true;
    const stepsText = (a.passos || []).map((p) => p.texto).join(" ");
    return normalizeText(`${a.titulo} ${a.categoria} ${a.resumo || ""} ${a.sistema_sigla || ""} ${stepsText}`).includes(qNorm);
  });

  const artigosNormais = artigos.filter((a) => {
    const isOri = a.tipo_registro === "ORIENTACAO" || (a.passos && a.passos.length > 0);
    if (isOri) return false;
    if (!qNorm) return true;
    return normalizeText(`${a.titulo} ${a.categoria} ${a.problema || ""} ${a.solucao} ${a.sistema_sigla || ""}`).includes(qNorm);
  });

  return (
    <div className="space-y-4">
      {/* Cabeçalho com Abas: Orientações (Passo a Passo) | Artigos & Scripts SQL */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-[#0284C7]" /> Base de Conhecimento Técnica
            </h2>
            <p className="text-xs text-slate-500">
              Orientações passo a passo com prints, procedimentos e scripts SQL de referência.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl text-xs font-semibold">
              <button
                onClick={() => {
                  setTab("ORIENTACAO");
                  setShowForm(false);
                }}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                  tab === "ORIENTACAO"
                    ? "bg-white text-[#0F294A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ListChecks className="w-3.5 h-3.5 text-indigo-600" />
                Orientações ({orientacoes.length})
              </button>
              <button
                onClick={() => {
                  setTab("ARTIGO");
                  setShowForm(false);
                }}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                  tab === "ARTIGO"
                    ? "bg-white text-[#0F294A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BookMarked className="w-3.5 h-3.5 text-[#0284C7]" />
                Artigos &amp; SQL ({artigosNormais.length})
              </button>
            </div>

            <button
              onClick={() => openNewForm(tab)}
              className={`px-3.5 py-2 text-xs font-semibold text-white rounded-xl flex items-center gap-1.5 shadow-sm ${
                tab === "ORIENTACAO"
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "bg-[#0284C7] hover:bg-[#0369A1]"
              }`}
            >
              <Plus className="w-4 h-4" />
              {tab === "ORIENTACAO" ? "Nova Orientação" : "Novo Artigo"}
            </button>
          </div>
        </div>

        {/* Barra de Pesquisa + Filtro de Sistema */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={
                tab === "ORIENTACAO"
                  ? "Buscar orientação (ex.: Farmácia, e-SUS, solicitar usuário, exportar)..."
                  : "Buscar artigo, erro ou comando SQL..."
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>
          <select
            value={fSys}
            onChange={(e) => setFSys(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="TODOS">Todos os sistemas</option>
            <option value="SIS">Saúde (SIS)</option>
            <option value="SIE">Ensino (SIE)</option>
            <option value="SAS">Social (SAS)</option>
            <option value="SBB">Biblioteca (SBB)</option>
            <option value="INFRA">Infraestrutura / Geral</option>
          </select>
        </div>
      </div>

      {/* Formulário de Criação / Edição */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-1.5">
              {tab === "ORIENTACAO" ? (
                <>
                  <ListChecks className="w-4 h-4 text-indigo-600" />
                  {editingId ? "Editar Orientação (Passo a Passo)" : "Nova Orientação (Passo a Passo)"}
                </>
              ) : (
                <>
                  <BookMarked className="w-4 h-4 text-[#0284C7]" />
                  {editingId ? "Editar Artigo / Script SQL" : "Novo Artigo / Script SQL"}
                </>
              )}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={
                tab === "ORIENTACAO"
                  ? "Título (ex.: Correções da Farmácia / Exportação SI-BNAFAR) *"
                  : "Título do artigo *"
              }
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg font-semibold"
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
              placeholder="Módulo / Tema (ex.: Farmácia, e-SUS)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          {tab === "ORIENTACAO" ? (
            <>
              <textarea
                rows={2}
                value={resumo}
                onChange={(e) => setResumo(e.target.value)}
                placeholder="Resumo / Quando usar esta orientação (opcional)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />

              {/* Passos numerados com anexo de link e print/imagem por passo */}
              <div className="bg-indigo-50/40 border border-indigo-200/80 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-indigo-900">
                    Etapas do Passo a Passo (anexe link e/ou print em qualquer passo)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPassos((prev) => [
                        ...prev,
                        { texto: "", imagem_url: null, link_url: "", link_label: "" },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar Passo
                  </button>
                </div>

                <div className="space-y-2.5">
                  {passos.map((p, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-200 rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-1">
                          {idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={p.texto}
                          onChange={(e) =>
                            setPassos((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, texto: e.target.value } : item
                              )
                            )
                          }
                          placeholder={`Passo ${idx + 1}: o que fazer, onde entrar, qual usuário solicitar, o que exportar...`}
                          className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex flex-col gap-1 shrink-0">
                          <label
                            title="Anexar imagem/print neste passo"
                            className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <Upload className="w-3.5 h-3.5" /> Print
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => handleStepImageUpload(idx, e)}
                              className="hidden"
                            />
                          </label>
                          {passos.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPassos((prev) => prev.filter((_, i) => i !== idx))
                              }
                              title="Remover passo"
                              className="px-2 py-1 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Link opcional neste passo */}
                      <div className="pl-8 grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        <div className="relative sm:col-span-2">
                          <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                          <input
                            type="url"
                            value={p.link_url || ""}
                            onChange={(e) =>
                              setPassos((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, link_url: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Link deste passo (opcional: https://...)"
                            className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <input
                          value={p.link_label || ""}
                          onChange={(e) =>
                            setPassos((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, link_label: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Nome do botão (opcional)"
                          className="px-2.5 py-1.5 text-[11.5px] bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      {p.imagem_url && (
                        <div className="relative ml-8 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 inline-block max-w-xs">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.imagem_url}
                            alt={`Print do passo ${idx + 1}`}
                            className="max-h-36 object-contain"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPassos((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, imagem_url: null } : item
                                )
                              )
                            }
                            className="absolute top-1 right-1 p-1 bg-slate-900/75 text-white rounded-full"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <textarea
                rows={2}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                placeholder="SQL ou comando complementar (opcional)..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </>
          ) : (
            <>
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
                placeholder="Solução *"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <textarea
                rows={3}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                placeholder="Comandos SQL de referência (opcional — apresentado apenas como texto)..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`px-5 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-60 ${
                tab === "ORIENTACAO"
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "bg-[#0284C7] hover:bg-[#0369A1]"
              }`}
            >
              {saving
                ? "Salvando..."
                : editingId
                  ? "Salvar Alterações"
                  : tab === "ORIENTACAO"
                    ? "Salvar Orientação"
                    : "Publicar Artigo"}
            </button>
          </div>
        </form>
      )}

      {/* ABA 1: ORIENTAÇÕES PASSO A PASSO */}
      {tab === "ORIENTACAO" ? (
        orientacoes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
            <ListChecks className="w-8 h-8 text-indigo-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Nenhuma orientação passo a passo cadastrada ainda
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crie guias práticos como <strong>&ldquo;Correções da Farmácia&rdquo;</strong>, onde cada etapa explica o que fazer, qual usuário solicitar, o que exportar e traz prints da tela.
            </p>
            <button
              onClick={() => openNewForm("ORIENTACAO")}
              className="mt-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Criar Primeira Orientação
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {orientacoes.map((o) => {
              const steps = o.passos || [];
              const imgCount = steps.filter((s) => Boolean(s.imagem_url)).length;
              return (
                <div
                  key={o.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-sm hover:shadow-md transition-all p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-[#0F294A] text-white font-bold text-[10px]">
                          {o.sistema_sigla || "GERAL"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                          {o.categoria}
                        </span>
                        {imgCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold inline-flex items-center gap-0.5">
                            <ImageIcon className="w-2.5 h-2.5" /> {imgCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() => openEditForm(o)}
                          title="Editar orientação"
                          className="p-1 text-slate-400 hover:text-[#0284C7] rounded"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(o.id)}
                          title="Excluir orientação"
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="text-sm font-extrabold text-[#0F294A] leading-snug">
                      {o.titulo}
                    </h3>

                    {o.resumo && (
                      <p className="text-xs text-slate-500 line-clamp-2">{o.resumo}</p>
                    )}

                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 space-y-1.5">
                      {steps.slice(0, 3).map((s, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-[11.5px] text-slate-700">
                          <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="line-clamp-1">{s.texto || "(Print anexado)"}</span>
                        </div>
                      ))}
                      {steps.length > 3 && (
                        <p className="text-[10.5px] font-semibold text-indigo-600 pl-6">
                          + {steps.length - 3} passo{steps.length - 3 === 1 ? "" : "s"}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        setReadingItem(o);
                        setCheckedSteps({});
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                      Abrir Passo a Passo ({steps.length}) <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 px-0.5">
                      <span>Por {o.autor_nome || "Equipe"}</span>
                      <span>{formatDateBR(o.atualizado_em)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* ABA 2: ARTIGOS & SCRIPTS SQL */
        <div className="space-y-3">
          {artigosNormais.map((a) => (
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
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    {a.autor_nome || "—"} • {formatDateBR(a.atualizado_em)}
                  </span>
                  <button
                    onClick={() => openEditForm(a)}
                    className="p-1 text-slate-400 hover:text-[#0284C7]"
                    title="Editar"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    title="Excluir"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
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
          {artigosNormais.length === 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Nenhum artigo publicado nesta categoria.
            </div>
          )}
        </div>
      )}

      {/* Modal de Leitura Interativa da Orientação (com prints clicáveis e checklist) */}
      {readingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => setReadingItem(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-[#0F294A] text-white flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/20">
                    {readingItem.sistema_sigla || "GERAL"}
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15">
                    {readingItem.categoria}
                  </span>
                </div>
                <h3 className="text-base font-extrabold mt-1.5 leading-snug">
                  {readingItem.titulo}
                </h3>
                <p className="text-[11px] text-indigo-100 mt-0.5">
                  Por {readingItem.autor_nome || "Equipe"} • Atualizado em {formatDateBR(readingItem.atualizado_em)}
                </p>
              </div>
              <button
                onClick={() => setReadingItem(null)}
                className="p-1 hover:bg-white/15 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {readingItem.resumo && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 whitespace-pre-wrap">
                  {readingItem.resumo}
                </div>
              )}

              {(() => {
                const steps = readingItem.passos || [];
                const doneCount = steps.filter((_, i) => checkedSteps[i]).length;
                const pct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F294A]">
                        Checklist de Execução ({doneCount}/{steps.length})
                      </span>
                      <span className="font-bold text-indigo-600">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="space-y-2.5">
                      {steps.map((step, i) => {
                        const done = Boolean(checkedSteps[i]);
                        return (
                          <div
                            key={i}
                            className={`rounded-xl border p-3.5 transition-all space-y-2.5 ${
                              done
                                ? "bg-emerald-50/70 border-emerald-200"
                                : "bg-white border-slate-200 hover:border-indigo-300"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setCheckedSteps((prev) => ({ ...prev, [i]: !prev[i] }))
                              }
                              className="w-full text-left flex items-start gap-3"
                            >
                              <span
                                className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                  done
                                    ? "bg-emerald-500 text-white"
                                    : "bg-indigo-100 text-indigo-700"
                                }`}
                              >
                                {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                              </span>
                              <span
                                className={`text-xs leading-relaxed whitespace-pre-wrap ${
                                  done ? "line-through text-slate-400" : "text-slate-800 font-medium"
                                }`}
                              >
                                {step.texto}
                              </span>
                            </button>

                            {step.link_url && (
                              <div className="pl-9">
                                <a
                                  href={step.link_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0284C7] text-xs font-semibold transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  <span>{step.link_label || step.link_url}</span>
                                </a>
                              </div>
                            )}

                            {step.imagem_url && (
                              <div className="pl-9">
                                <button
                                  type="button"
                                  onClick={() => setZoomImg(step.imagem_url!)}
                                  title="Clique para ampliar o print"
                                  className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 hover:ring-2 hover:ring-indigo-400 transition-all"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={step.imagem_url}
                                    alt={`Print do passo ${i + 1}`}
                                    className="max-h-56 object-contain"
                                  />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {readingItem.comandos_sql && (
                <div className="bg-slate-900 text-slate-100 rounded-xl p-3 font-mono text-[11px] overflow-x-auto relative">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(readingItem.comandos_sql!);
                      setCopiedId(readingItem.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="absolute top-2 right-2 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[10px] flex items-center gap-1"
                  >
                    {copiedId === readingItem.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === readingItem.id ? "Copiado" : "Copiar SQL"}
                  </button>
                  <pre className="pr-20">{readingItem.comandos_sql}</pre>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/70">
              <button
                type="button"
                onClick={() => setCheckedSteps({})}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Desmarcar todos
              </button>
              <button
                type="button"
                onClick={() => setReadingItem(null)}
                className="px-4 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox de Imagem Ampliada */}
      {zoomImg && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomImg(null)}
        >
          <div className="relative max-w-5xl max-h-[90vh]">
            <button
              onClick={() => setZoomImg(null)}
              className="absolute -top-3 -right-3 p-1.5 bg-white text-slate-900 rounded-full shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImg}
              alt="Print ampliado"
              className="max-w-full max-h-[86vh] rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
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

