"use client";

import React, { useEffect, useRef, useState } from "react";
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
  PanelLeftClose,
  PanelLeftOpen,
  Lock,
  Plus,
  ShieldCheck,
  Bell,
  CalendarDays,
  AlertTriangle,
  Sun,
  Moon,
  RefreshCw,
  Eye,
  Trash2,
  BellRing,
} from "lucide-react";
import type { ActiveView, ModuloItem, SistemaItem, TecnicoItem, UserSession } from "@/types";
import { formatDateBR } from "@/lib/utils";
import { clearAllCache, prefetchUrls } from "@/lib/clientCache";
import {
  getFlamengoThemePreference,
  isAbnerUser,
  setFlamengoThemePreference,
} from "@/lib/flamengoTheme";
import { AuthScreen } from "./AuthScreen";
import { DashboardView } from "./DashboardView";
import { SistemaTableView } from "./SistemaTableView";
import { ClienteFichaDrawer } from "./ClienteFichaDrawer";
import { ClienteFormModal } from "./ClienteFormModal";
import { AcessosCentralView } from "./AcessosCentralView";
import { AgendaCalendarView } from "./AgendaCalendarView";
import { RamaisFloatingWidget } from "./RamaisFloatingWidget";
import {
  EquipeView,
  PendenciasView,
  VisitasView,
  ConhecimentoView,
  BasesTesteView,
} from "./OperationalViews";
import { HistoricoView, ImportacaoView, AdministracaoView } from "./AdminViews";

const VIEW_TITLES: Record<ActiveView, { title: string; subtitle: string }> = {
  dashboard: { title: "Visão Geral", subtitle: "Painel gerencial e mural do suporte" },
  SIS: { title: "Saúde — SIS / SISWEB", subtitle: "Municípios, módulos e infraestrutura" },
  SIE: { title: "Ensino — SIE / SIEWEB", subtitle: "Municípios, módulos e infraestrutura" },
  SAS: { title: "Assistência Social — SAS", subtitle: "Municípios, módulos e infraestrutura" },
  SBB: { title: "Biblioteca — SBB", subtitle: "Municípios, módulos e infraestrutura" },
  acessos: { title: "Central de Acessos", subtitle: "Servidores, AnyDesk, RDP e links" },
  equipe: { title: "Equipe Técnica", subtitle: "Responsabilidades, usuários e permissões" },
  agenda: { title: "Agenda & Calendário", subtitle: "Visitas, viagens, retornos e pendências (Mensal, Semanal e Kanban)" },
  pendencias: { title: "Pendências", subtitle: "Demandas internas e chamados Fiorilli" },
  visitas: { title: "Visitas e Treinamentos", subtitle: "Histórico de atendimentos" },
  conhecimento: { title: "Base de Conhecimento", subtitle: "Procedimentos e scripts SQL" },
  "bases-teste": { title: "Bases de Teste", subtitle: "Controle de atualização de homologação" },
  historico: { title: "Histórico e Auditoria", subtitle: "Registro de operações no sistema" },
  importacao: { title: "Importação", subtitle: "Migração de HTML legado e Favoritos" },
  administracao: { title: "Administração", subtitle: "Usuários, perfis, módulos e atalhos" },
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  LIDER: "Líder",
  TECNICO: "Técnico",
  CONSULTA: "Consulta",
};

