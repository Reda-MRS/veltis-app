import { useState } from "react";
import { api, auth } from "../api";

export default function LoginPage({ onLogin }: { onLogin: (utilisateur: string) => void }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await api.login(identifiant.trim(), motDePasse);
      auth.enregistrer(r.jeton, r.utilisateur);
      onLogin(r.utilisateur);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="min-h-full flex items-center justify-center bg-brand px-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-xl shadow-xl p-8 space-y-5">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" className="w-10 h-10" alt="" />
          <div>
            <div className="font-semibold text-lg tracking-wide">VELTIS</div>
            <div className="text-xs text-ink-2">Planification de la production – PIC → PDP → MRP → CRP</div>
          </div>
        </div>
        <div className="space-y-3">
          <label className="block">
            <span className="block text-xs font-medium text-ink-2 mb-1">Identifiant</span>
            <input
              autoFocus autoComplete="username" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-ink-2 mb-1">Mot de passe</span>
            <input
              type="password" autoComplete="current-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
            />
          </label>
        </div>
        {erreur && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{erreur}</div>}
        <button
          type="submit" disabled={envoi || !identifiant || !motDePasse}
          className="w-full rounded-md bg-brand text-white py-2 text-sm font-medium hover:bg-brand/90 disabled:opacity-50"
        >
          {envoi ? "Connexion…" : "Se connecter"}
        </button>
        <p className="text-[11px] text-ink-2 text-center">Projet pédagogique – données fictives</p>
      </form>
    </div>
  );
}
