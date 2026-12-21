"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Phone,
  X,
  Search,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Edit3,
  Copy,
  Check,
  Settings2,
  Pin,
  Building2,
} from "lucide-react";
import type { UserSession } from "@/types";
import { normalizeText } from "@/lib/utils";

interface RamalItem {
  id: number;
  nome: string;
  setor: string;
  ramal: string;
  grupo_posicao: "TOPO" | "SETOR" | "RODAPE";
  ordem: number;
  observacao: string | null;
}

const SETOR_SUGESTOES = [
  "Recepção",
  "Saúde (SIS)",
  "Ensino (SIE)",
  "Social (SAS)",
  "Biblioteca (SBB)",
  "Suporte Técnico",
  "Infraestrutura / TI",
  "Comercial",
  "Administração",
  "Financeiro",
  "Diretoria",
];

function inferGroupPosition(setor: string): "TOPO" | "SETOR" | "RODAPE" {
  const n = normalizeText(setor);
  if (n.includes("recep")) return "TOPO";
  if (n.includes("admin") || n.includes("diret") || n.includes("financ") || n.includes("rh")) {
    return "RODAPE";
  }
  return "SETOR";
}

export function RamaisFloatingWidget({ user }: { user: UserSession }) {
  const isAdmin = user.perfil === "ADMIN" || Boolean(user.permissoes.gerenciar_usuarios);

  const [open, setOpen] = useState(false);
  const [ramais, setRamais] = useState<RamalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Modo gerenciamento (Admin)
  const [manageMode, setManageMode] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [setor, setSetor] = useState("");
  const [ramal, setRamal] = useState("");
  const [grupoPosicao, setGrupoPosicao] = useState<"TOPO" | "SETOR" | "RODAPE">("SETOR");
  const [posTouched, setPosTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRamais() {
    setLoading(true);
    try {
      const res = await fetch("/api/ramais");
      if (res.ok) setRamais((await res.json()).ramais || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) loadRamais();
  }, [open]);

  function resetForm() {
    setEditingId(null);
    setNome("");
    setSetor("");
    setRamal("");
    setGrupoPosicao("SETOR");
    setPosTouched(false);
    setError(null);
  }

  function startEdit(r: RamalItem) {
    setManageMode(true);
    setEditingId(r.id);
    setNome(r.nome);
    setSetor(r.setor);
    setRamal(r.ramal);
    setGrupoPosicao(r.grupo_posicao);
    setPosTouched(true);
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/ramais", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId || undefined,
          nome: nome.trim(),
          setor: setor.trim(),
          ramal: ramal.trim(),
          grupo_posicao: grupoPosicao,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Erro ao salvar ramal.");
        return;
      }
      resetForm();
      loadRamais();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Remover este ramal da lista?")) return;
    await fetch(`/api/ramais?id=${id}`, { method: "DELETE" });
    loadRamais();
  }

  function copyRamal(r: RamalItem) {
    navigator.clipboard?.writeText(r.ramal);
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  // Agrupamento ordenado: TOPO (Recepção) -> SETOR (Setores no meio) -> RODAPE (Administração no final)
  const grouped = useMemo(() => {
    const q = normalizeText(busca);
    const filtered = ramais.filter((r) => {
      if (!q) return true;
      return normalizeText(`${r.nome} ${r.setor} ${r.ramal}`).includes(q);
    });

    const posOrder: Record<string, number> = { TOPO: 0, SETOR: 1, RODAPE: 2 };
    const map = new Map<
      string,
      { key: string; setor: string; posicao: "TOPO" | "SETOR" | "RODAPE"; items: RamalItem[] }
    >();

    for (const r of filtered) {
      const key = `${r.grupo_posicao}::${r.setor}`;
      if (!map.has(key)) {
        map.set(key, { key, setor: r.setor, posicao: r.grupo_posicao, items: [] });
      }
      map.get(key)!.items.push(r);
    }

    return Array.from(map.values()).sort((a, b) => {
      const pDiff = posOrder[a.posicao] - posOrder[b.posicao];
      if (pDiff !== 0) return pDiff;
      return a.setor.localeCompare(b.setor, "pt-BR");
    });
  }, [ramais, busca]);

  function toggleGroup(key: string) {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <>
      {/* Botão Flutuante Moderno (presente em todas as telas) */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Lista de Ramais Internos"
        className={`fixed bottom-5 right-5 z-40 w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all duration-200 border ${
          open
            ? "bg-[#0F294A] text-white border-slate-700 scale-95"
            : "bg-gradient-to-br from-[#0284C7] to-[#0F294A] hover:scale-105 text-white border-sky-400/30 shadow-sky-900/25"
        }`}
      >
        {open ? <X className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
      </button>

      {/* Pequeno Modal Flutuante de Ramais */}
      {open && (
        <div className="fixed bottom-20 right-5 z-50 w-[340px] sm:w-[380px] max-h-[76vh] bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden">
          {/* Cabeçalho */}
          <div className="bg-gradient-to-r from-[#0F294A] to-[#163A66] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center">
                <Phone className="w-4 h-4 text-sky-300" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold tracking-wide">Ramais Internos</h3>
                <p className="text-[10px] text-slate-300">
                  {ramais.length} ramal{ramais.length === 1 ? "" : "is"} cadastrado{ramais.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  onClick={() => {
                    setManageMode((v) => !v);
                    resetForm();
                  }}
                  title="Gerenciar ramais (Admin)"
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 transition-colors ${
                    manageMode
                      ? "bg-[#0284C7] text-white"
                      : "bg-white/10 hover:bg-white/20 text-slate-100"
                  }`}
                >
                  <Settings2 className="w-3 h-3" />
                  {manageMode ? "Fechar" : "Gerenciar"}
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Formulário de Cadastro/Edição (Apenas Admin em modo Gerenciar) */}
          {isAdmin && manageMode && (
            <form
              onSubmit={handleSave}
              className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 text-xs shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase text-[#0F294A]">
                  {editingId ? "Editar Ramal" : "Novo Ramal"}
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[10px] text-slate-500 hover:underline"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
              {error && (
                <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">
                  {error}
                </p>
              )}
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome *"
                  className="col-span-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
                <input
                  required
                  value={ramal}
                  onChange={(e) => setRamal(e.target.value)}
                  placeholder="Ramal *"
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  required
                  list="ramal-setores-list"
                  value={setor}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSetor(val);
                    if (!posTouched) setGrupoPosicao(inferGroupPosition(val));
                  }}
                  placeholder="Setor / Grupo *"
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                />
                <datalist id="ramal-setores-list">
                  {SETOR_SUGESTOES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <select
                  value={grupoPosicao}
                  onChange={(e) => {
                    setPosTouched(true);
                    setGrupoPosicao(e.target.value as "TOPO" | "SETOR" | "RODAPE");
                  }}
                  className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                >
                  <option value="TOPO">Topo (Recepção)</option>
                  <option value="SETOR">Meio (Setores)</option>
                  <option value="RODAPE">Final (Administração)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-1.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold rounded-lg flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? "Salvando..." : editingId ? "Salvar Alteração" : "Adicionar Ramal"}
              </button>
            </form>
          )}

          {/* Busca Rápida */}
          <div className="p-2.5 border-b border-slate-100 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar nome, setor ou ramal..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>
          </div>

          {/* Lista Agrupada e Expansível/Recolhível */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {loading ? (
              <p className="text-center text-xs text-slate-400 py-8">Carregando ramais...</p>
            ) : grouped.length === 0 ? (
              <div className="text-center py-8 px-4 space-y-1.5">
                <Phone className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500 font-medium">
                  {busca ? "Nenhum ramal encontrado." : "Nenhum ramal cadastrado ainda."}
                </p>
                {isAdmin && !manageMode && !busca && (
                  <button
                    onClick={() => setManageMode(true)}
                    className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                  >
                    + Cadastrar primeiros ramais
                  </button>
                )}
              </div>
            ) : (
              grouped.map((g) => {
                const isClosed = !busca && Boolean(collapsed[g.key]);
                const isTop = g.posicao === "TOPO";
                const isBottom = g.posicao === "RODAPE";

                return (
                  <div
                    key={g.key}
                    className={`rounded-xl border overflow-hidden ${
                      isTop
                        ? "border-sky-200 bg-sky-50/40"
                        : isBottom
                          ? "border-slate-300/90 bg-slate-50/70"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <button
                      onClick={() => toggleGroup(g.key)}
                      className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors ${
                        isTop
                          ? "bg-sky-100/70 hover:bg-sky-100 text-[#0F294A]"
                          : isBottom
                            ? "bg-slate-200/60 hover:bg-slate-200/90 text-slate-800"
                            : "bg-slate-50 hover:bg-slate-100 text-[#0F294A]"
                      }`}
                    >
                      <span className="text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                        {isClosed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        {isTop && <Pin className="w-3 h-3 text-[#0284C7]" />}
                        {isBottom && <Building2 className="w-3 h-3 text-slate-600" />}
                        {g.setor}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/80 text-slate-600 border border-slate-200/70">
                        {g.items.length}
                      </span>
                    </button>

                    {!isClosed && (
                      <div className="divide-y divide-slate-100 bg-white">
                        {g.items.map((r) => (
                          <div
                            key={r.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                {r.nome}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => copyRamal(r)}
                                title="Copiar ramal"
                                className="px-2 py-0.5 rounded-lg bg-[#0F294A]/5 hover:bg-sky-100 text-[#0F294A] font-mono text-xs font-extrabold flex items-center gap-1 transition-colors"
                              >
                                {r.ramal}
                                {copiedId === r.id ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 text-slate-400" />
                                )}
                              </button>
                              {isAdmin && manageMode && (
                                <>
                                  <button
                                    onClick={() => startEdit(r)}
                                    title="Editar"
                                    className="p-1 rounded hover:bg-slate-200 text-slate-500"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(r.id)}
                                    title="Excluir"
                                    className="p-1 rounded hover:bg-red-100 text-red-500"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </>
  );
}
