import type { Decision } from "../types";

export default function JournalPage({ journal, vider }: { journal: Decision[]; vider: () => void }) {
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-xl font-semibold">Journal des décisions</h1>
          <p className="text-sm text-ink-2">Chaque décision du joueur est horodatée (CDC 5.1.6 et 11, traçabilité). Conservé dans ce navigateur.</p>
        </div>
        {journal.length > 0 && <button onClick={vider} className="text-sm text-ink-2 underline">Vider le journal</button>}
      </div>
      <div className="bg-white rounded-lg border border-slate-200">
        {journal.length === 0 ? (
          <div className="p-6 text-sm text-ink-2">Aucune décision pour l'instant.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-ink-2 border-b border-slate-200">
                <th className="text-left font-medium px-4 py-2">Date et heure</th>
                <th className="text-left font-medium">Niveau</th>
                <th className="text-left font-medium">Famille</th>
                <th className="text-left font-medium">Décision</th>
              </tr>
            </thead>
            <tbody>
              {journal.map((d, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-4 py-1.5 whitespace-nowrap num text-ink-2">{new Date(d.horodatage).toLocaleString("fr-FR")}</td>
                  <td>PIC</td>
                  <td>{d.famille}</td>
                  <td>{d.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
