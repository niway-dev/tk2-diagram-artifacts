export interface UiStrings {
  copy: string;
  copied: string;
  draft: string;
  unchanged: string;
  recommended: string;
  decisionTitle: string;
  action: string;
  deliverables: string;
  notDecided: string;
  switchTheme: string;
  lightMode: string;
  darkMode: string;
}

const LOCALES: Record<string, UiStrings> = {
  en: {
    copy: "Copy",
    copied: "Copied",
    draft: "Draft",
    unchanged: "Unchanged:",
    recommended: "Recommended",
    decisionTitle: "Pending decision",
    action: "Action",
    deliverables: "Deliverables:",
    notDecided: "Not decided",
    switchTheme: "Toggle theme",
    lightMode: "Light mode",
    darkMode: "Dark mode",
  },
  es: {
    copy: "Copiar",
    copied: "Copiado",
    draft: "Borrador",
    unchanged: "Sin cambios:",
    recommended: "Recomendado",
    decisionTitle: "Decisión pendiente",
    action: "Acción",
    deliverables: "Entregables:",
    notDecided: "Sin decidir",
    switchTheme: "Cambiar tema",
    lightMode: "Modo claro",
    darkMode: "Modo oscuro",
  },
  pt: {
    copy: "Copiar",
    copied: "Copiado",
    draft: "Rascunho",
    unchanged: "Sem alterações:",
    recommended: "Recomendado",
    decisionTitle: "Decisão pendente",
    action: "Ação",
    deliverables: "Entregáveis:",
    notDecided: "Em aberto",
    switchTheme: "Alternar tema",
    lightMode: "Modo claro",
    darkMode: "Modo escuro",
  },
  fr: {
    copy: "Copier",
    copied: "Copié",
    draft: "Brouillon",
    unchanged: "Inchangé :",
    recommended: "Recommandé",
    decisionTitle: "Décision en attente",
    action: "Action",
    deliverables: "Livrables :",
    notDecided: "À décider",
    switchTheme: "Changer de thème",
    lightMode: "Mode clair",
    darkMode: "Mode sombre",
  },
};

export function resolveUiStrings(lang?: string): UiStrings {
  if (!lang) return LOCALES.en!;
  const base = lang.toLowerCase().split("-")[0] ?? "en";
  return LOCALES[base] ?? LOCALES.en!;
}

export const SUPPORTED_LOCALES = Object.keys(LOCALES);
