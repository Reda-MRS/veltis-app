import { fmt, fmt1, meuros, pct } from "../format";
import type { Comparaison, Strategie } from "../types";
import { STRATEGIES } from "../types";

/** Compare, pour chaque famille, les 3 stratégies appliquées aux 12 mois (avec les paramètres actuels). */
export default function StrategyCompare({ data, onClose }: { data: Comparaison[]; onClose: () => void }) {
  return (
    <section className="bg-white rounded-lg border border-slate-200 p-4">
      <div className="flex justify-between items-start mb-2">
        <div>
          <h2 className="text-sm font-semibold">Comparaison des 3 stratégies (appliquées aux 12 mois)</h2>
          <p className="text-xs text-ink-2">Mêmes prévisions et paramètres que le scénario actuel. La moins chère de chaque famille est en vert.</p>
        </div>
        <button onClick={onClose} className="text-ink-2 hover:text-ink">×</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs num">
          <thead>
            <tr className="text-ink-2 border-b border-slate-200">
              <th className="text-left font-medium py-1.5">Famille</th>
              <th className="text-left font-medium">Stratégie</th>
              <th className="text-right font-medium">Coût total</th>
              <th className="text-right font-medium">Taux de service</th>
              <th className="text-right font-medium">Ruptures (u)</th>
              <th className="text-right font-medium">HS (h)</th>
              <th className="text-right font-medium">Sous-traitance (u)</th>
              <th className="text-right font-medium">Stock moyen (u)</th>
            </tr>
          </thead>
          <tbody>
            {data.map((f) => {
              const min = Math.min(...STRATEGIES.map((s) => f[s.code].cout_total));
              return STRATEGIES.map((s, i) => {
                const r = f[s.code as Strategie];
                const best = r.cout_total === min;
                return (
                  <tr key={f.code + s.code} className={i === 0 ? "border-t border-slate-200" : ""}>
                    <td className="py-1 font-medium">{i === 0 ? f.libelle : ""}</td>
                    <td>{s.label}</td>
                    <td className={`text-right ${best ? "text-emerald-700 font-semibold" : ""}`}>{meuros(r.cout_total)}</td>
                    <td className={`text-right ${r.taux_service < 98 ? "text-red-700" : ""}`}>{pct(r.taux_service)}</td>
                    <td className="text-right">{fmt(r.rupture_totale)}</td>
                    <td className="text-right">{fmt(r.heures_sup_h)}</td>
                    <td className="text-right">{fmt(r.sous_traitance)}</td>
                    <td className="text-right">{fmt1(r.stock_moyen)}</td>
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-ink-2 mt-2">
        À savoir : les formules du CDC (8.1) ne comptent aucun coût de changement de cadence (embauche, chômage partiel).
        La synchronisation en profite ; c'est une limite du modèle à discuter en soutenance.
      </p>
    </section>
  );
}
