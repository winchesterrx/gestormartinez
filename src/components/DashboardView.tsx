"use client";

import React, { useEffect, useState } from "react";
import {
  HeartPulse,
  GraduationCap,
  Users,
  BookOpen,
  ExternalLink,
  Bell,
  Server,
  Cloud,
  Database,
  AlertTriangle,
  ClipboardList,
  HardDrive,
  KeyRound,
  Building2,
  ArrowRight,
} from "lucide-react";
import type { ActiveView, AtalhoItem, SistemaItem, TecnicoItem } from "@/types";

interface DashboardProps {
  onNavigate: (view: ActiveView) => void;
  onSelectTecnico: (tecId: number) => void;
}

interface DashboardData {
  kpi: Record<string, number>;
  sistemas: SistemaItem[];
  tecnicos: TecnicoItem[];
  atalhos: AtalhoItem[];
  mensagemRotina: string;
}

const SYS_ICON: Record<string, React.ReactNode> = {
  SIS: <HeartPulse className="w-6 h-6" />,
  SIE: <GraduationCap className="w-6 h-6" />,
  SAS: <Users className="w-6 h-6" />,
  SBB: <BookOpen className="w-6 h-6" />,
};

export function DashboardView({ onNavigate, onSelectTecnico }: DashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="p-6 text-sm text-slate-500">
        Carregando indicadores gerenciais...
      </div>
    );
  }

  const k = data.kpi;

  return (
    <div className="space-y-5">
      {/* Mensagem de rotina diária — visível, discreta e objetiva */}
      <div className="bg-amber-50 border border-amber-200/80 rounded-lg px-4 py-2.5 flex items-center gap-3 text-amber-950">
        <Bell className="w-4 h-4 text-amber-600 shrink-0" />
        <p className="text-xs sm:text-sm font-medium">{data.mensagemRotina}</p>
      </div>

      {/* 4 Cartões Principais dos Sistemas */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#0F294A] uppercase tracking-wide">
            Sistemas Atendidos
          </h2>
          <span className="text-xs text-slate-500">
            Clique em um sistema para abrir a matriz de clientes e módulos
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.sistemas.map((sys) => (
            <button
              key={sys.id}
              onClick={() => onNavigate(sys.sigla)}
              className="group text-left bg-white rounded-xl border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow transition-all p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div
                    className="w-11 h-11 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: sys.cor }}
                  >
                    {SYS_ICON[sys.sigla] || <Building2 className="w-5 h-5" />}
                  </div>
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full text-white"
                    style={{ backgroundColor: sys.cor }}
                  >
                    {sys.sigla}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors">
                  {sys.nome.toUpperCase()} — {sys.sigla}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{sys.descricao}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-2xl font-bold text-slate-900">
                      {sys.total_ativos ?? 0}
                    </span>
                    <span className="text-xs text-slate-500 ml-1.5">
                      ativos
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#0284C7] flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Abrir tabela <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-500">
                  <span>Web: {sys.total_web ?? 0}</span>
                  <span>Desktop: {sys.total_desktop ?? 0}</span>
                  <span>DC Fiorilli: {sys.total_datacenter ?? 0}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Equipe Técnica — SEMPRE abaixo dos cartões dos sistemas */}
      <section className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-[#0F294A] uppercase tracking-wide">
            Equipe Técnica
          </h2>
          <button
            onClick={() => onNavigate("equipe")}
            className="text-xs font-medium text-[#0284C7] hover:underline"
          >
            Ver detalhes da equipe
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.tecnicos.map((tec) => (
            <button
              key={tec.id}
              onClick={() => onSelectTecnico(tec.id)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 transition-colors text-left"
            >
              <span className="w-6 h-6 rounded-full bg-[#0F294A] text-white text-[11px] font-bold flex items-center justify-center">
                {tec.nome
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-800 leading-tight">
                  {tec.nome}
                </p>
                <p className="text-[10px] text-slate-500">
                  {tec.total_clientes ?? 0} clientes • {tec.pendencias_abertas ?? 0} pend.
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Indicadores Operacionais Dinâmicos */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          icon={<Building2 className="w-4 h-4 text-[#0F294A]" />}
          label="Municípios Únicos"
          value={k.municipios_unicos ?? 0}
          sub={`${k.clientes_ativos ?? 0} vínculos ativos`}
        />
        <KpiCard
          icon={<Cloud className="w-4 h-4 text-sky-600" />}
          label="Web / Desktop"
          value={`${k.sistemas_web ?? 0} / ${k.sistemas_desktop ?? 0}`}
          sub={`${k.clientes_inativos ?? 0} inativos`}
        />
        <KpiCard
          icon={<Server className="w-4 h-4 text-indigo-600" />}
          label="DC Fiorilli / Próprio"
          value={`${k.data_center ?? 0} / ${k.servidor_proprio ?? 0}`}
          sub="Hospedagem ativa"
        />
        <KpiCard
          icon={<Database className="w-4 h-4 text-teal-600" />}
          label="Firebird 5 / 3 / 2.5"
          value={`${k.fb_50 ?? 0} / ${k.fb_30 ?? 0} / ${k.fb_25 ?? 0}`}
          sub={`${k.fb_nao_informado ?? 0} a verificar`}
        />
        <KpiCard
          icon={<KeyRound className="w-4 h-4 text-amber-600" />}
          label="Acessos Pendentes"
          value={k.acessos_pendentes ?? 0}
          sub="Aguardando validação"
          onClick={() => onNavigate("acessos")}
        />
        <KpiCard
          icon={
            (k.pendencias_vencidas ?? 0) > 0 ? (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            ) : (
              <ClipboardList className="w-4 h-4 text-emerald-600" />
            )
          }
          label="Pendências Abertas"
          value={k.pendencias_abertas ?? 0}
          sub={
            (k.pendencias_vencidas ?? 0) > 0
              ? `${k.pendencias_vencidas} vencida(s)`
              : `${k.bases_teste_atencao ?? 0} base(s) teste p/ rev.`
          }
          highlight={(k.pendencias_vencidas ?? 0) > 0}
          onClick={() => onNavigate("pendencias")}
        />
      </section>

      {/* Atalhos Rápidos — Na página inicial */}
      <section className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-[#0F294A] uppercase tracking-wide">
            Atalhos Rápidos
          </h2>
          <button
            onClick={() => onNavigate("bases-teste")}
            className="text-xs text-slate-500 hover:text-[#0284C7] flex items-center gap-1"
          >
            <HardDrive className="w-3.5 h-3.5" /> Controle de Bases de Teste
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.atalhos.map((a) => (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-200 hover:border-[#0284C7] hover:bg-sky-50/40 transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{a.titulo}</p>
                {a.descricao && (
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                    {a.descricao}
                  </p>
                )}
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub: string;
  highlight?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`text-left bg-white rounded-xl border p-3.5 transition-colors ${
        highlight ? "border-red-300 bg-red-50/40" : "border-slate-200"
      } ${onClick ? "hover:border-[#0284C7] cursor-pointer" : ""}`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-tight">
          {label}
        </span>
        {icon}
      </div>
      <div className="text-lg font-bold text-slate-900">{value}</div>
      <div className={`text-[11px] mt-0.5 ${highlight ? "text-red-600 font-medium" : "text-slate-500"}`}>
        {sub}
      </div>
    </Tag>
  );
}

