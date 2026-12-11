import { useCallback, useEffect, useRef, useState } from "react";
import { api, auth, DECONNEXION } from "./api";
import type { Decision, Defaults, ResultatPIC, Scenario } from "./types";
import PicPage from "./pages/PicPage";
import DonneesPage from "./pages/DonneesPage";
import JournalPage from "./pages/JournalPage";
import LoginPage from "./pages/LoginPage";

type Page = "donnees" | "pic" | "pdp" | "mrp" | "crp" | "kpi" | "journal";

const NAV: { id: Page; label: string; role: string; sprint?: string }[] = [
  { id: "donnees", label: "Données de base", role: "Administrateur des données" },
  { id: "pic", label: "PIC", role: "Demand Planner (APS – S&OP)" },
  { id: "pdp", label: "PDP", role: "PDP Manager", sprint: "S4-5" },
  { id: "mrp", label: "MRP", role: "Gestionnaire des approvisionnements", sprint: "S6-7" },
  { id: "crp", label: "CRP", role: "Responsable d'atelier", sprint: "S8" },
  { id: "kpi", label: "Tableau de bord", role: "Direction / Contrôle de gestion", sprint: "S8" },
  { id: "journal", label: "Journal des décisions", role: "Traçabilité" },
];

const STORAGE = "veltis.scenario.v1";
const STORAGE_LOG = "veltis.journal.v1";

export default function App() {
  const [utilisateur, setUtilisateur] = useState<string | null>(() => (auth.jeton() ? auth.utilisateur() : null));

  useEffect(() => {
    const out = () => setUtilisateur(null);
    window.addEventListener(DECONNEXION, out);
    return () => window.removeEventListener(DECONNEXION, out);
  }, []);

  if (!utilisateur) return <LoginPage onLogin={setUtilisateur} />;
  return <Shell utilisateur={utilisateur} deconnecter={() => { auth.effacer(); setUtilisateur(null); }} />;
}

function Shell({ utilisateur, deconnecter }: { utilisateur: string; deconnecter: () => void }) {
  const [page, setPage] = useState<Page>(() => (location.hash.slice(1) as Page) || "pic");
  const [defaults, setDefaults] = useState<Defaults | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [resultat, setResultat] = useState<ResultatPIC | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [calcul, setCalcul] = useState(false);
  const [auto, setAuto] = useState(true);
  const [journal, setJournal] = useState<Decision[]>(() => JSON.parse(localStorage.getItem(STORAGE_LOG) ?? "[]"));
  const seq = useRef(0);

  useEffect(() => {
    location.hash = page;
  }, [page]);

  // Chargement initial : paramètres par défaut depuis l'API, scénario sauvegardé s'il existe.
  useEffect(() => {
    api
      .defaults()
      .then((d) => {
        setDefaults(d);
        const saved = localStorage.getItem(STORAGE);
        setScenario(saved ? (JSON.parse(saved) as Scenario) : { globaux: d.globaux, familles: d.familles });
      })
      .catch((e) => setErreur(`API injoignable : ${e.message}`));
  }, []);

  const recalculer = useCallback(async (s: Scenario) => {
    const id = ++seq.current;
    setCalcul(true);
    try {
      const r = await api.calculer(s);
      if (id === seq.current) {
        setResultat(r);
        setErreur(null);
      }
    } catch (e) {
      if (id === seq.current) setErreur((e as Error).message);
    } finally {
      if (id === seq.current) setCalcul(false);
    }
  }, []);

  // Sauvegarde locale + recalcul automatique (anti-rebond 250 ms).
  useEffect(() => {
    if (!scenario) return;
    localStorage.setItem(STORAGE, JSON.stringify(scenario));
    if (!auto && resultat) return;
    const t = setTimeout(() => recalculer(scenario), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, auto, recalculer]);

  const decider = useCallback((famille: string, description: string) => {
    setJournal((j) => {
      const next = [{ horodatage: new Date().toISOString(), famille, description }, ...j].slice(0, 500);
      localStorage.setItem(STORAGE_LOG, JSON.stringify(next));
      return next;
    });
  }, []);

  const reinitialiser = () => {
    if (!defaults) return;
    setScenario({ globaux: defaults.globaux, familles: defaults.familles });
    decider("TOUTES", "Réinitialisation du scénario aux valeurs par défaut");
  };

  const current = NAV.find((n) => n.id === page)!;

  return (
    <div className="flex h-full">
      <aside className="w-60 shrink-0 bg-brand text-slate-100 flex flex-col">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <img src="/favicon.svg" className="w-8 h-8" alt="" />
            <div>
              <div className="font-semibold tracking-wide">VELTIS</div>
              <div className="text-xs text-slate-300">Planification VAE</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 py-3">
          {NAV.map((n) => {
            const disabled = !!n.sprint;
            return (
              <button
                key={n.id}
                disabled={disabled}
                onClick={() => setPage(n.id)}
                className={`w-full text-left px-5 py-2.5 text-sm flex items-center justify-between transition ${
                  page === n.id ? "bg-white/15 font-medium" : disabled ? "text-slate-400 cursor-not-allowed" : "hover:bg-white/10"
                }`}
              >
                <span>{n.label}</span>
                {n.sprint && <span className="text-[10px] rounded bg-white/10 px-1.5 py-0.5">{n.sprint}</span>}
              </button>
            );
          })}
        </nav>
        <div className="px-5 py-4 text-[11px] text-slate-400 border-t border-white/10">
          Chaîne PIC → PDP → MRP → CRP
          <br />
          Données fictives – projet pédagogique
        </div>
      </aside>

      <main className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-ink-2">
              VELTIS SAS › {current.label}
            </div>
            <div className="text-sm text-ink-2">
              Rôle : <span className="text-ink font-medium">{current.role}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5 text-ink-2">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              Recalcul auto
            </label>
            <button
              onClick={() => scenario && recalculer(scenario)}
              className="rounded-md bg-brand text-white px-3 py-1.5 hover:bg-brand/90 disabled:opacity-50"
              disabled={!scenario || calcul}
            >
              {calcul ? "Calcul…" : "Recalculer la chaîne"}
            </button>
            {resultat && (
              <span className="text-xs text-ink-2 num" title="Temps de calcul côté serveur">
                {resultat.duree_calcul_ms} ms
              </span>
            )}
            <button onClick={reinitialiser} className="text-xs text-ink-2 underline hover:text-ink">
              Réinitialiser
            </button>
            <span className="pl-3 ml-1 border-l border-slate-200 text-xs text-ink-2">
              {utilisateur} ·{" "}
              <button onClick={deconnecter} className="underline hover:text-ink">Déconnexion</button>
            </span>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          {erreur && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              ⚠ {erreur}
            </div>
          )}
          {!scenario || !defaults ? (
            !erreur && <div className="text-ink-2">Chargement…</div>
          ) : page === "pic" ? (
            <PicPage
              defaults={defaults}
              scenario={scenario}
              setScenario={setScenario}
              resultat={resultat}
              decider={decider}
            />
          ) : page === "donnees" ? (
            <DonneesPage defaults={defaults} scenario={scenario} setScenario={setScenario} decider={decider} resultat={resultat} />
          ) : page === "journal" ? (
            <JournalPage journal={journal} vider={() => { setJournal([]); localStorage.removeItem(STORAGE_LOG); }} />
          ) : null}
        </div>
      </main>
    </div>
  );
}
