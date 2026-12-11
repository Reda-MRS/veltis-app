import { fmt, fmt1 } from "../format";
import type { Defaults, FamilleState, Globaux, ResultatPIC, Scenario } from "../types";
import { COULEUR_FAMILLE } from "../types";
import { Card } from "./PicPage";

interface Props {
  defaults: Defaults;
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
  decider: (famille: string, description: string) => void;
  resultat: ResultatPIC | null;
}

type ParamFamille = { key: keyof FamilleState; label: string; step: number; hint: string };

const PARAMS_FAMILLE: ParamFamille[] = [
  { key: "stock_initial", label: "Stock initial (u)", step: 1, hint: "Σ stocks initiaux des produits finis (stocks.csv)" },
  { key: "stock_securite", label: "Stock de sécurité (u)", step: 1, hint: "Σ stocks de sécurité des produits finis (articles.csv)" },
  { key: "cout_unitaire", label: "Coût unitaire (€/u)", step: 1, hint: "Σ taux de dérivation × coût de revient du produit" },
  { key: "temps_unitaire_h", label: "Temps de ligne (h/u)", step: 0.01, hint: "Σ taux × Σ temps de gamme / 60 (gammes.csv)" },
  { key: "cout_horaire", label: "Coût horaire (€/h)", step: 0.5, hint: "Moyenne des coûts horaires des postes, pondérée par les temps" },
  { key: "cout_st", label: "Coût sous-traitance (€/u)", step: 1, hint: "HYPOTHÈSE : 1,45 × coût unitaire (CDC : 1,3 à 1,6)" },
  { key: "cout_possession", label: "Coût de possession (€/u/mois)", step: 0.1, hint: "HYPOTHÈSE : coût unitaire × 20 % / 12" },
  { key: "cout_rupture", label: "Coût de rupture (€/u)", step: 1, hint: "HYPOTHÈSE : marge perdue (prix HT − coût) + 5 % du prix HT" },
  { key: "part_capacite", label: "Part de la capacité ligne", step: 0.01, hint: "HYPOTHÈSE : au prorata des heures demandées sur l'année" },
];

const PARAMS_GLOBAUX: { key: keyof Globaux; label: string; step: number; hint: string }[] = [
  { key: "semaines_par_mois", label: "Semaines par mois", step: 0.01, hint: "52 / 12" },
  { key: "taux_aleas", label: "Taux d'aléas", step: 0.01, hint: "CDC 8.4 : 8 à 12 %" },
  { key: "taux_hs_max", label: "Plafond HS (fraction de la capacité)", step: 0.01, hint: "CDC 7.2 d : 20 %" },
  { key: "majoration_hs", label: "Majoration HS", step: 0.05, hint: "CDC 8.1 : × 1,25" },
];

