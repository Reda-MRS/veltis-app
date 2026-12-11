import {
  Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { fmt, fmt1 } from "../format";
import type { LigneGlobale, ResultatFamille } from "../types";
import { COULEUR_FAMILLE } from "../types";

const GRID = "#e5e7eb";
const AXIS = { fontSize: 11, fill: "#666666" };
const CAPA = "#191919";

const tooltipStyle = { fontSize: 12, borderRadius: 6, border: "1px solid #e5e7eb" };

/** Couleur plus claire (pour les HS) : mélange avec du blanc. */
function clair(hex: string, t = 0.45) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function ChargeFamilleChart({ res, mois, couleur }: { res: ResultatFamille; mois: string[]; couleur: string }) {
  const data = res.lignes.map((l, i) => ({
    mois: mois[i],
    "Heures normales": +(l.charge_h - l.heures_sup_h).toFixed(1),
    "Heures sup.": l.heures_sup_h,
    "Capacité régulière": l.capacite_h,
    "Capacité avec HS": l.capacite_max_h,
    taux: l.taux_charge,
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="mois" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={60} unit=" h" />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${fmt1(Number(v))} h`} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Heures normales" stackId="c" fill={couleur} stroke="#fff" strokeWidth={1} />
        <Bar dataKey="Heures sup." stackId="c" fill={clair(couleur)} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
        <Line dataKey="Capacité régulière" stroke={CAPA} strokeWidth={2} strokeDasharray="6 4" dot={false} type="stepAfter" />
        <Line dataKey="Capacité avec HS" stroke="#9ca3af" strokeWidth={2} strokeDasharray="2 3" dot={false} type="stepAfter" />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function StockChart({ res, mois, stockSecu, couleur }: { res: ResultatFamille; mois: string[]; stockSecu: number; couleur: string }) {
  const data = res.lignes.map((l, i) => ({
    mois: mois[i],
    "Prévisions": l.prevision,
    "Production": l.production,
    "Stock fin": l.stock_fin,
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="mois" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={48} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${fmt(Number(v))} u`} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Stock fin" fill={clair(couleur, 0.55)} radius={[4, 4, 0, 0]} />
        <Line dataKey="Prévisions" stroke="#191919" strokeWidth={2} dot={{ r: 3 }} />
        <Line dataKey="Production" stroke={couleur} strokeWidth={2} dot={{ r: 3 }} />
        <ReferenceLine y={stockSecu} stroke="#c2410c" strokeDasharray="4 3" label={{ value: `Stock sécu. ${stockSecu}`, position: "insideTopRight", fontSize: 11, fill: "#9a3412" }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ChargeGlobaleChart({ data, mois, familles }: { data: LigneGlobale[]; mois: string[]; familles: { code: string; libelle: string }[] }) {
  const rows = data.map((d, i) => ({ ...d, mois: mois[i] }));
  return (
    <div>
      <ResponsiveContainer width="100%" height={340}>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="mois" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} unit=" h" />
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [`${fmt1(Number(v))} h`, n]} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {familles.map((f, i) => (
            <Bar key={f.code} dataKey={f.code} name={f.libelle} stackId="g" fill={COULEUR_FAMILLE[f.code]} stroke="#fff" strokeWidth={1}
              radius={i === familles.length - 1 ? [4, 4, 0, 0] : undefined} />
          ))}
          <Line dataKey="capacite_h" name="Capacité régulière" stroke={CAPA} strokeWidth={2} strokeDasharray="6 4" dot={false} type="stepAfter" />
          <Line dataKey="capacite_max_h" name="Capacité avec HS" stroke="#9ca3af" strokeWidth={2} strokeDasharray="2 3" dot={false} type="stepAfter" />
        </ComposedChart>
      </ResponsiveContainer>
      <table className="w-full text-xs num mt-3">
        <thead>
          <tr className="text-ink-2">
            <th className="text-left font-medium py-1">Taux de charge ligne</th>
            {mois.map((m) => <th key={m} className="font-medium text-right px-1">{m}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-slate-100">
            <td className="py-1">Charge / capacité régulière</td>
            {data.map((d) => (
              <td key={d.mois} className={`text-right px-1 ${d.taux_charge > 100 ? "bg-red-100 text-red-900" : d.taux_charge > 85 ? "bg-amber-100 text-amber-900" : "text-emerald-800"}`}>
                {fmt1(d.taux_charge)} %
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
