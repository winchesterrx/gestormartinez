import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  TIPO_APLICACAO_LABELS,
  HOSPEDAGEM_LABELS,
  FIREBIRD_LABELS,
  STATUS_MODULO_LABELS,
  formatDateTimeBR,
} from "@/lib/utils";

export interface ExportClienteRow {
  entidade_nome: string;
  uf: string;
  tipo_aplicacao: string;
  hospedagem: string;
  versao_firebird: string;
  versao_sistema: string | null;
  tecnico_nome: string | null;
  situacao: string;
  modulos: Record<number, string>;
}

export interface ExportModuloCol {
  id: number;
  nome: string;
  nome_curto: string | null;
}

export function exportSistemaPDF(opts: {
  sistemaNome: string;
  sistemaSigla: string;
  usuarioNome: string;
  filtrosDescricao: string;
  clientes: ExportClienteRow[];
  modulos: ExportModuloCol[];
}) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  // Cabeçalho institucional
  doc.setFillColor(15, 41, 74); // #0F294A
  doc.rect(0, 0, 297, 20, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("FIORILLI | MARTINEZ & CARVALHO — Central de Gestão Técnica", 10, 9);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Relatório de Clientes — ${opts.sistemaNome} (${opts.sistemaSigla})`,
    10,
    15
  );
  doc.text(
    `Emissão: ${formatDateTimeBR(new Date())} | Usuário: ${opts.usuarioNome}`,
    287,
    15,
    { align: "right" }
  );

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.text(
    `Filtros: ${opts.filtrosDescricao} | Total: ${opts.clientes.length} registro(s) | Legenda: S = Utiliza | N = Não utiliza | ? = A verificar | - = N/A`,
    10,
    26
  );

  const shortStatus = (st?: string) => {
    if (st === "UTILIZA") return "S";
    if (st === "NAO_UTILIZA") return "N";
    if (st === "NAO_SE_APLICA") return "-";
    return "?";
  };

  const head = [
    [
      "Município / Entidade",
      "Infraestrutura",
      ...opts.modulos.map((m) => m.nome_curto || m.nome),
    ],
  ];

  const body = opts.clientes.map((c) => [
    `${c.entidade_nome} (${c.uf})`,
    `${TIPO_APLICACAO_LABELS[c.tipo_aplicacao] || c.tipo_aplicacao}\n${HOSPEDAGEM_LABELS[c.hospedagem] || c.hospedagem} | ${FIREBIRD_LABELS[c.versao_firebird] || c.versao_firebird}`,
    ...opts.modulos.map((m) => shortStatus(c.modulos[m.id])),
  ]);

  autoTable(doc, {
    startY: 30,
    head,
    body,
    theme: "grid",
    styles: {
      fontSize: opts.modulos.length > 10 ? 6.2 : 7.5,
      cellPadding: 1.5,
      valign: "middle",
      halign: "center",
    },
    headStyles: {
      fillColor: [15, 41, 74],
      textColor: 255,
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { halign: "left", cellWidth: 36, fontStyle: "bold" },
      1: { halign: "left", cellWidth: 32 },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index >= 2) {
        const v = String(data.cell.raw || "");
        if (v === "S") {
          data.cell.styles.textColor = [5, 150, 105];
          data.cell.styles.fontStyle = "bold";
        } else if (v === "N") {
          data.cell.styles.textColor = [220, 38, 38];
        } else if (v === "?") {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fontStyle = "bold";
        }
      }
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Documento interno — Sem credenciais sensíveis | Página ${data.pageNumber} de ${pageCount}`,
        148.5,
        205,
        { align: "center" }
      );
    },
  });

  doc.save(`CentralMartinez_${opts.sistemaSigla}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportSistemaExcel(opts: {
  sistemaSigla: string;
  clientes: ExportClienteRow[];
  modulos: ExportModuloCol[];
}) {
  const rows = opts.clientes.map((c) => {
    const row: Record<string, string> = {
      "Município / Entidade": c.entidade_nome,
      UF: c.uf,
      Situação: c.situacao,
      Tipo: TIPO_APLICACAO_LABELS[c.tipo_aplicacao] || c.tipo_aplicacao,
      Hospedagem: HOSPEDAGEM_LABELS[c.hospedagem] || c.hospedagem,
      Firebird: FIREBIRD_LABELS[c.versao_firebird] || c.versao_firebird,
      "Versão do Sistema": c.versao_sistema || "",
      "Técnico Responsável": c.tecnico_nome || "",
    };
    for (const m of opts.modulos) {
      const st = c.modulos[m.id] || "A_VERIFICAR";
      row[m.nome] = STATUS_MODULO_LABELS[st] || st;
    }
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, opts.sistemaSigla);
  XLSX.writeFile(
    wb,
    `CentralMartinez_${opts.sistemaSigla}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export function exportFichaClientePDF(opts: {
  cliente: {
    entidade_nome: string;
    uf: string;
    sistema_sigla: string;
    sistema_nome: string;
    tipo_aplicacao: string;
    hospedagem: string;
    versao_firebird: string;
    versao_sistema: string | null;
    tecnico_nome: string | null;
    situacao: string;
    observacoes: string | null;
  };
  modulos: { nome: string; status: string; observacao: string | null }[];
  usuarioNome: string;
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("FIORILLI | MARTINEZ & CARVALHO", 12, 9);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Ficha Cadastral — ${opts.cliente.entidade_nome} (${opts.cliente.uf}) — ${opts.cliente.sistema_nome}`,
    12,
    16
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  const metaY = 30;
  doc.text(`Sistema: ${opts.cliente.sistema_sigla} (${opts.cliente.sistema_nome})`, 12, metaY);
  doc.text(`Tipo: ${TIPO_APLICACAO_LABELS[opts.cliente.tipo_aplicacao] || opts.cliente.tipo_aplicacao}`, 110, metaY);
  doc.text(`Hospedagem: ${HOSPEDAGEM_LABELS[opts.cliente.hospedagem] || opts.cliente.hospedagem}`, 12, metaY + 6);
  doc.text(`Firebird: ${FIREBIRD_LABELS[opts.cliente.versao_firebird] || opts.cliente.versao_firebird}`, 110, metaY + 6);
  doc.text(`Responsável: ${opts.cliente.tecnico_nome || "Não atribuído"}`, 12, metaY + 12);
  doc.text(`Situação: ${opts.cliente.situacao}`, 110, metaY + 12);
  if (opts.cliente.observacoes) {
    doc.text(`Observações: ${opts.cliente.observacoes.slice(0, 180)}`, 12, metaY + 19);
  }

  autoTable(doc, {
    startY: opts.cliente.observacoes ? metaY + 26 : metaY + 19,
    head: [["Módulo", "Status", "Observação"]],
    body: opts.modulos.map((m) => [
      m.nome,
      STATUS_MODULO_LABELS[m.status] || m.status,
      m.observacao || "—",
    ]),
    headStyles: { fillColor: [15, 41, 74] },
    styles: { fontSize: 8.5 },
  });

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Emitido por ${opts.usuarioNome} em ${formatDateTimeBR(new Date())} | Resumo cadastral sem credenciais.`,
    105,
    290,
    { align: "center" }
  );

  doc.save(`Ficha_${opts.cliente.entidade_nome.replace(/\s+/g, "_")}_${opts.cliente.sistema_sigla}.pdf`);
}