export default function DonneesPage({ defaults, scenario, setScenario, decider, resultat }: Props) {
  const setFam = (code: string, key: keyof FamilleState, v: number) =>
    setScenario({ ...scenario, familles: scenario.familles.map((f) => (f.code === code ? { ...f, [key]: v } : f)) });
  const setGlob = (key: keyof Globaux, v: number | boolean) => setScenario({ ...scenario, globaux: { ...scenario.globaux, [key]: v } });

  return (
    <div className="space-y-5 max-w-[1300px]">
      <div>
        <h1 className="text-xl font-semibold">Données de base et paramètres du PIC</h1>
        <p className="text-sm text-ink-2">
          Valeurs calculées à partir des CSV du Sprint 1 (embarqués dans l'API). Les lignes marquées HYPOTHÈSE ne viennent
          pas du jeu de données : elles sont modifiables ici et documentées dans <code>docs/HYPOTHESES_PIC.md</code>.
        </p>
      </div>

      <Card title="Paramètres par famille" subtitle="Toute modification relance le calcul du PIC.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm num">
            <thead>
              <tr className="text-xs text-ink-2 border-b border-slate-200">
                <th className="text-left font-medium py-2">Paramètre</th>
                {scenario.familles.map((f) => (
                  <th key={f.code} className="text-right font-medium px-2">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COULEUR_FAMILLE[f.code] }} />{f.libelle}</span>
                  </th>
                ))}
                <th className="text-left font-medium pl-4">Origine</th>
              </tr>
            </thead>
            <tbody>
              {PARAMS_FAMILLE.map((p) => (
                <tr key={p.key} className="border-b border-slate-100">
                  <td className="py-1.5">{p.label}</td>
                  {scenario.familles.map((f) => {
                    const def = defaults.familles.find((d) => d.code === f.code)![p.key] as number;
                    const val = f[p.key] as number;
                    return (
                      <td key={f.code} className="px-2 text-right">
                        <input
                          type="number" step={p.step} min={0} value={val}
                          onChange={(e) => setFam(f.code, p.key, parseFloat(e.target.value || "0"))}
                          onBlur={(e) => decider(f.code, `${p.label} = ${e.target.value}`)}
                          className={`w-28 text-right border rounded px-1.5 py-0.5 ${val !== def ? "border-amber-400 bg-amber-50" : "border-slate-300"}`}
                          title={`Valeur par défaut : ${def}`}
                        />
                      </td>
                    );
                  })}
                  <td className={`pl-4 text-xs ${p.hint.startsWith("HYPOTHÈSE") ? "text-amber-800" : "text-ink-2"}`}>{p.hint}</td>
                </tr>
              ))}
              {resultat && (
                <tr className="border-b border-slate-100 text-ink-2">
                  <td className="py-1.5">→ Capacité régulière (u/mois)</td>
                  {resultat.familles.map((r) => <td key={r.code} className="px-2 text-right">{fmt(r.capacite_reguliere_unites)}</td>)}
                  <td className="pl-4 text-xs">part × capacité ligne / temps de ligne</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="Paramètres globaux" subtitle={resultat ? `Capacité disponible de la ligne : ${fmt1(resultat.capacite_ligne_h_mois)} h/mois` : ""}>
          <div className="space-y-2 text-sm">
            {PARAMS_GLOBAUX.map((p) => (
              <div key={p.key} className="flex items-center justify-between gap-3">
                <span>{p.label} <span className="text-xs text-ink-2">({p.hint})</span></span>
                <input
                  type="number" step={p.step} min={0} value={scenario.globaux[p.key] as number}
                  onChange={(e) => setGlob(p.key, parseFloat(e.target.value || "0"))}
                  onBlur={(e) => decider("TOUTES", `${p.label} = ${e.target.value}`)}
                  className="w-24 text-right border border-slate-300 rounded px-1.5 py-0.5 num"
                />
              </div>
            ))}
            <label className="flex items-start gap-2 pt-2 border-t border-slate-100">
              <input
                type="checkbox" className="mt-1" checked={scenario.globaux.inclure_matiere_hs}
                onChange={(e) => { setGlob("inclure_matiere_hs", e.target.checked); decider("TOUTES", `Matière des unités en HS ${e.target.checked ? "incluse" : "exclue"}`); }}
              />
              <span>
                Compter la matière des unités produites en HS
                <span className="block text-xs text-ink-2">
                  La formule 8.1 du CDC ne compte que la main-d'œuvre majorée (une unité en HS coûterait ~37 € au lieu de ~630 €).
                  Décochez pour appliquer la formule à la lettre.
                </span>
              </span>
            </label>
          </div>
        </Card>

        <Card title="Postes de charge (postes.csv)">
          <table className="w-full text-sm num">
            <thead>
              <tr className="text-xs text-ink-2 border-b border-slate-200">
                <th className="text-left font-medium py-1.5">Poste</th>
                <th className="text-right font-medium">Capacité (h/sem.)</th>
                <th className="text-right font-medium">Coût (€/h)</th>
                <th className="text-right font-medium">HS max</th>
              </tr>
            </thead>
            <tbody>
              {defaults.postes.map((p) => (
                <tr key={p.code_poste} className="border-b border-slate-100">
                  <td className="py-1.5">{p.code_poste} – {p.libelle}</td>
                  <td className="text-right">{p.capacite_normale_h_semaine}</td>
                  <td className="text-right">{p.cout_horaire}</td>
                  <td className="text-right">{p.taux_HS_max} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Mix produit (taux de dérivation)" subtitle="Utilisé pour agréger les données produit au niveau famille, puis (Sprint 4-5) pour éclater le PIC en PDP.">
        <div className="grid md:grid-cols-3 gap-4 text-sm">
          {scenario.familles.map((f) => (
            <div key={f.code}>
              <div className="font-medium mb-1">{f.libelle}</div>
              {f.produits.map((p) => (
                <div key={p.code_article} className="flex justify-between border-b border-slate-100 py-1">
                  <span>{p.code_article} <span className="text-ink-2">{p.designation}</span></span>
                  <span className="num">{Math.round(p.taux * 100)} %</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
