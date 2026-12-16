"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  FileDown,
  KeyRound,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  MinusCircle,
  MessageCircle,
  ListChecks,
  GitBranch,
  ArrowRight,
} from "lucide-react";
import type { UserSession } from "@/types";
import {
  TIPO_APLICACAO_LABELS,
  HOSPEDAGEM_LABELS,
  FIREBIRD_LABELS,
  STATUS_MODULO_LABELS,
  formatDateBR,
  formatDateTimeBR,
} from "@/lib/utils";
import { exportFichaClientePDF } from "@/lib/exports";
import { AcessosModal } from "./AcessosModal";
import { MapsPreview } from "./MapsPreview";

interface Props {
  clienteId: number;
  user: UserSession;
  onClose: () => void;
  onSelectOtherCliente: (id: number) => void;
}

interface FichaData {
  cliente: {
    id: number;
    entidade_nome: string;
    uf: string;
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string | null;
    maps_url: string | null;
    tipo_entidade: string;
    sistema_sigla: string;
    sistema_nome: string;
    tipo_aplicacao: string;
    hospedagem: string;
    versao_firebird: string;
    versao_sistema: string | null;
    tecnico_nome: string | null;
    situacao: string;
    observacoes: string | null;
    atualizado_em: string;
  };
  modulos: { id: number; nome: string; status: string; observacao: string | null }[];
  acessos: { id: number; descricao: string; tipo: string; status_validacao: string; url: string | null }[];
  contatos: {
    id: number;
    nome: string;
    cargo: string | null;
    setor: string | null;
    telefone: string | null;
    whatsapp: string | null;
    email: string | null;
  }[];
  pendencias: {
    id: number;
    titulo: string;
    prioridade: string;
    status: string;
    prazo: string | null;
    responsavel_nome: string | null;
  }[];
  visitas: {
    id: number;
    tipo_atividade: string;
    modalidade: string;
    data_atividade: string;
    descricao: string;
    tecnico_nome: string | null;
  }[];
  historico: {
    id: number;
    usuario_nome: string;
    operacao: string;
    campo: string | null;
    valor_anterior: string | null;
    valor_novo: string | null;
    criado_em: string;
  }[];
  outrosSistemas: { id: number; sigla: string; nome: string; situacao: string }[];
}

