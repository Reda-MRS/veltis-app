import { useRef, useState } from "react";
import { api } from "../api";
import { ChargeFamilleChart, ChargeGlobaleChart, StockChart } from "../components/Charts";
import Kpis from "../components/Kpis";
import PicTable from "../components/PicTable";
import StrategyCompare from "../components/StrategyCompare";
import { downloadCsv, fmt, parsePrevisionsCsv } from "../format";
import type { Comparaison, Defaults, FamilleState, ResultatPIC, Scenario, Strategie } from "../types";
import { COULEUR_FAMILLE, STRATEGIES } from "../types";

interface Props {
  defaults: Defaults;
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
  resultat: ResultatPIC | null;
  decider: (famille: string, description: string) => void;
}

export default function PicPage({ defaults, scenario, setScenario, resultat, decider }: Props) {
  const [onglet, setOnglet] = useState<string>(scenario.familles[0].code);
  const [comparaison, setComparaison] = useState<Comparaison[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mois = defaults.mois;

  const majFamille = (code: string, patch: Partial<FamilleState>, description?: string) => {
    setScenario({
      ...scenario,
      familles: scenario.familles.map((f) => (f.code === code ? { ...f, ...patch } : f)),
    });
    if (description) decider(code, description);
    setComparaison(null);
  };

  const importer = async (file: File) => {
    try {
      const data = parsePrevisionsCsv(await file.text());
      const codes = Object.keys(data).filter((c) => scenario.familles.some((f) => f.code === c));
      if (!codes.length) throw new Error("Aucune famille reconnue (URBAN, TRAIL, CARGO)");
      setScenario({
        ...scenario,
        familles: scenario.familles.map((f) => (data[f.code] ? { ...f, prevision: data[f.code] } : f)),
      });
      decider(codes.join(", "), `Import des prévisions depuis « ${file.name} »`);
      setMessage(`Prévisions importées pour ${codes.join(", ")}.`);
    } catch (e) {
      setMessage(`Import impossible : ${(e as Error).message}`);
    }
  };

  const exporter = () => {
    if (!resultat) return;
    const rows: (string | number)[][] = [["famille", "ligne", ...mois, "Total"]];
    for (const r of resultat.familles) {
      const L = r.lignes;
      const add = (label: string, vals: (number | string)[], total: number | string = "") =>
        rows.push([r.code, label, ...vals, total]);
      const sum = (k: keyof (typeof L)[0]) => L.reduce((a, l) => a + (l[k] as number), 0);
      add("Stratégie", L.map((l) => l.strategie));
      add("Prévisions", L.map((l) => l.prevision), sum("prevision"));
      add("Production régulière", L.map((l) => l.production_reguliere), sum("production_reguliere"));
      add("Heures sup. (u)", L.map((l) => l.heures_sup_unites), sum("heures_sup_unites"));
      add("Heures sup. (h)", L.map((l) => l.heures_sup_h), sum("heures_sup_h"));
      add("Sous-traitance (u)", L.map((l) => l.sous_traitance), sum("sous_traitance"));
      add("Production totale", L.map((l) => l.production), sum("production"));
      add("Stock fin", L.map((l) => l.stock_fin));
      add("Écart prod.-prév.", L.map((l) => l.ecart), sum("ecart"));
      add("Rupture", L.map((l) => l.rupture), sum("rupture"));
      add("Taux de charge (%)", L.map((l) => l.taux_charge));
      add("Coût (EUR)", L.map((l) => l.cout), sum("cout"));
    }
    downloadCsv("PIC_VELTIS_2027.csv", rows);
  };

  const comparer = async () => {
    setComparaison((await api.comparer(scenario)).familles);
  };

  const suggerer = async () => {
    const r = await api.suggerer(scenario);
    setScenario({
      ...scenario,
      familles: scenario.familles.map((f) => {
        const s = r.familles.find((x) => x.code === f.code)!;
        return { ...f, strategies: Array(12).fill("MIXTE"), production_reguliere: Array(12).fill(s.production_reguliere) };
      }),
    });
    decider("TOUTES", `Suggestion acceptée : mixte, production régulière ${r.familles.map((x) => `${x.code} ${x.production_reguliere}`).join(", ")}`);
    setMessage("Plan suggéré appliqué : stratégie mixte avec la production régulière qui minimise le coût de chaque famille.");
  };

  const fam = scenario.familles.find((f) => f.code === onglet);
  const res = resultat?.familles.find((r) => r.code === onglet);

  return (
    <div className="space-y-5 max-w-[1500px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Plan Industriel et Commercial {defaults.annee}</h1>
          <p className="text-sm text-ink-2">3 familles × 12 mois – choisissez une stratégie par famille et par mois.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importer(f); e.target.value = ""; }} />
          <Btn onClick={() => fileRef.current?.click()}>Importer prévisions (CSV)</Btn>
          <Btn onClick={exporter} disabled={!resultat}>Exporter le PIC (CSV)</Btn>
          <Btn onClick={comparer}>Comparer les 3 stratégies</Btn>
          <Btn onClick={suggerer}>Suggérer un plan</Btn>
        </div>
      </div>

      {message && (
        <div className="rounded-md bg-sky-50 border border-sky-200 px-4 py-2 text-sm text-sky-900 flex justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage(null)} className="text-sky-700">×</button>
        </div>
      )}

      {resultat && <Kpis resultat={resultat} />}

      {comparaison && <StrategyCompare data={comparaison} onClose={() => setComparaison(null)} />}

      <div className="flex gap-1 border-b border-slate-200">
        {[...scenario.familles.map((f) => ({ code: f.code, label: f.libelle })), { code: "GLOBAL", label: "Vue globale de la ligne" }].map((t) => (
          <button
            key={t.code}
            onClick={() => setOnglet(t.code)}
            className={`px-4 py-2 text-sm -mb-px border-b-2 flex items-center gap-2 ${
              onglet === t.code ? "border-brand text-ink font-medium" : "border-transparent text-ink-2 hover:text-ink"
            }`}
          >
            {COULEUR_FAMILLE[t.code] && <span className="w-2.5 h-2.5 rounded-sm" style={{ background: COULEUR_FAMILLE[t.code] }} />}
            {t.label}
          </button>
        ))}
      </div>

      {onglet === "GLOBAL" ? (
        resultat && (
          <div className="space-y-5">
            <Card title="Charge de la ligne d'assemblage (toutes familles) vs capacité" subtitle={`Capacité disponible : ${fmt(resultat.capacite_ligne_h_mois)} h/mois (5 postes, aléas déduits). Avec HS : +${Math.round(scenario.globaux.taux_hs_max * 100)} %.`}>
              <ChargeGlobaleChart data={resultat.globale} mois={mois} familles={scenario.familles.map((f) => ({ code: f.code, libelle: f.libelle }))} />
            </Card>
          </div>
        )
      ) : (
        fam && (
          <div className="space-y-5">
            <Decisions fam={fam} res={res} majFamille={majFamille} />
            {res && (
              <>
                <Card title={`Tableau PIC – ${fam.libelle}`} subtitle="Mois en colonnes. Les prévisions, les stratégies et la production régulière (mois en mixte) se modifient directement dans le tableau.">
                  <PicTable fam={fam} res={res} mois={mois} majFamille={majFamille} />
                </Card>
                <div className="grid lg:grid-cols-2 gap-5">
                  <Card title="Charge / capacité de la famille (heures de ligne)" subtitle="Charge interne = (production régulière + HS) × temps unitaire. La sous-traitance ne charge pas la ligne.">
                    <ChargeFamilleChart res={res} mois={mois} couleur={COULEUR_FAMILLE[fam.code]} />
                  </Card>
                  <Card title="Prévisions, production et stock" subtitle="Le stock de fin doit rester au-dessus du stock de sécurité.">
                    <StockChart res={res} mois={mois} stockSecu={fam.stock_securite} couleur={COULEUR_FAMILLE[fam.code]} />
                  </Card>
                </div>
              </>
            )}
          </div>
        )
      )}
    </div>
  );
}

