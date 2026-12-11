import type { Comparaison, Defaults, ResultatPIC, Scenario, Synthese } from "./types";

// Même origine : en local Vite redirige /api vers FastAPI, sur Vercel /api est la fonction Python.
const BASE = import.meta.env.VITE_API_URL ?? "";

const TOKEN_KEY = "veltis.jeton";
export const auth = {
  jeton: () => localStorage.getItem(TOKEN_KEY),
  utilisateur: () => localStorage.getItem(TOKEN_KEY + ".user"),
  enregistrer: (jeton: string, utilisateur: string) => {
    localStorage.setItem(TOKEN_KEY, jeton);
    localStorage.setItem(TOKEN_KEY + ".user", utilisateur);
  },
  effacer: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY + ".user");
  },
};

/** Événement émis quand l'API répond 401 (jeton absent ou expiré) : l'appli revient à l'écran de connexion. */
export const DECONNEXION = "veltis:deconnexion";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const jeton = auth.jeton();
  const r = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
  });
  if (r.status === 401 && !path.startsWith("/api/auth/login")) {
    auth.effacer();
    window.dispatchEvent(new Event(DECONNEXION));
  }
  if (!r.ok) {
    let detail = `${r.status} ${r.statusText}`;
    try {
      const j = await r.json();
      detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* réponse non JSON */
    }
    throw new Error(detail);
  }
  return r.json() as Promise<T>;
}

/** Corps envoyé à l'API : le scénario complet (l'API est sans état). */
function body(s: Scenario) {
  return JSON.stringify({
    globaux: {
      semaines_par_mois: s.globaux.semaines_par_mois,
      taux_aleas: s.globaux.taux_aleas,
      taux_hs_max: s.globaux.taux_hs_max,
      majoration_hs: s.globaux.majoration_hs,
      inclure_matiere_hs: s.globaux.inclure_matiere_hs,
    },
    familles: s.familles.map((f) => ({
      code: f.code,
      prevision: f.prevision,
      strategies: f.strategies,
      production_reguliere: f.production_reguliere,
      part_hs: f.part_hs,
      stock_initial: f.stock_initial,
      stock_securite: f.stock_securite,
      cout_unitaire: f.cout_unitaire,
      cout_horaire: f.cout_horaire,
      temps_unitaire_h: f.temps_unitaire_h,
      cout_st: f.cout_st,
      cout_possession: f.cout_possession,
      cout_rupture: f.cout_rupture,
      part_capacite: f.part_capacite,
    })),
  });
}

export const api = {
  login: (identifiant: string, mot_de_passe: string) =>
    call<{ jeton: string; utilisateur: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifiant, mot_de_passe }),
    }),
  defaults: () => call<Defaults>("/api/pic/defaults"),
  calculer: (s: Scenario) => call<ResultatPIC>("/api/pic/calculer", { method: "POST", body: body(s) }),
  comparer: (s: Scenario) =>
    call<{ familles: Comparaison[] }>("/api/pic/comparer", { method: "POST", body: body(s) }),
  suggerer: (s: Scenario) =>
    call<{ familles: { code: string; production_reguliere: number; synthese: Synthese }[] }>(
      "/api/pic/suggerer",
      { method: "POST", body: body(s) },
    ),
};