export function ClienteFichaDrawer({
  clienteId,
  user,
  onClose,
  onSelectOtherCliente,
}: Props) {
  const [data, setData] = useState<FichaData | null>(null);
  const [tab, setTab] = useState<
    "geral" | "modulos" | "versoes" | "checklist" | "acessos" | "contatos" | "pendencias" | "visitas" | "historico"
  >("geral");
  const [showAcessosModal, setShowAcessosModal] = useState(false);

  // Histórico de Versões por Município
  const [versoes, setVersoes] = useState<
    {
      id: number;
      versao_anterior: string | null;
      versao_nova: string;
      versao_firebird: string | null;
      tecnico_nome: string;
      observacoes: string | null;
      data_atualizacao: string;
    }[]
  >([]);
  const [vNova, setVNova] = useState("");
  const [vFb, setVFb] = useState("");
  const [vData, setVData] = useState(new Date().toISOString().slice(0, 10));
  const [vObs, setVObs] = useState("");

  // Checklist de implantação / atualização
  const [checklists, setChecklists] = useState<
    {
      id: number;
      categoria: string;
      etapa: string;
      concluido: number;
      concluido_por: string | null;
      concluido_em: string | null;
    }[]
  >([]);
  const [chkCat, setChkCat] = useState<"ATUALIZACAO" | "IMPLANTACAO" | "ROTINA">("ATUALIZACAO");
  const [chkEtapa, setChkEtapa] = useState("");

  // Novo contato
  const [cNome, setCNome] = useState("");
  const [cCargo, setCCargo] = useState("");
  const [cTel, setCTel] = useState("");
  const [cEmail, setCEmail] = useState("");

  async function loadFicha() {
    const [res, chkRes, verRes] = await Promise.all([
      fetch(`/api/clientes/${clienteId}`),
      fetch(`/api/clientes/${clienteId}/checklists`),
      fetch(`/api/clientes/${clienteId}/versoes`),
    ]);
    if (res.ok) {
      setData(await res.json());
    }
    if (chkRes.ok) {
      setChecklists((await chkRes.json()).itens || []);
    }
    if (verRes.ok) {
      setVersoes((await verRes.json()).versoes || []);
    }
  }

  async function addVersao(e: React.FormEvent) {
    e.preventDefault();
    if (!vNova.trim()) return;
    const res = await fetch(`/api/clientes/${clienteId}/versoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        versao_anterior: data?.cliente.versao_sistema || null,
        versao_nova: vNova.trim(),
        versao_firebird: vFb || undefined,
        data_atualizacao: vData,
        observacoes: vObs || null,
      }),
    });
    if (res.ok) {
      setVNova("");
      setVFb("");
      setVObs("");
      loadFicha();
    }
  }

  async function applyChecklistTemplate(template: "ATUALIZACAO" | "IMPLANTACAO") {
    await fetch(`/api/clientes/${clienteId}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template }),
    });
    loadFicha();
  }

  async function addChecklistItem(e: React.FormEvent) {
    e.preventDefault();
    if (!chkEtapa.trim()) return;
    await fetch(`/api/clientes/${clienteId}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoria: chkCat, etapa: chkEtapa.trim() }),
    });
    setChkEtapa("");
    loadFicha();
  }

  async function toggleChecklist(itemId: number, concluido: boolean) {
    await fetch(`/api/clientes/${clienteId}/checklists`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, concluido }),
    });
    loadFicha();
  }

  async function deleteChecklist(itemId: number) {
    await fetch(`/api/clientes/${clienteId}/checklists?itemId=${itemId}`, {
      method: "DELETE",
    });
    loadFicha();
  }

  function buildWhatsAppUrl(rawPhone: string, contactName: string, clienteNome: string): string {
    const digits = rawPhone.replace(/\D/g, "");
    const phone = digits.length <= 11 && !digits.startsWith("55") ? `55${digits}` : digits;
    const msg = `Olá ${contactName}, aqui é ${user.nome} do suporte técnico Martinez & Carvalho (Fiorilli) referente a ${clienteNome}.`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  useEffect(() => {
    loadFicha();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  async function addContato(e: React.FormEvent) {
    e.preventDefault();
    if (!cNome.trim()) return;
    await fetch(`/api/clientes/${clienteId}/contatos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: cNome, cargo: cCargo, telefone: cTel, email: cEmail }),
    });
    setCNome("");
    setCCargo("");
    setCTel("");
    setCEmail("");
    loadFicha();
  }

  async function removeContato(contatoId: number) {
    await fetch(`/api/clientes/${clienteId}/contatos?contatoId=${contatoId}`, {
      method: "DELETE",
    });
    loadFicha();
  }

  if (!data) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
        <div className="w-full max-w-4xl bg-white h-full p-8 text-sm text-slate-500">
          Carregando ficha do cliente...
        </div>
      </div>
    );
  }

  const c = data.cliente;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
      <div className="w-full max-w-4xl bg-white h-full flex flex-col shadow-2xl">
        {/* Header da Ficha */}
        <div className="bg-[#0F294A] text-white px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#0284C7]">
                {c.sistema_sigla}
              </span>
              <h2 className="text-lg font-bold">
                {c.entidade_nome} ({c.uf})
              </h2>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  c.situacao === "ATIVO"
                    ? "bg-emerald-500/20 text-emerald-200"
                    : "bg-red-500/20 text-red-200"
                }`}
              >
                {c.situacao}
              </span>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-slate-300 mt-1.5">
              <span>{TIPO_APLICACAO_LABELS[c.tipo_aplicacao]}</span>
              <span>•</span>
              <span>{HOSPEDAGEM_LABELS[c.hospedagem]}</span>
              <span>•</span>
              <span>{FIREBIRD_LABELS[c.versao_firebird]}</span>
              <span>•</span>
              <span>Resp.: {c.tecnico_nome || "Não atribuído"}</span>
            </div>
            {data.outrosSistemas.length > 0 && (
              <div className="flex items-center gap-1.5 mt-2 text-[11px]">
                <span className="text-slate-400">Outros sistemas deste município:</span>
                {data.outrosSistemas.map((os) => (
                  <button
                    key={os.id}
                    onClick={() => onSelectOtherCliente(os.id)}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-semibold"
                  >
                    {os.sigla}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {user.permissoes.exportar_relatorios && (
              <button
                onClick={() =>
                  exportFichaClientePDF({
                    cliente: c,
                    modulos: data.modulos,
                    usuarioNome: user.nome,
                  })
                }
                className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 rounded-lg flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" /> Resumo PDF
              </button>
            )}
            <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex overflow-x-auto border-b border-slate-200 px-4 bg-slate-50">
          {(
            [
              ["geral", "Geral"],
              ["modulos", `Módulos (${data.modulos.length})`],
              ["versoes", `Versões (${versoes.length})`],
              ["checklist", `Checklist (${checklists.filter((i) => i.concluido).length}/${checklists.length})`],
              ["acessos", `Acessos (${data.acessos.length})`],
              ["contatos", `Contatos (${data.contatos.length})`],
              ["pendencias", `Pendências (${data.pendencias.length})`],
              ["visitas", `Visitas (${data.visitas.length})`],
              ["historico", `Histórico (${data.historico.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === key
                  ? "border-[#0284C7] text-[#0284C7]"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Conteúdo da Aba */}
        <div className="p-6 overflow-y-auto flex-1">
          {tab === "geral" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <InfoBox label="Município / Entidade" value={`${c.entidade_nome} (${c.uf})`} />
                <InfoBox label="Sistema" value={`${c.sistema_nome} (${c.sistema_sigla})`} />
                <InfoBox label="Tipo de Aplicação" value={TIPO_APLICACAO_LABELS[c.tipo_aplicacao]} />
                <InfoBox label="Hospedagem" value={HOSPEDAGEM_LABELS[c.hospedagem]} />
                <InfoBox label="Versão do Firebird" value={FIREBIRD_LABELS[c.versao_firebird]} />
                <InfoBox label="Versão do Sistema" value={c.versao_sistema || "Não informada"} />
                <InfoBox label="Técnico Responsável" value={c.tecnico_nome || "Não atribuído"} />
                <InfoBox label="Última Atualização" value={formatDateTimeBR(c.atualizado_em)} />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <span className="text-[11px] font-bold text-slate-500 uppercase block">
                  Endereço e Localização em Tempo Real (Google Maps)
                </span>
                <p className="text-xs text-slate-800">
                  {[
                    [c.logradouro, c.numero].filter(Boolean).join(", "),
                    c.complemento,
                    c.bairro,
                    [c.cidade || c.entidade_nome, c.uf].filter(Boolean).join(" / "),
                    c.cep ? `CEP: ${c.cep}` : null,
                  ]
                    .filter(Boolean)
                    .join(" • ") || "Endereço ainda não detalhado."}
                </p>
                <MapsPreview
                  nome={c.entidade_nome}
                  logradouro={c.logradouro}
                  numero={c.numero}
                  bairro={c.bairro}
                  cidade={c.cidade}
                  uf={c.uf}
                  cep={c.cep}
                  mapsUrl={c.maps_url}
                  height="h-56"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <span className="text-[11px] font-bold text-slate-500 uppercase">
                  Observações e Particularidades
                </span>
                <p className="text-sm text-slate-800 mt-1 whitespace-pre-wrap">
                  {c.observacoes || "Nenhuma observação cadastrada."}
                </p>
              </div>
            </div>
          )}

          {tab === "modulos" && (
            <div className="space-y-2">
              {data.modulos.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  <span className="font-semibold text-slate-800">{m.nome}</span>
                  <span className="flex items-center gap-1.5 font-semibold">
                    {m.status === "UTILIZA" && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    {m.status === "NAO_UTILIZA" && (
                      <XCircle className="w-4 h-4 text-red-500" />
                    )}
                    {m.status === "A_VERIFICAR" && (
                      <HelpCircle className="w-4 h-4 text-amber-500" />
                    )}
                    {m.status === "NAO_SE_APLICA" && (
                      <MinusCircle className="w-4 h-4 text-slate-400" />
                    )}
                    {STATUS_MODULO_LABELS[m.status] || m.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === "versoes" && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                      <GitBranch className="w-4 h-4 text-[#0284C7]" />
                      Histórico de Versões — {c.entidade_nome}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Versão atual registrada: <strong className="text-slate-800">{c.versao_sistema || "Não informada"}</strong> ({FIREBIRD_LABELS[c.versao_firebird]})
                    </p>
                  </div>
                </div>

                {user.permissoes.editar_clientes && (
                  <form onSubmit={addVersao} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                    <input
                      required
                      value={vNova}
                      onChange={(e) => setVNova(e.target.value)}
                      placeholder="Nova versão (ex.: 7.5.2026.12) *"
                      className="sm:col-span-4 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <select
                      value={vFb}
                      onChange={(e) => setVFb(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Manter Firebird ({c.versao_firebird})</option>
                      <option value="5.0">Firebird 5.0</option>
                      <option value="3.0">Firebird 3.0</option>
                      <option value="2.5">Firebird 2.5</option>
                    </select>
                    <input
                      type="date"
                      required
                      value={vData}
                      onChange={(e) => setVData(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 px-3 py-1.5 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Registrar
                    </button>
                    <input
                      value={vObs}
                      onChange={(e) => setVObs(e.target.value)}
                      placeholder="Observações da atualização (scripts rodados, validações, etc.)"
                      className="sm:col-span-12 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </form>
                )}
              </div>

              {versoes.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Nenhuma atualização de versão registrada ainda para este município.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {versoes.map((v) => (
                    <div
                      key={v.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-slate-900">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                            {v.versao_anterior || "—"}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono">
                            {v.versao_nova}
                          </span>
                          {v.versao_firebird && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 text-teal-800">
                              FB {v.versao_firebird}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {formatDateBR(v.data_atualizacao)}
                        </span>
                      </div>
                      {v.observacoes && (
                        <p className="text-slate-700 pt-0.5">{v.observacoes}</p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        Atualizado por <strong className="text-slate-600">{v.tecnico_nome}</strong>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "checklist" && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#0F294A] uppercase flex items-center gap-1.5">
                      <ListChecks className="w-4 h-4 text-[#0284C7]" />
                      Checklist de Implantação e Atualização
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Roteiro padronizado salvo no banco para evitar etapas esquecidas.
                    </p>
                  </div>
                  {user.permissoes.editar_clientes && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => applyChecklistTemplate("ATUALIZACAO")}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg"
                      >
                        + Roteiro Atualização
                      </button>
                      <button
                        onClick={() => applyChecklistTemplate("IMPLANTACAO")}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0F294A] hover:bg-[#163A66] text-white rounded-lg"
                      >
                        + Roteiro Implantação
                      </button>
                    </div>
                  )}
                </div>

                {checklists.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>
                        Progresso: {checklists.filter((i) => i.concluido).length} de {checklists.length} etapas concluídas
                      </span>
                      <span>
                        {Math.round(
                          (checklists.filter((i) => i.concluido).length / checklists.length) * 100
                        )}
                        %
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{
                          width: `${Math.round(
                            (checklists.filter((i) => i.concluido).length / checklists.length) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {user.permissoes.editar_clientes && (
                  <form onSubmit={addChecklistItem} className="flex flex-wrap gap-2 pt-1">
                    <select
                      value={chkCat}
                      onChange={(e) =>
                        setChkCat(e.target.value as "ATUALIZACAO" | "IMPLANTACAO" | "ROTINA")
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ATUALIZACAO">Atualização</option>
                      <option value="IMPLANTACAO">Implantação</option>
                      <option value="ROTINA">Rotina</option>
                    </select>
                    <input
                      value={chkEtapa}
                      onChange={(e) => setChkEtapa(e.target.value)}
                      placeholder="Adicionar etapa personalizada..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Adicionar
                    </button>
                  </form>
                )}
              </div>

              {checklists.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Nenhuma etapa cadastrada. Use os botões acima para carregar o roteiro padrão de Atualização ou Implantação.
                </p>
              ) : (
                <div className="space-y-2">
                  {checklists.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 text-xs transition-colors ${
                        item.concluido
                          ? "bg-emerald-50/50 border-emerald-200"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          disabled={!user.permissoes.editar_clientes}
                          checked={Boolean(item.concluido)}
                          onChange={(e) => toggleChecklist(item.id, e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-emerald-600"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {item.categoria}
                            </span>
                            <span
                              className={`font-semibold ${
                                item.concluido ? "line-through text-slate-500" : "text-slate-900"
                              }`}
                            >
                              {item.etapa}
                            </span>
                          </div>
                          {Boolean(item.concluido) && item.concluido_por && (
                            <p className="text-[10px] text-emerald-700 mt-0.5">
                              Concluído por {item.concluido_por} em {formatDateTimeBR(item.concluido_em)}
                            </p>
                          )}
                        </div>
                      </label>
                      {user.permissoes.editar_clientes && (
                        <button
                          onClick={() => deleteChecklist(item.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "acessos" && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <p className="text-xs text-slate-600">
                  Para visualizar detalhes completos, revelar credenciais ou adicionar novos acessos, abra o painel dedicado.
                </p>
                {user.permissoes.consultar_credenciais && (
                  <button
                    onClick={() => setShowAcessosModal(true)}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Gerenciar Acessos
                  </button>
                )}
              </div>
              {data.acessos.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-800">{a.descricao}</p>
                    <p className="text-slate-500">{a.tipo} {a.url ? `• ${a.url}` : ""}</p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {a.status_validacao}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === "contatos" && (
            <div className="space-y-4">
              {user.permissoes.editar_clientes && (
                <form
                  onSubmit={addContato}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200"
                >
                  <input
                    required
                    value={cNome}
                    onChange={(e) => setCNome(e.target.value)}
                    placeholder="Nome *"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    value={cCargo}
                    onChange={(e) => setCCargo(e.target.value)}
                    placeholder="Cargo / Setor"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    value={cTel}
                    onChange={(e) => setCTel(e.target.value)}
                    placeholder="Telefone / WhatsApp"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="E-mail"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar
                  </button>
                </form>
              )}
              {data.contatos.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum contato cadastrado.</p>
              ) : (
                <div className="space-y-2">
                  {data.contatos.map((ct) => {
                    const phone = ct.whatsapp || ct.telefone;
                    return (
                      <div
                        key={ct.id}
                        className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">{ct.nome}</p>
                          <p className="text-slate-500">
                            {[ct.cargo, ct.setor, ct.telefone, ct.whatsapp, ct.email]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {phone && (
                            <a
                              href={buildWhatsAppUrl(phone, ct.nome, c.entidade_nome)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Abrir conversa no WhatsApp com mensagem pronta"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 text-[11px]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                            </a>
                          )}
                          {user.permissoes.editar_clientes && (
                            <button
                              onClick={() => removeContato(ct.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "pendencias" && (
            <div className="space-y-2">
              {data.pendencias.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma pendência vinculada a este cliente.</p>
              ) : (
                data.pendencias.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{p.titulo}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">
                        {p.status}
                      </span>
                    </div>
                    <p className="text-slate-500 mt-1">
                      Prioridade: {p.prioridade} • Responsável: {p.responsavel_nome || "—"} • Prazo:{" "}
                      {formatDateBR(p.prazo)}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "visitas" && (
            <div className="space-y-2">
              {data.visitas.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma visita ou treinamento registrado.</p>
              ) : (
                data.visitas.map((v) => (
                  <div key={v.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {v.tipo_atividade.replace(/_/g, " ")} ({v.modalidade})
                      </span>
                      <span className="text-slate-500">{formatDateBR(v.data_atividade)}</span>
                    </div>
                    <p className="text-slate-700 mt-1">{v.descricao}</p>
                    <p className="text-slate-400 mt-1">Técnico: {v.tecnico_nome || "—"}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "historico" && (
            <div className="space-y-2">
              {data.historico.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum evento registrado ainda.</p>
              ) : (
                data.historico.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-lg border border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        {h.usuario_nome} — {h.operacao}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeBR(h.criado_em)}
                      </span>
                    </div>
                    {h.campo && (
                      <p className="text-slate-600 mt-0.5">
                        Campo <strong>{h.campo}</strong>:{" "}
                        {h.valor_anterior ? `${h.valor_anterior} → ` : ""}
                        {h.valor_novo}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {showAcessosModal && (
        <AcessosModal
          clienteId={c.id}
          clienteNome={c.entidade_nome}
          sistemaSigla={c.sistema_sigla}
          user={user}
          onClose={() => setShowAcessosModal(false)}
          onChanged={loadFicha}
        />
      )}
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
      <span className="text-[10px] font-bold text-slate-500 uppercase block">{label}</span>
      <span className="text-sm font-semibold text-slate-900 mt-0.5 block">{value}</span>
    </div>
  );
}

