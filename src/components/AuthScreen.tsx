"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Lock, User, KeyRound, AlertCircle, CheckCircle2 } from "lucide-react";

interface AuthScreenProps {
  needsSetup: boolean;
  version: string;
  onAuthenticated: () => void;
}

export function AuthScreen({ needsSetup, version, onAuthenticated }: AuthScreenProps) {
  const [login, setLogin] = useState(needsSetup ? "abner.fontes" : "");
  const [nome, setNome] = useState(needsSetup ? "Abner Fontes" : "");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("cm_session_expired") === "1") {
        setSessionExpired(true);
        sessionStorage.removeItem("cm_session_expired");
      }
    } catch {
      // ignora
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (senha.length < 8) {
        setError("A senha administrativa deve ter no mínimo 8 caracteres.");
        return;
      }
      if (senha !== confirmarSenha) {
        setError("As senhas não coincidem.");
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = needsSetup ? "/api/auth/setup" : "/api/auth/login";
      const payload = needsSetup
        ? { nome, login, email, senha }
        : { login, senha };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha na autenticação.");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Não foi possível comunicar com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0F294A] px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header institucional */}
        <div className="bg-[#0F294A] text-white px-7 py-6 border-b border-slate-800">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#0284C7] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-sky-300 uppercase">
                FIORILLI | MARTINEZ &amp; CARVALHO
              </p>
              <h1 className="text-lg font-bold leading-tight">
                Central de Gestão Técnica
              </h1>
            </div>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {needsSetup
              ? "Primeiro acesso: configure a conta do Administrador / Líder do Setor."
              : "Acesso restrito à equipe técnica autorizada."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-7 space-y-4">
          {sessionExpired && !needsSetup && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs text-amber-900 flex gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Sua sessão expirou por inatividade. Faça login novamente para continuar.
              </span>
            </div>
          )}

          {needsSetup && (
            <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 text-xs text-sky-900 flex gap-2">
              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>
                Nenhuma conta foi criada ainda. Defina o administrador inicial com
                uma senha forte (nenhuma senha padrão existe no código-fonte).
              </span>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {needsSetup && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  placeholder="Ex.: Abner Fontes"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail corporativo (opcional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  placeholder="abner@martinez.inf.br"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Usuário
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                required
                autoComplete="username"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                placeholder="seu.usuario"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                autoComplete={needsSetup ? "new-password" : "current-password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                placeholder="••••••••"
              />
            </div>
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirmar Senha
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  placeholder="••••••••"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors"
          >
            {loading
              ? "Processando..."
              : needsSetup
                ? "Criar Administrador e Entrar"
                : "Entrar na Central"}
          </button>

          <div className="pt-2 text-center text-[11px] text-slate-400">
            Central Martinez Web v{version} • Ambiente Corporativo Seguro
          </div>
        </form>
      </div>
    </div>
  );
}

