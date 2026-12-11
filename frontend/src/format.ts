const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const fmt = (n: number) => nf0.format(n);
export const fmt1 = (n: number) => nf1.format(n);
export const euros = (n: number) => `${nf0.format(n)} €`;
export const keuros = (n: number) => `${nf1.format(n / 1000)} k€`;
export const meuros = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n / 1e6)} M€`;
export const pct = (n: number) => `${nf1.format(n)} %`;

/** Lit un CSV de prévisions « famille,mois,quantite_prevue » (séparateur , ou ;). */
export function parsePrevisionsCsv(text: string): Record<string, number[]> {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error("Fichier vide");
  const sep = lines[0].includes(";") ? ";" : ",";
  const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
  const iF = head.findIndex((h) => h.startsWith("famille") || h === "code_famille");
  const iM = head.indexOf("mois");
  const iQ = head.findIndex((h) => h.startsWith("quantite") || h.startsWith("prevision"));
  if (iF < 0 || iM < 0 || iQ < 0) throw new Error("Colonnes attendues : famille, mois, quantite_prevue");
  const out: Record<string, number[]> = {};
  for (const l of lines.slice(1)) {
    const c = l.split(sep).map((x) => x.trim());
    const fam = c[iF].toUpperCase();
    const m = parseInt(c[iM], 10);
    const q = Math.round(parseFloat(c[iQ].replace(",", ".")));
    if (!(m >= 1 && m <= 12) || !(q >= 0)) throw new Error(`Ligne invalide : ${l}`);
    (out[fam] ??= Array(12).fill(0))[m - 1] = q;
  }
  return out;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = "﻿" + rows.map((r) => r.map((v) => (typeof v === "number" ? String(v).replace(".", ",") : `"${v}"`)).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
