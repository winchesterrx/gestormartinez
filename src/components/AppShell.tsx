"use client";

import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  HeartPulse,
  GraduationCap,
  Users,
  BookOpen,
  KeyRound,
  UserCog,
  ClipboardList,
  Calendar,
  BookMarked,
  HardDrive,
  History,
  Upload,
  Shield,
  LogOut,
  Search,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import type { ActiveView, ModuloItem, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { AuthScreen } from "./AuthScreen";
import { DashboardView } from "./DashboardView";
import { SistemaTableView } from "./SistemaTableView";
import { ClienteFichaDrawer } from "./ClienteFichaDrawer";
import { AcessosCentralView } from "./AcessosCentralView";
import {
  EquipeView,
  PendenciasView,
  VisitasView,
  ConhecimentoView,
  BasesTesteView,
} from "./OperationalViews";
import { HistoricoView, ImportacaoView, AdministracaoView } from "./AdminViews";

export function AppShell() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);
  const [version, setVersion] = useState("1.0.0");

  const [view, setView] = useState<ActiveView>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sistemas, setSistemas] = useState<SistemaItem[]>([]);
  const [modulos, setModulos] = useState<ModuloItem[]>([]);
  const [tecnicos, setTecnicos] = useState<TecnicoItem[]>([]);

  const [fichaClienteId, setFichaClienteId] = useState<number | null>(null);
  const [initialTecFilter, setInitialTecFilter] = useState<number | null>(null);

  // Pesquisa global
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    clientes: { id: number; entidade_nome: string; sistema_sigla: string; situacao: string }[];
    artigos: { id: number; titulo: string; sistema_sigla: string | null }[];
    pendencias: { id: number; titulo: string; status: string }[];
  } | null>(null);

  // Troca de senha
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);

  async function checkAuth() {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      setNeedsSetup(Boolean(data.needsSetup));
      setUser(data.user || null);
      if (data.version) setVersion(data.version);
    } finally {
      setAuthLoading(false);
    }
  }

  async function loadBaseMetadata() {
    const [sRes, tRes] = await Promise.all([
      fetch("/api/sistemas"),
      fetch("/api/tecnicos"),
    ]);
    if (sRes.ok) {
      const sd = await sRes.json();
      setSistemas(sd.sistemas || []);
      setModulos(sd.modulos || []);
    }
    if (tRes.ok) {
      const td = await tRes.json();
      setTecnicos(td.tecnicos || []);
    }
  }

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user) {
      loadBaseMetadata();
    }
  }, [user]);

  useEffect(() => {
    if (globalQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(globalQuery.trim())}`);
      if (res.ok) setSearchResults(await res.json());
    }, 250);
    return () => clearTimeout(timer);
  }, [globalQuery]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setView("dashboard");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdMsg(null);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senhaAtual, novaSenha }),
    });
    const d = await res.json();
    if (!res.ok) {
      setPwdMsg(d.error || "Erro ao alterar senha.");
      return;
    }
    setSenhaAtual("");
    setNovaSenha("");
    setPwdMsg("Senha alterada com sucesso!");
    setTimeout(() => {
      setShowPwdModal(false);
      setPwdMsg(null);
    }, 1200);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0F294A] text-white text-sm">
        Carregando Central de Gestão Técnica...
      </div>
    );
  }

  if (!user || needsSetup) {
    return (
      <AuthScreen
        needsSetup={needsSetup}
        version={version}
        onAuthenticated={checkAuth}
      />
    );
  }

  const navItems: {
    id: ActiveView;
    label: string;
    icon: React.ReactNode;
    section?: string;
    hidden?: boolean;
  }[] = [
    { id: "dashboard", label: "Visão Geral", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "SIS", label: "Saúde (SIS)", icon: <HeartPulse className="w-4 h-4 text-teal-400" />, section: "Clientes" },
    { id: "SIE", label: "Ensino (SIE)", icon: <GraduationCap className="w-4 h-4 text-blue-400" /> },
    { id: "SAS", label: "Social (SAS)", icon: <Users className="w-4 h-4 text-amber-400" /> },
    { id: "SBB", label: "Biblioteca (SBB)", icon: <BookOpen className="w-4 h-4 text-purple-400" /> },
    {
      id: "acessos",
      label: "Acessos",
      icon: <KeyRound className="w-4 h-4" />,
      section: "Operação",
      hidden: !user.permissoes.consultar_credenciais,
    },
    { id: "equipe", label: "Equipe Técnica", icon: <UserCog className="w-4 h-4" /> },
    { id: "pendencias", label: "Pendências", icon: <ClipboardList className="w-4 h-4" /> },
    { id: "visitas", label: "Visitas e Treinamentos", icon: <Calendar className="w-4 h-4" /> },
    { id: "conhecimento", label: "Base de Conhecimento", icon: <BookMarked className="w-4 h-4" />, section: "Infraestrutura" },
    { id: "bases-teste", label: "Bases de Teste", icon: <HardDrive className="w-4 h-4" /> },
    {
      id: "historico",
      label: "Histórico",
      icon: <History className="w-4 h-4" />,
      section: "Governança",
      hidden: !user.permissoes.consultar_auditoria,
    },
    {
      id: "importacao",
      label: "Importação",
      icon: <Upload className="w-4 h-4" />,
      hidden: !user.permissoes.realizar_importacoes,
    },
    {
      id: "administracao",
      label: "Administração",
      icon: <Shield className="w-4 h-4" />,
      hidden: !user.permissoes.gerenciar_usuarios,
    },
  ];

  const activeSistema = sistemas.find((s) => s.sigla === view);
  const activeSistemaModulos = activeSistema
    ? modulos.filter((m) => m.sistema_id === activeSistema.id && m.ativo === 1)
    : [];

  return (
    <div className="min-h-screen flex bg-[#F1F5F9]">
      {/* Sidebar Desktop */}
      <aside
        className={`hidden md:flex flex-col bg-[#0F294A] text-slate-200 transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-800">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-widest text-sky-300 uppercase truncate">
                FIORILLI | MARTINEZ
              </p>
              <p className="text-xs font-bold text-white truncate">
                Central Técnica
              </p>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
            title={sidebarCollapsed ? "Expandir menu" : "Recolher menu"}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
          {navItems
            .filter((i) => !i.hidden)
            .map((item) => (
              <React.Fragment key={item.id}>
                {item.section && !sidebarCollapsed && (
                  <div className="px-2.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {item.section}
                  </div>
                )}
                <button
                  onClick={() => setView(item.id)}
                  title={item.label}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                    view === item.id
                      ? "bg-[#0284C7] text-white font-semibold shadow-sm"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              </React.Fragment>
            ))}
        </nav>

        <div className="p-2 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-red-500/20 hover:text-red-200 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Sair</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-[#0F294A] text-white flex flex-col h-full shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="text-xs font-bold">FIORILLI | MARTINEZ</span>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
              {navItems
                .filter((i) => !i.hidden)
                .map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs ${
                      view === item.id ? "bg-[#0284C7] text-white font-semibold" : "text-slate-200"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
            </nav>
            <button
              onClick={handleLogout}
              className="m-2 flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-200 hover:bg-red-500/20"
            >
              <LogOut className="w-4 h-4" /> Sair
            </button>
          </div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Área Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Cabeçalho */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden lg:block">
              <h1 className="text-sm font-bold text-[#0F294A] leading-tight">
                Central de Gestão Técnica — FIORILLI | MARTINEZ &amp; CARVALHO
              </h1>
            </div>
          </div>

          {/* Pesquisa Global */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Pesquisa global: município, artigo ou pendência..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0284C7]"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 top-10 bg-white border border-slate-200 rounded-xl shadow-2xl p-3 z-50 max-h-80 overflow-y-auto text-xs space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Resultados da pesquisa
                  </span>
                  <button
                    onClick={() => {
                      setGlobalQuery("");
                      setSearchResults(null);
                    }}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {searchResults.clientes.length > 0 && (
                  <div>
                    <p className="font-bold text-slate-700 mb-1">Clientes</p>
                    {searchResults.clientes.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setFichaClienteId(c.id);
                          setSearchResults(null);
                          setGlobalQuery("");
                        }}
                        className="w-full text-left px-2 py-1.5 hover:bg-sky-50 rounded flex items-center justify-between"
                      >
                        <span className="font-semibold text-[#0F294A]">{c.entidade_nome}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                          {c.sistema_sigla}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.artigos.length > 0 && (
                  <div>
                    <p className="font-bold text-slate-700 mb-1">Base de Conhecimento</p>
                    {searchResults.artigos.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => {
                          setView("conhecimento");
                          setSearchResults(null);
                          setGlobalQuery("");
                        }}
                        className="w-full text-left px-2 py-1.5 hover:bg-sky-50 rounded truncate"
                      >
                        {a.titulo}
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.clientes.length === 0 &&
                  searchResults.artigos.length === 0 &&
                  searchResults.pendencias.length === 0 && (
                    <p className="text-slate-500">Nenhum resultado encontrado.</p>
                  )}
              </div>
            )}
          </div>

          {/* Usuário + Versão */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-500">
              v{version}
            </span>
            <button
              onClick={() => setShowPwdModal(true)}
              title="Alterar minha senha"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
            >
              <Lock className="w-4 h-4" />
            </button>
            <div className="text-right leading-tight">
              <p className="text-xs font-bold text-slate-800">{user.nome}</p>
              <p className="text-[10px] font-semibold text-[#0284C7]">{user.perfil}</p>
            </div>
          </div>
        </header>

        {/* Conteúdo */}
        <main className="flex-1 p-4 sm:p-5 max-w-[1600px] w-full mx-auto">
          {view === "dashboard" && (
            <DashboardView
              onNavigate={(v) => setView(v)}
              onSelectTecnico={(tecId) => {
                setInitialTecFilter(tecId);
                setView("SIS");
              }}
            />
          )}

          {activeSistema && (
            <SistemaTableView
              sistema={activeSistema}
              modulos={activeSistemaModulos}
              tecnicos={tecnicos}
              user={user}
              initialTecnicoFilter={initialTecFilter}
              onClearInitialTecnico={() => setInitialTecFilter(null)}
              onOpenFicha={(id) => setFichaClienteId(id)}
            />
          )}

          {view === "acessos" && <AcessosCentralView user={user} />}
          {view === "equipe" && (
            <EquipeView tecnicos={tecnicos} user={user} onReload={loadBaseMetadata} />
          )}
          {view === "pendencias" && (
            <PendenciasView tecnicos={tecnicos} sistemas={sistemas} />
          )}
          {view === "visitas" && <VisitasView tecnicos={tecnicos} />}
          {view === "conhecimento" && <ConhecimentoView sistemas={sistemas} />}
          {view === "bases-teste" && (
            <BasesTesteView sistemas={sistemas} tecnicos={tecnicos} />
          )}
          {view === "historico" && <HistoricoView user={user} />}
          {view === "importacao" && <ImportacaoView user={user} />}
          {view === "administracao" && (
            <AdministracaoView
              user={user}
              tecnicos={tecnicos}
              onSystemsChanged={loadBaseMetadata}
            />
          )}
        </main>
      </div>

      {/* Drawer Ficha Completa */}
      {fichaClienteId && (
        <ClienteFichaDrawer
          clienteId={fichaClienteId}
          user={user}
          onClose={() => setFichaClienteId(null)}
          onSelectOtherCliente={(id) => setFichaClienteId(id)}
        />
      )}

      {/* Modal Alterar Senha */}
      {showPwdModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-3"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-[#0F294A]">Alterar Minha Senha</h3>
              <button type="button" onClick={() => setShowPwdModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {pwdMsg && (
              <p className="text-xs p-2 rounded bg-sky-50 text-sky-900">{pwdMsg}</p>
            )}
            <input
              type="password"
              required
              value={senhaAtual}
              onChange={(e) => setSenhaAtual(e.target.value)}
              placeholder="Senha atual"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="password"
              required
              minLength={8}
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              placeholder="Nova senha (mínimo 8 caracteres)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg"
              >
                Alterar Senha
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

