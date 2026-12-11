import { fmt, fmt1, keuros, pct } from "../format";
import type { FamilleState, LignePIC, ResultatFamille, Strategie } from "../types";
import { STRATEGIES } from "../types";

interface Props {
  fam: FamilleState;
  res: ResultatFamille;
  mois: string[];
  majFamille: (code: string, patch: Partial<FamilleState>, description?: string) => void;
}

const ROUGE = "bg-red-100 text-red-900";
const ORANGE = "bg-amber-100 text-amber-900";

export default function PicTable({ fam, res, mois, majFamille }: Props) {
  const L = res.lignes;
  const total = (k: keyof LignePIC) => L.reduce((a, l) => a + (l[k] as number), 0);

  const setAt = <T,>(arr: T[], i: number, v: T) => arr.map((x, j) => (j === i ? v : x));

  const rows: { label: string; unit?: string; cells: (l: LignePIC, i: number) => React.ReactNode; cls?: (l: LignePIC) => string; total?: React.ReactNode; strong?: boolean }[] = [
    {
      label: "Stratégie",
      cells: (_l, i) => (
        <select
          value={fam.strategies[i]}
          title={STRATEGIES.find((s) => s.code === fam.strategies[i])?.label}
          onChange={(e) => majFamille(fam.code, { strategies: setAt(fam.strategies, i, e.target.value as Strategie) }, `${mois[i]} : stratégie ${e.target.value}`)}
          className="w-full bg-transparent text-xs text-center cursor-pointer rounded hover:bg-slate-100"
        >
          {STRATEGIES.map((s) => <option key={s.code} value={s.code}>{s.label.slice(0, 6)}.</option>)}
        </select>
      ),
    },
    {
      label: "Prévisions",
      unit: "u",
      cells: (_l, i) => (
        <NumInput
          value={fam.prevision[i]}
          onChange={(v) => majFamille(fam.code, { prevision: setAt(fam.prevision, i, v) })}
          onCommit={(v) => majFamille(fam.code, {}, `${mois[i]} : prévision = ${v}`)}
        />
      ),
      total: fmt(total("prevision")),
      strong: true,
    },
    {
      label: "Production régulière",
      unit: "u",
      cells: (l, i) =>
        fam.strategies[i] === "MIXTE" ? (
          <NumInput
            value={fam.production_reguliere[i]}
            onChange={(v) => majFamille(fam.code, { production_reguliere: setAt(fam.production_reguliere, i, v) })}
            onCommit={(v) => majFamille(fam.code, {}, `${mois[i]} : production régulière = ${v}`)}
          />
        ) : (
          fmt(l.production_reguliere)
        ),
      cls: (l) => (l.alertes.includes("SURCHARGE") ? ROUGE : ""),
      total: fmt(total("production_reguliere")),
    },
    { label: "Heures sup.", unit: "u", cells: (l) => fmt(l.heures_sup_unites), total: fmt(total("heures_sup_unites")) },
    { label: "Heures sup.", unit: "h", cells: (l) => fmt1(l.heures_sup_h), total: fmt1(total("heures_sup_h")) },
    { label: "Sous-traitance", unit: "u", cells: (l) => fmt(l.sous_traitance), cls: (l) => (l.sous_traitance > 0 ? "text-amber-800" : ""), total: fmt(total("sous_traitance")) },
    { label: "Production totale", unit: "u", cells: (l) => fmt(l.production), total: fmt(total("production")), strong: true },
    {
      label: "Stock fin",
      unit: "u",
      cells: (l) => fmt(l.stock_fin),
      cls: (l) => (l.alertes.includes("RUPTURE") ? ROUGE : l.alertes.includes("STOCK_SECU") ? ORANGE : ""),
      total: <span title="Stock moyen">⌀ {fmt1(res.synthese.stock_moyen)}</span>,
      strong: true,
    },
    { label: "Écart prod. − prév.", unit: "u", cells: (l) => (l.ecart > 0 ? `+${fmt(l.ecart)}` : fmt(l.ecart)), total: fmt(total("ecart")) },
    { label: "Rupture", unit: "u", cells: (l) => fmt(l.rupture), cls: (l) => (l.rupture > 0 ? ROUGE : ""), total: fmt(total("rupture")) },
    {
      label: "Taux de charge",
      unit: "%",
      cells: (l) => pct(l.taux_charge),
      cls: (l) => (l.taux_charge > 100 ? ROUGE : l.taux_charge > 85 ? ORANGE : "text-emerald-800"),
    },
    { label: "Coût du mois", unit: "k€", cells: (l) => keuros(l.cout).replace(" k€", ""), total: keuros(total("cout")), strong: true },
  ];

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs num border-collapse">
          <thead>
            <tr className="text-ink-2">
              <th className="text-left font-medium py-1.5 pr-2 sticky left-0 bg-white min-w-36">Ligne</th>
              {mois.map((m) => <th key={m} className="font-medium px-1 py-1.5 text-right min-w-14">{m}</th>)}
              <th className="font-medium px-2 py-1.5 text-right bg-slate-50">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className="border-t border-slate-100">
                <td className={`py-1 pr-2 sticky left-0 bg-white whitespace-nowrap ${r.strong ? "font-semibold" : ""}`}>
                  {r.label} {r.unit && <span className="text-ink-2 font-normal">({r.unit})</span>}
                </td>
                {L.map((l, i) => (
                  <td key={i} className={`px-1 py-1 text-right ${r.cls?.(l) ?? ""} ${r.strong ? "font-semibold" : ""}`}>
                    {r.cells(l, i)}
                  </td>
                ))}
                <td className="px-2 py-1 text-right bg-slate-50 font-medium whitespace-nowrap">{r.total ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 mt-3 text-[11px] text-ink-2">
        <Legend cls={ROUGE} label="Rouge : rupture, ou charge > 100 % de la capacité" />
        <Legend cls={ORANGE} label="Orange : stock sous le stock de sécurité, ou charge > 85 %" />
        <Legend cls="bg-white border border-slate-300" label="Champs modifiables : prévisions, stratégie, production régulière (mixte)" />
      </div>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block w-3 h-3 rounded-sm ${cls}`} /> {label}
    </span>
  );
}

function NumInput({ value, onChange, onCommit }: { value: number; onChange: (v: number) => void; onCommit: (v: number) => void }) {
  return (
    <input
      type="number"
      min={0}
      value={value}
      onChange={(e) => onChange(Math.max(0, parseInt(e.target.value || "0", 10)))}
      onBlur={(e) => onCommit(parseInt(e.target.value || "0", 10))}
      className="w-full min-w-12 text-right bg-white border border-slate-300 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-brand"
    />
  );
}
