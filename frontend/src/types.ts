export type Strategie = "SYNCHRO" | "LISSAGE" | "MIXTE";

export const STRATEGIES: { code: Strategie; label: string; court: string }[] = [
  { code: "SYNCHRO", label: "Synchronisation", court: "S" },
  { code: "LISSAGE", label: "Lissage", court: "L" },
  { code: "MIXTE", label: "Mixte", court: "M" },
];

export interface Globaux {
  semaines_par_mois: number;
  taux_aleas: number;
  taux_hs_max: number;
  majoration_hs: number;
  taux_possession_annuel: number;
  coef_sous_traitance: number;
  penalite_rupture: number;
  taux_tva: number;
  inclure_matiere_hs: boolean;
}

/** Paramètres et décisions d'une famille (ce que le joueur peut modifier). */
export interface FamilleState {
  code: string;
  libelle: string;
  produits: { code_article: string; designation: string; taux: number }[];
  prevision: number[];
  strategies: Strategie[];
  production_reguliere: number[];
  part_hs: number;
  stock_initial: number;
  stock_securite: number;
  cout_unitaire: number;
  cout_horaire: number;
  temps_unitaire_h: number;
  prix_vente_ttc: number;
  cout_st: number;
  cout_possession: number;
  cout_rupture: number;
  part_capacite: number;
}

export interface Poste {
  code_poste: string;
  libelle: string;
  capacite_normale_h_semaine: number;
  cout_horaire: number;
  taux_HS_max: number;
}

export interface Defaults {
  mois: string[];
  annee: number;
  globaux: Globaux;
  capacite_ligne_h_mois: number;
  postes: Poste[];
  familles: FamilleState[];
}

export type Alerte = "RUPTURE" | "STOCK_SECU" | "SURCHARGE" | "TENSION" | "SOUS_TRAITANCE";

export interface LignePIC {
  mois: number;
  strategie: Strategie;
  prevision: number;
  production_reguliere: number;
  heures_sup_unites: number;
  heures_sup_h: number;
  sous_traitance: number;
  production: number;
  stock_disponible: number;
  stock_fin: number;
  rupture: number;
  ecart: number;
  cout_production: number;
  cout_hs: number;
  cout_st: number;
  cout_possession: number;
  cout_rupture: number;
  cout: number;
  charge_h: number;
  capacite_h: number;
  capacite_max_h: number;
  taux_charge: number;
  alertes: Alerte[];
}

export interface Synthese {
  cout_total: number;
  cout_production: number;
  cout_hs: number;
  cout_st: number;
  cout_possession: number;
  cout_rupture: number;
  prevision_totale: number;
  production_totale: number;
  heures_sup_h: number;
  sous_traitance: number;
  rupture_totale: number;
  taux_service: number;
  stock_moyen: number;
  mois_surcharge: number;
  mois_sous_stock_secu: number;
}

export interface ResultatFamille {
  code: string;
  libelle: string;
  capacite_reguliere_unites: number;
  capacite_hs_unites: number;
  production_lissee: number;
  lignes: LignePIC[];
  synthese: Synthese;
}

export interface LigneGlobale {
  mois: number;
  capacite_h: number;
  capacite_max_h: number;
  charge_h: number;
  taux_charge: number;
  [famille: string]: number;
}

export interface ResultatPIC {
  familles: ResultatFamille[];
  globale: LigneGlobale[];
  synthese: {
    cout_total: number;
    heures_sup_h: number;
    sous_traitance: number;
    rupture_totale: number;
    taux_service: number;
    stock_moyen: number;
  };
  capacite_ligne_h_mois: number;
  duree_calcul_ms: number;
}

export interface Comparaison {
  code: string;
  libelle: string;
  SYNCHRO: Synthese;
  LISSAGE: Synthese;
  MIXTE: Synthese;
}

export interface Scenario {
  globaux: Globaux;
  familles: FamilleState[];
}

export interface Decision {
  horodatage: string;
  famille: string;
  description: string;
}

export const COULEUR_FAMILLE: Record<string, string> = {
  URBAN: "#257de0",
  TRAIL: "#f47230",
  CARGO: "#00b894",
};
