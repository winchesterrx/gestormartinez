"use client";

import React from "react";
import { MapPin, ExternalLink } from "lucide-react";

interface MapsPreviewProps {
  nome?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
  cep?: string | null;
  mapsUrl?: string | null;
  height?: string;
}

export function buildAddressQuery(p: MapsPreviewProps): string {
  const parts = [
    [p.logradouro, p.numero].filter(Boolean).join(", "),
    p.bairro,
    p.cidade || p.nome,
    p.uf,
    p.cep,
    "Brasil",
  ].filter((v) => Boolean(v && String(v).trim()));
  return parts.join(" - ");
}

export function MapsPreview(props: MapsPreviewProps) {
  const query = buildAddressQuery(props);
  const hasLocation = Boolean(
    props.logradouro || props.cidade || props.nome || props.cep
  );

  const openUrl =
    props.mapsUrl && /^https?:\/\//i.test(props.mapsUrl.trim())
      ? props.mapsUrl.trim()
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    query
  )}&t=&z=15&ie=UTF8&iwloc=&output=embed`;

  if (!hasLocation) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
        <MapPin className="w-4 h-4 text-slate-400" />
        Preencha o endereço ou município para visualizar o mapa em tempo real.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0 text-slate-700 font-medium">
          <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
          <span className="truncate" title={query}>
            {query}
          </span>
        </div>
        <a
          href={openUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold flex items-center gap-1 shrink-0"
        >
          Abrir no Maps <ExternalLink className="w-3 h-3" />
        </a>
      </div>
      <iframe
        title={`Mapa de ${props.nome || props.cidade || "Cliente"}`}
        src={embedUrl}
        className={`w-full ${props.height || "h-52"} border-0`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}