export function AppShell() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);
  const [version, setVersion] = useState("1.0.0");

  const [view, setView] = useState<ActiveView>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [flamengoTheme, setFlamengoTheme] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [sistemas, setSistemas] = useState<SistemaItem[]>([]);
  const [modulos, setModulos] = useState<ModuloItem[]>([]);
  const [tecnicos, setTecnicos] = useState<TecnicoItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const [fichaClienteId, setFichaClienteId] = useState<number | null>(null);
  const [initialTecFilter, setInitialTecFilter] = useState<number | null>(null);
  const [kbInitialOrientacaoId, setKbInitialOrientacaoId] = useState<number | null>(null);
  const [kbInitialOpenNew, setKbInitialOpenNew] = useState(false);
  const [agendaOpenPendId, setAgendaOpenPendId] = useState<number | null>(null);
  const [agendaOpenViagemId, setAgendaOpenViagemId] = useState<number | null>(null);

  // Novo Município Global (acessível direto pelo Navbar e pelo Header!)
  const [showSystemPicker, setShowSystemPicker] = useState(false);
  const [globalNewClientSys, setGlobalNewClientSys] = useState<
    "SIS" | "SIE" | "SAS" | "SBB" | null
  >(null);

  // Pesquisa global + atalho Ctrl+K
  const searchInputRef = useRef<HTMLInputElement>(null);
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

  // Painel de Notificações / Alertas no Header
  const [showNotif, setShowNotif] = useState(false);
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>([]);
  const [pinnedNotifs, setPinnedNotifs] = useState<string[]>([]);
  const [notifs, setNotifs] = useState<{
    total: number;
    urgentes: number;
    pessoaisNaoLidas?: number;
    notificacoes: {
      id: string;
      dbId?: number;
      referenciaId?: number | null;
      tipoRef?: "PENDENCIA" | "VIAGEM" | "VISITA" | "BASE" | "ACESSO";
      categoria: string;
      severidade: "URGENTE" | "ALERTA" | "INFO";
      titulo: string;
      detalhe: string;
      dataRef: string | null;
      targetView: ActiveView;
    }[];
  }>({ total: 0, urgentes: 0, pessoaisNaoLidas: 0, notificacoes: [] });

  useEffect(() => {
    try {
      const dis = JSON.parse(localStorage.getItem("cm_dismissed_notifs") || "[]");
      const pin = JSON.parse(localStorage.getItem("cm_pinned_notifs") || "[]");
      if (Array.isArray(dis)) setDismissedNotifs(dis);
      if (Array.isArray(pin)) setPinnedNotifs(pin);
    } catch {
      // ignora
    }
  }, []);

  async function loadNotifs() {
    try {
      const res = await fetch("/api/notificacoes");
      if (res.ok) setNotifs(await res.json());
    } catch {
      // ignora
    }
  }

  async function markNotifRead(dbId?: number, all = false) {
    try {
      await fetch("/api/notificacoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(all ? { marcarTodas: true } : { dbId }),
      });
      loadNotifs();
    } catch {
      // ignora
    }
  }

  function dismissNotif(n: { id: string; dbId?: number }) {
    if (n.dbId) {
      markNotifRead(n.dbId, false);
    }
    setDismissedNotifs((prev) => {
      const next = Array.from(new Set([...prev, n.id]));
      try {
        localStorage.setItem("cm_dismissed_notifs", JSON.stringify(next.slice(-100)));
      } catch {
        // ignora
      }
      return next;
    });
    setPinnedNotifs((prev) => {
      const next = prev.filter((x) => x !== n.id);
      try {
        localStorage.setItem("cm_pinned_notifs", JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  }

  function toggleKeepNotifying(id: string) {
    setPinnedNotifs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem("cm_pinned_notifs", JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  }

  function openNotifTarget(n: {
    id: string;
    dbId?: number;
    referenciaId?: number | null;
    tipoRef?: "PENDENCIA" | "VIAGEM" | "VISITA" | "BASE" | "ACESSO";
    targetView: ActiveView;
  }) {
    const keepPinned = pinnedNotifs.includes(n.id);
    if (n.dbId && !keepPinned) {
      markNotifRead(n.dbId, false);
    }
    setShowNotif(false);
    if (n.tipoRef === "PENDENCIA" && n.referenciaId) {
      setAgendaOpenPendId(n.referenciaId);
      setAgendaOpenViagemId(null);
      setView("agenda");
      return;
    }
    if (n.tipoRef === "VIAGEM" && n.referenciaId) {
      setAgendaOpenViagemId(n.referenciaId);
      setAgendaOpenPendId(null);
      setView("agenda");
      return;
    }
    setView(n.targetView);
  }

  const visibleNotifs = notifs.notificacoes.filter((n) => !dismissedNotifs.includes(n.id));
  const visibleUrgentes = visibleNotifs.filter((n) => n.severidade === "URGENTE").length;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cm_sidebar_open");
      if (saved === "0") setSidebarOpen(false);
      const savedTheme = localStorage.getItem("cm_theme");
      if (savedTheme === "dark") {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      }
      setFlamengoTheme(getFlamengoThemePreference());
    } catch {
      // ignora
    }
  }, []);

  function toggleDarkMode() {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cm_theme", next ? "dark" : "light");
      } catch {
        // ignora
      }
      if (next) document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      return next;
    });
  }

  function handleForceRefresh() {
    setRefreshing(true);
    clearAllCache();
    loadBaseMetadata();
    loadNotifs();
    setRefreshKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 600);
  }

  function toggleSidebar() {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cm_sidebar_open", next ? "1" : "0");
      } catch {
        // ignora
      }
      return next;
    });
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
      fetch("/api/sistemas", { cache: "no-store" }),
      fetch("/api/tecnicos", { cache: "no-store" }),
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
    if (!user) return;

    let redirecting = false;
    function forceSessionExit() {
      if (redirecting) return;
      redirecting = true;
      try {
        sessionStorage.setItem("cm_session_expired", "1");
      } catch {
        // ignora
      }
      clearAllCache();
      setUser(null);
      window.location.replace("/");
    }

    // Intercepta qualquer resposta 401 das APIs e força saída imediata para o login
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await origFetch(input, init);
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const isPublicAuth =
        urlStr.includes("/api/auth/login") ||
        urlStr.includes("/api/auth/setup") ||
        urlStr.includes("/api/auth/logout");
      if (res.status === 401 && urlStr.includes("/api/") && !isPublicAuth) {
        forceSessionExit();
      }
      return res;
    };

    // Ao voltar para a aba (ex.: no dia seguinte), valida a sessão automaticamente
    async function checkSessionOnReturn() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await origFetch("/api/auth/me");
        if (!res.ok) {
          forceSessionExit();
          return;
        }
        const d = await res.json();
        if (!d.user) forceSessionExit();
      } catch {
        // sem rede momentânea: não desloga
      }
    }
    document.addEventListener("visibilitychange", checkSessionOnReturn);

    return () => {
      window.fetch = origFetch;
      document.removeEventListener("visibilitychange", checkSessionOnReturn);
    };
  }, [user]);

  useEffect(() => {
    if (user) {
      loadBaseMetadata();
      loadNotifs();
      // Pré-carrega em segundo plano as telas mais acessadas para navegação instantânea (0ms)
      prefetchUrls([
        "/api/dashboard",
        "/api/ramais",
        "/api/clientes?sistema=SIS&situacao=ATIVO",
        "/api/pendencias",
        "/api/viagens",
        "/api/conhecimento?sistema=TODOS",
      ]);
      const iv = setInterval(loadNotifs, 60000);
      return () => clearInterval(iv);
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

  function openGlobalNewClient(defaultSigla?: "SIS" | "SIE" | "SAS" | "SBB") {
    if (defaultSigla) {
      setGlobalNewClientSys(defaultSigla);
      return;
    }
    if (view === "SIS" || view === "SIE" || view === "SAS" || view === "SBB") {
      setGlobalNewClientSys(view);
      return;
    }
    setShowSystemPicker(true);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearAllCache();
    setUser(null);
    setView("dashboard");
    window.location.replace("/");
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
    { id: "agenda", label: "Agenda & Calendário", icon: <CalendarDays className="w-4 h-4 text-sky-400" /> },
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

  const globalTargetSys = globalNewClientSys
    ? sistemas.find((s) => s.sigla === globalNewClientSys)
    : null;
  const globalTargetMods = globalTargetSys
    ? modulos.filter((m) => m.sistema_id === globalTargetSys.id && m.ativo === 1)
    : [];

  const isAbner = isAbnerUser(user);
  const flamengoActive = isAbner && flamengoTheme;

  function toggleFlamengoTheme() {
    const next = !flamengoTheme;
    setFlamengoTheme(next);
    setFlamengoThemePreference(next);
  }

  const pageMeta = VIEW_TITLES[view] || VIEW_TITLES.dashboard;
  const initials = user.nome
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-[#F1F5F9]">
      {/* Sidebar Desktop (Recolhível com transição suave — Tema Rubro-Negro exclusivo para abner.fontes) */}
      <aside
        className={`hidden md:flex flex-col text-slate-200 transition-all duration-200 shrink-0 border-r ${
          flamengoActive
            ? "bg-[#111115] border-[#261419]"
            : "bg-[#0F294A] border-slate-800/80"
        } ${sidebarOpen ? "w-64" : "w-[72px]"}`}
      >
        {/* Faixa fina vermelha no topo da sidebar no Tema Flamengo */}
        {flamengoActive && <div className="h-1 w-full bg-[#C8102E] shrink-0" />}

        {/* Logo */}
        <div className="h-12 px-3 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            {flamengoActive ? (
              <div className="w-7 h-7 rounded-lg bg-[#1A1A20] border border-red-500/40 flex items-center justify-center shrink-0 p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/flamengo-escudo.png"
                  alt="CRF"
                  className="w-5 h-5 object-contain"
                />
              </div>
            ) : (
              <div className="w-7 h-7 rounded-lg bg-[#0284C7] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
            )}
            {sidebarOpen && (
              <div className="min-w-0 leading-tight">
                <p
                  className={`text-[9px] font-bold tracking-widest uppercase truncate ${
                    flamengoActive ? "text-red-400" : "text-sky-300"
                  }`}
                >
                  FIORILLI | MARTINEZ
                </p>
                <p className="text-[11px] font-bold text-white truncate">
                  {flamengoActive ? "Central Técnica · CRF" : "Central Técnica"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Botão de Ação Rápida: + Novo Município direto no Navbar */}
        {user.permissoes.cadastrar_clientes && (
          <div className="px-2.5 pt-3 pb-1">
            <button
              onClick={() => openGlobalNewClient()}
              title="Cadastrar Novo Município / Cliente"
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-white text-xs font-bold shadow-sm transition-colors ${
                flamengoActive
                  ? "bg-[#C8102E] hover:bg-[#A60D26]"
                  : "bg-[#0284C7] hover:bg-sky-500"
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span className="truncate">Novo Município</span>}
            </button>
          </div>
        )}

        {/* Navegação */}
        <nav className="flex-1 py-2 px-2.5 space-y-0.5 overflow-y-auto">
          {navItems
            .filter((i) => !i.hidden)
            .map((item) => {
              const active = view === item.id;
              return (
                <React.Fragment key={item.id}>
                  {item.section && sidebarOpen && (
                    <div className="px-2.5 pt-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400/90">
                      {item.section}
                    </div>
                  )}
                  {item.section && !sidebarOpen && (
                    <div className="my-2 border-t border-white/10" />
                  )}
                  <button
                    onClick={() => setView(item.id)}
                    title={item.label}
                    className={`w-full flex items-center ${
                      sidebarOpen ? "gap-2.5 px-3" : "justify-center px-0"
                    } py-2 rounded-xl text-xs font-medium transition-all ${
                      active
                        ? flamengoActive
                          ? "bg-[#C8102E] text-white font-semibold shadow-sm"
                          : "bg-white/15 text-white font-semibold shadow-sm ring-1 ring-white/10"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </button>
                </React.Fragment>
              );
            })}
        </nav>

        {/* Rodapé do Sidebar */}
        <div className="p-2.5 border-t border-white/10 space-y-1">
          <button
            onClick={toggleSidebar}
            title={sidebarOpen ? "Recolher menu lateral" : "Expandir menu lateral"}
            className={`w-full flex items-center ${
              sidebarOpen ? "gap-2.5 px-3" : "justify-center px-0"
            } py-2 rounded-xl text-xs text-slate-300 hover:bg-white/10 hover:text-white transition-colors`}
          >
            {sidebarOpen ? (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span>Recolher menu</span>
              </>
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            )}
          </button>
          <button
            onClick={handleLogout}
            title="Sair"
            className={`w-full flex items-center ${
              sidebarOpen ? "gap-2.5 px-3" : "justify-center px-0"
            } py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-red-500/20 hover:text-red-200 transition-colors`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {sidebarOpen && <span>Sair</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className={`w-64 text-white flex flex-col h-full shadow-2xl ${
              flamengoActive ? "bg-[#111115]" : "bg-[#0F294A]"
            }`}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <span className="text-xs font-bold tracking-wide flex items-center gap-2">
                {flamengoActive && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/images/flamengo-escudo.png"
                    alt="CRF"
                    className="w-5 h-5 object-contain"
                  />
                )}
                FIORILLI | MARTINEZ
              </span>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {user.permissoes.cadastrar_clientes && (
              <div className="p-3 border-b border-white/10">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openGlobalNewClient();
                  }}
                  className={`w-full py-2 px-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 ${
                    flamengoActive ? "bg-[#C8102E]" : "bg-[#0284C7]"
                  }`}
                >
                  <Plus className="w-4 h-4" /> Novo Município
                </button>
              </div>
            )}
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
                      view === item.id
                        ? flamengoActive
                          ? "bg-[#C8102E] text-white font-semibold"
                          : "bg-[#0284C7] text-white font-semibold"
                        : "text-slate-200"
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
        {/* Header Compacto e Moderno */}
        <header
          className={`h-12 bg-white/95 backdrop-blur border-b border-slate-200/90 px-3 sm:px-4 flex items-center justify-between gap-2.5 sticky top-0 z-30 ${
            flamengoActive ? "border-t-2 border-t-[#C8102E]" : ""
          }`}
        >
          {/* Esquerda: Toggle Navbar + Título em 1 linha */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              title="Abrir menu"
              className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              onClick={toggleSidebar}
              title={sidebarOpen ? "Fechar menu lateral" : "Abrir menu lateral"}
              className="hidden md:flex p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm font-bold text-[#0F294A] truncate">
                {pageMeta.title}
              </h1>
              <span className="hidden xl:inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                v{version}
              </span>
            </div>
          </div>

          {/* Centro: Pesquisa Global Compacta */}
          <div className="relative flex-1 max-w-sm hidden sm:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Pesquisar... (Ctrl+K)"
              className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0284C7] transition-all"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 top-11 bg-white border border-slate-200 rounded-xl shadow-2xl p-3 z-50 max-h-80 overflow-y-auto text-xs space-y-3">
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

          {/* Direita: Botão Novo Município + Tema Flamengo (só Abner) + Atualizar + Dark Mode + Sino + Perfil */}
          <div className="flex items-center gap-1.5 shrink-0">
            {user.permissoes.cadastrar_clientes && (
              <button
                onClick={() => openGlobalNewClient()}
                className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white text-[11px] font-semibold transition-colors ${
                  flamengoActive
                    ? "bg-[#C8102E] hover:bg-[#A60D26]"
                    : "bg-[#0284C7] hover:bg-[#0369A1]"
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> Novo Município
              </button>
            )}

            {isAbner && (
              <button
                type="button"
                onClick={toggleFlamengoTheme}
                title={
                  flamengoActive
                    ? "Tema Flamengo ativo — clique para alternar para o tema padrão"
                    : "Ativar Tema Exclusivo do Flamengo"
                }
                className={`p-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                  flamengoActive
                    ? "bg-[#111115] border-[#C8102E] shadow-sm"
                    : "bg-slate-50 border-slate-200 hover:bg-red-50 opacity-75 hover:opacity-100"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/flamengo-escudo.png"
                  alt="Tema Flamengo"
                  className="w-4 h-4 object-contain"
                />
              </button>
            )}

            <button
              onClick={handleForceRefresh}
              title="Atualizar dados do servidor"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-[#0284C7]" : ""}`} />
            </button>

            <button
              onClick={toggleDarkMode}
              title={darkMode ? "Alternar para Modo Claro" : "Alternar para Modo Escuro"}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Sino de Notificações em Tempo Real */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotif((v) => !v);
                  loadNotifs();
                }}
                title="Alertas e Notificações do Suporte"
                className="relative p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {visibleNotifs.length > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${
                      visibleUrgentes > 0 ? "bg-red-600" : "bg-amber-500"
                    }`}
                  >
                    {visibleNotifs.length > 99 ? "99+" : visibleNotifs.length}
                  </span>
                )}
              </button>

              {showNotif && (
                <div className="absolute right-0 top-12 z-50 w-80 sm:w-[410px] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-[#0F294A] text-white flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold">Notificações e Alertas</p>
                      <p className="text-[10px] text-slate-300">
                        Clique para abrir direto ou gerencie cada alerta abaixo
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {dismissedNotifs.length > 0 && (
                        <button
                          onClick={() => {
                            setDismissedNotifs([]);
                            try {
                              localStorage.removeItem("cm_dismissed_notifs");
                            } catch {
                              // ignora
                            }
                          }}
                          className="text-[10px] font-semibold px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-slate-200"
                        >
                          Restaurar
                        </button>
                      )}
                      {(notifs.pessoaisNaoLidas || 0) > 0 && (
                        <button
                          onClick={() => markNotifRead(undefined, true)}
                          className="text-[10px] font-semibold px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-sky-200"
                        >
                          Limpar lidas
                        </button>
                      )}
                      <button onClick={() => setShowNotif(false)}>
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                    {visibleNotifs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Tudo em dia! Nenhum alerta pendente no momento.
                      </div>
                    ) : (
                      visibleNotifs.map((n) => {
                        const isPersonal = n.categoria === "PESSOAL";
                        const isPinned = pinnedNotifs.includes(n.id);
                        return (
                          <div
                            key={n.id}
                            className={`px-3.5 py-3 hover:bg-slate-50/90 transition-colors space-y-2 ${
                              isPinned
                                ? "bg-amber-50/40"
                                : isPersonal
                                  ? "bg-sky-50/40"
                                  : ""
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openNotifTarget(n)}
                              className="w-full text-left flex items-start gap-2.5"
                            >
                              <AlertTriangle
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  n.severidade === "URGENTE"
                                    ? "text-red-600"
                                    : isPersonal
                                      ? "text-[#0284C7]"
                                      : n.severidade === "ALERTA"
                                        ? "text-amber-500"
                                        : "text-sky-500"
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  {isPersonal && (
                                    <span className="px-1.5 py-0.2 rounded bg-[#0284C7] text-white text-[9px] font-bold uppercase shrink-0">
                                      Nova
                                    </span>
                                  )}
                                  {isPinned && (
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500 text-white text-[9px] font-bold uppercase shrink-0">
                                      Notificando
                                    </span>
                                  )}
                                  <p className="text-xs font-bold text-slate-900 leading-snug truncate">
                                    {n.titulo}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                                  {n.detalhe}
                                  {n.dataRef ? ` • ${formatDateBR(n.dataRef)}` : ""}
                                </p>
                              </div>
                            </button>

                            {/* Botões individuais: Visualizar | Manter Notificando | Apagar */}
                            <div className="flex items-center justify-end gap-1.5 pl-6">
                              <button
                                type="button"
                                onClick={() => openNotifTarget(n)}
                                className="px-2 py-1 rounded-md bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Eye className="w-3 h-3" /> Visualizar
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleKeepNotifying(n.id)}
                                title={
                                  isPinned
                                    ? "Parar de fixar notificação"
                                    : "Manter esta notificação ativa no sino mesmo após visualizar"
                                }
                                className={`px-2 py-1 rounded-md text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors ${
                                  isPinned
                                    ? "bg-amber-500 text-white"
                                    : "bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-800"
                                }`}
                              >
                                <BellRing className="w-3 h-3" />
                                {isPinned ? "Notificando" : "Manter"}
                              </button>
                              <button
                                type="button"
                                onClick={() => dismissNotif(n)}
                                title="Apagar esta notificação"
                                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-red-100 text-slate-500 hover:text-red-600 text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" /> Apagar
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
              <div
                className={`w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 ${
                  flamengoActive
                    ? "bg-[#C8102E] ring-2 ring-[#111115]"
                    : "bg-[#0F294A]"
                }`}
              >
                {initials}
              </div>
              <div className="hidden md:block text-left leading-none">
                <p className="text-[11px] font-bold text-slate-800">{user.nome}</p>
                <p
                  className={`text-[9.5px] font-semibold mt-0.5 ${
                    flamengoActive ? "text-[#C8102E]" : "text-[#0284C7]"
                  }`}
                >
                  {ROLE_LABELS[user.perfil] || user.perfil}
                </p>
              </div>
              <button
                onClick={() => setShowPwdModal(true)}
                title="Alterar minha senha"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <Lock className="w-4 h-4" />
              </button>
              <button
                onClick={handleLogout}
                title="Sair da Central"
                className="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-600"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Conteúdo Principal */}
        <main className="flex-1 p-3 sm:p-4 max-w-[1600px] w-full mx-auto">
          {view === "dashboard" && (
            <DashboardView
              user={user}
              refreshKey={refreshKey}
              flamengoTheme={flamengoActive}
              onToggleFlamengoTheme={isAbner ? toggleFlamengoTheme : undefined}
              onNavigate={(v) => setView(v)}
              onSelectTecnico={(tecId) => {
                setInitialTecFilter(tecId);
                setView("SIS");
              }}
              onOpenNewClient={(sigla) => openGlobalNewClient(sigla)}
              onOpenOrientacao={(target) => {
                if (target === "NEW") {
                  setKbInitialOpenNew(true);
                  setKbInitialOrientacaoId(null);
                } else {
                  setKbInitialOrientacaoId(target);
                  setKbInitialOpenNew(false);
                }
                setView("conhecimento");
              }}
            />
          )}

          {activeSistema && (
            <SistemaTableView
              key={`${activeSistema.sigla}-${refreshKey}`}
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
          {view === "agenda" && (
            <AgendaCalendarView
              user={user}
              tecnicos={tecnicos}
              sistemas={sistemas}
              initialOpenPendenciaId={agendaOpenPendId}
              initialOpenViagemId={agendaOpenViagemId}
              onConsumedInitial={() => {
                setAgendaOpenPendId(null);
                setAgendaOpenViagemId(null);
              }}
            />
          )}
          {view === "pendencias" && (
            <PendenciasView user={user} tecnicos={tecnicos} sistemas={sistemas} />
          )}
          {view === "visitas" && (
            <VisitasView
              user={user}
              tecnicos={tecnicos}
              onOpenAgenda={() => setView("agenda")}
            />
          )}
          {view === "conhecimento" && (
            <ConhecimentoView
              sistemas={sistemas}
              initialOrientacaoId={kbInitialOrientacaoId}
              initialOpenNewOrientacao={kbInitialOpenNew}
              onConsumedInitial={() => {
                setKbInitialOrientacaoId(null);
                setKbInitialOpenNew(false);
              }}
            />
          )}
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

      {/* Modal: Escolher Sistema antes de abrir Novo Município global */}
      {showSystemPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F294A]">
                Em qual sistema deseja cadastrar o Município?
              </h3>
              <button
                onClick={() => setShowSystemPicker(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {sistemas.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setShowSystemPicker(false);
                    setGlobalNewClientSys(s.sigla);
                  }}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-[#0284C7] hover:bg-sky-50/40 text-left transition-all"
                >
                  <span
                    className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full text-white mb-1.5"
                    style={{ backgroundColor: s.cor }}
                  >
                    {s.sigla}
                  </span>
                  <p className="text-sm font-bold text-slate-900">{s.nome}</p>
                  <p className="text-[11px] text-slate-500">{s.descricao}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Global de Novo Município */}
      {globalTargetSys && (
        <ClienteFormModal
          sistemaSigla={globalTargetSys.sigla}
          sistemaNome={globalTargetSys.nome}
          modulos={globalTargetMods}
          tecnicos={tecnicos}
          onClose={() => setGlobalNewClientSys(null)}
          onSaved={() => {
            const targetSigla = globalTargetSys.sigla;
            setGlobalNewClientSys(null);
            setRefreshKey((k) => k + 1);
            setView(targetSigla);
          }}
        />
      )}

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
      {/* Dock Flutuante Moderno: Pendências + Atalhos + Ramais (em todas as telas) */}
      <RamaisFloatingWidget
        user={user}
        onOpenPendencia={(pendId) => {
          setAgendaOpenPendId(pendId);
          setAgendaOpenViagemId(null);
          setView("agenda");
        }}
      />
    </div>
  );
}
