import { fmt, fmt1, meuros, pct } from "../format";
import type { ResultatPIC } from "../types";
import { COULEUR_FAMILLE } from "../types";

export default function Kpis({ resultat }: { resultat: ResultatPIC }) {
  const s = resultat.synthese;
  const surcharge = resultat.globale.filter((g) => g.taux_charge > 100).length;
  const tiles = [
    { label: "Coût total PIC", value: meuros(s.cout_total), status: "" },
    { label: "Taux de service", value: pct(s.taux_service), status: s.taux_service < 98 ? "bad" : "good" },
    { label: "Heures supplémentaires", value: `${fmt(s.heures_sup_h)} h`, status: "" },
    { label: "Sous-traitance", value: `${fmt(s.sous_traitance)} u`, status: "" },
    { label: "Stock moyen", value: `${fmt1(s.stock_moyen)} u`, status: "" },
    { label: "Mois > capacité ligne", value: `${surcharge} / 12`, status: surcharge ? "warn" : "good" },
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="bg-white rounded-lg border border-slate-200 px-4 py-3">
            <div className="text-xs text-ink-2 flex items-center gap-1.5">
              {t.status === "bad" && <span className="text-red-600" aria-label="alerte">●</span>}
              {t.status === "warn" && <span className="text-amber-500" aria-label="tension">●</span>}
              {t.status === "good" && <span className="text-emerald-600" aria-label="ok">●</span>}
              {t.label}
            </div>
            <div className="text-xl font-semibold num mt-0.5">{t.value}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        {resultat.familles.map((f) => (
          <div key={f.code} className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 text-xs flex items-center gap-3">
            <span className="w-1.5 self-stretch rounded" style={{ background: COULEUR_FAMILLE[f.code] }} />
            <div className="flex-1">
              <div className="font-medium text-sm text-ink">{f.libelle}</div>
              <div className="text-ink-2 num">
                {meuros(f.synthese.cout_total)} · service {pct(f.synthese.taux_service)} · {fmt(f.synthese.heures_sup_h)} h HS · {fmt(f.synthese.sous_traitance)} u ST
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