function Decisions({ fam, res, majFamille }: {
  fam: FamilleState;
  res?: ResultatPIC["familles"][0];
  majFamille: (code: string, patch: Partial<FamilleState>, description?: string) => void;
}) {
  const uniforme = fam.strategies.every((s) => s === fam.strategies[0]) ? fam.strategies[0] : "";
  const prUniforme = fam.production_reguliere.every((p) => p === fam.production_reguliere[0]) ? fam.production_reguliere[0] : "";
  return (
    <div className="grid md:grid-cols-4 gap-4 bg-white rounded-lg border border-slate-200 p-4">
      <Field label="Stratégie (12 mois)" hint="Modifiable mois par mois dans le tableau">
        <select
          className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          value={uniforme}
          onChange={(e) => majFamille(fam.code, { strategies: Array(12).fill(e.target.value as Strategie) }, `Stratégie ${e.target.value} sur les 12 mois`)}
        >
          {!uniforme && <option value="">Personnalisée (par mois)</option>}
          {STRATEGIES.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
        </select>
      </Field>
      <Field label="Production régulière – mixte (u/mois)" hint={res ? `Capacité régulière : ${fmt(res.capacite_reguliere_unites)} u/mois` : ""}>
        <input
          type="number" min={0} step={10}
          className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm num"
          value={prUniforme}
          placeholder="variable"
          onChange={(e) => {
            const v = Math.max(0, parseInt(e.target.value || "0", 10));
            majFamille(fam.code, { production_reguliere: Array(12).fill(v) });
          }}
          onBlur={(e) => e.target.value && majFamille(fam.code, {}, `Production régulière (mixte) = ${e.target.value} u/mois`)}
        />
      </Field>
      <Field label={`Part du déficit en HS : ${Math.round(fam.part_hs * 100)} %`} hint={res ? `Le reste en sous-traitance. HS max : ${fmt(res.capacite_hs_unites)} u/mois` : ""}>
        <input
          type="range" min={0} max={100} step={5} className="w-full"
          value={Math.round(fam.part_hs * 100)}
          onChange={(e) => majFamille(fam.code, { part_hs: parseInt(e.target.value, 10) / 100 })}
          onMouseUp={(e) => majFamille(fam.code, {}, `Part HS = ${(e.target as HTMLInputElement).value} %`)}
        />
      </Field>
      <Field label="Stock de sécurité (u)" hint={res ? `Production lissée : ${fmt(res.production_lissee)} u/mois` : ""}>
        <input
          type="number" min={0}
          className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm num"
          value={fam.stock_securite}
          onChange={(e) => majFamille(fam.code, { stock_securite: Math.max(0, parseInt(e.target.value || "0", 10)) })}
          onBlur={(e) => majFamille(fam.code, {}, `Stock de sécurité = ${e.target.value}`)}
        />
      </Field>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-ink-2 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-ink-2 mt-1">{hint}</span>}
    </label>
  );
}

export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-lg border border-slate-200">
      <div className="px-4 pt-3 pb-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle && <p className="text-xs text-ink-2 mt-0.5">{subtitle}</p>}
      </div>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50" />;
}
