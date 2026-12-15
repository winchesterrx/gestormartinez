import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] p-6">
      <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-md text-center space-y-3 shadow-sm">
        <h1 className="text-xl font-bold text-[#0F294A]">Página não encontrada</h1>
        <p className="text-sm text-slate-600">
          O endereço solicitado não existe na Central de Gestão Técnica.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg hover:bg-[#0369A1]"
        >
          Voltar para a Central
        </Link>
      </div>
    </div>
  );
}
