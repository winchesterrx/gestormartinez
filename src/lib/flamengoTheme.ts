export const FLAMENGO_THEME_STORAGE_KEY = "cm_abner_flamengo_theme";
export const FLAMENGO_THEME_EVENT = "cm-flamengo-theme-change";

/**
 * Identifica exclusivamente o usuário Abner Fontes (abner.fontes)
 * para ativar o tema e o painel exclusivos do Flamengo.
 */
export function isAbnerUser(
  user: { login?: string | null; nome?: string | null } | null | undefined
): boolean {
  if (!user) return false;
  const login = (user.login || "").trim().toLowerCase();
  if (login === "abner.fontes" || login === "abner") return true;
  const nome = (user.nome || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  return nome === "abner fontes";
}

export function getFlamengoThemePreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = localStorage.getItem(FLAMENGO_THEME_STORAGE_KEY);
    return saved !== "0"; // Ativo por padrão para o Abner
  } catch {
    return true;
  }
}

export function setFlamengoThemePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FLAMENGO_THEME_STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new CustomEvent(FLAMENGO_THEME_EVENT, { detail: enabled }));
  } catch {
    // ignora
  }
}
