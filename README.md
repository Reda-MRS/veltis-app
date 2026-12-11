# VELTIS – Jeu de planification de la production (webapp)

Application web du projet VELTIS (Master E-Logistique) : hiérarchie **PIC → PDP → MRP → CRP**
pour un fabricant fictif de vélos à assistance électrique.

**État : Sprint 2-3, module PIC terminé.** Les modules PDP, MRP, CRP et le tableau de bord KPI
sont prévus dans l'architecture (menu grisé) et seront ajoutés aux sprints suivants.

## Ce que fait le module PIC (CDC 5.1.2)

- Prévisions de vente par famille sur 12 mois : chargées depuis `previsions_familles.csv`,
  modifiables dans le tableau, ou importées depuis un CSV (`famille,mois,quantite_prevue`).
- Choix de la stratégie **par famille et par mois** : synchronisation, lissage ou mixte.
  En mixte, le joueur fixe la production régulière et la part du déficit couverte par heures
  supplémentaires (le reste part en sous-traitance).
- Calcul mensuel : production régulière, heures sup. (unités et heures), sous-traitance,
  production totale, stock de fin, écart, rupture, taux de charge et coût (formules 8.1).
- Tableau PIC classique (mois en colonnes), code couleur vert / orange / rouge (CDC 11).
- Graphiques : charge/capacité par famille, prévisions/production/stock, et charge globale de la ligne
  (3 familles empilées vs capacité).
- En plus : comparaison des 3 stratégies, suggestion automatique d'un plan (production régulière
  qui minimise le coût), export CSV du PIC, journal horodaté des décisions, paramètres modifiables.

## Architecture

```
veltis-app/
├── api/index.py            point d'entrée Vercel (expose l'app FastAPI)
├── backend/
│   ├── app/
│   │   ├── main.py         routes FastAPI (/api/...)
│   │   ├── pic.py          calcul du PIC : fonctions pures, docstrings avec les formules
│   │   ├── data_loader.py  lecture des CSV + agrégation produit → famille
│   │   └── config.py       hypothèses par défaut (coûts, aléas, HS...)
│   ├── data/               les 12 CSV du Sprint 1 (lecture seule)
│   └── tests/test_pic.py   tests sur des cas calculables à la main
├── frontend/               React 19 + Vite + TypeScript + Tailwind + Recharts
│   └── src/
│       ├── App.tsx         mise en page ERP (menu latéral, fil d'Ariane, rôle métier)
│       ├── pages/          PicPage, DonneesPage, JournalPage
│       └── components/     PicTable, Charts, Kpis, StrategyCompare
├── docs/HYPOTHESES_PIC.md  hypothèses et formules du module PIC
├── requirements.txt        dépendances Python de production
└── vercel.json             build du front + fonction Python
```

**Choix pour Vercel : une API sans état.** Sur Vercel, FastAPI tourne en fonction serverless :
pas de disque persistant, donc SQLite ne peut pas y être conservé. On a donc choisi :

- les **CSV embarqués** dans `backend/data` (lus une fois puis gardés en mémoire) ;
- un **calcul sans état** : le navigateur garde le scénario du joueur (dans `localStorage`)
  et envoie toutes les entrées à chaque recalcul ; l'API renvoie les résultats ;
- le calcul est en Python pur (fonctions pures), ce qui le rend testable et rapide
  (moins de 1 ms pour 3 familles × 12 mois, bien en dessous des 5 s du CDC).

Si plus tard il faut partager des scénarios entre joueurs (classement des équipes, CDC 5.3),
on pourra ajouter une base hébergée (par exemple Postgres via Neon ou Supabase) sans toucher au calcul.

## Connexion

L'application s'ouvre sur un écran de connexion (identifiant + mot de passe). Toutes les routes
`/api/pic/...` exigent un jeton obtenu à la connexion (valable 12 h).

- **En local** : sans configuration, le compte de démonstration est `demo` / `demo`.
- **Sur Vercel** : les comptes sont définis dans les variables d'environnement du projet
  (*Settings → Environment Variables*), jamais dans le code, puisque le dépôt est public :
  - `APP_USERS` = `identifiant:motdepasse`, plusieurs comptes séparés par `;`
    (exemple : `reda:xxxx;prof:yyyy`) ;
  - `APP_SECRET` = une longue chaîne aléatoire qui sert à signer les jetons.
  Sans `APP_USERS`, personne ne peut se connecter au site en ligne. Après un changement, redéployer.

## Installation (poste de l'enseignant)

Prérequis : **Python 3.10+** et **Node.js 20+**.

```bash
# 1. Back-end
python -m venv .venv
source .venv/bin/activate              # Windows : .venv\Scripts\activate
pip install -r backend/requirements-dev.txt

# 2. Front-end
cd frontend
npm install
cd ..
```

## Lancement en local

Deux terminaux, depuis la racine `veltis-app/` :

```bash
# Terminal 1 : API sur http://127.0.0.1:8000  (documentation : /api/docs)
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2 : interface sur http://localhost:5173
cd frontend
npm run dev
```

Ouvrir http://localhost:5173 et se connecter avec `demo` / `demo`. Vite redirige les appels `/api` vers l'API.

## Tests

```bash
pytest backend/tests -v
```

Les tests vérifient les formules 8.1 sur un cas simple calculable à la main (4 mois,
prévisions 100/200/300/100) pour chaque stratégie, ainsi que le temps de recalcul (< 5 s).
Le détail des calculs attendus est en commentaire dans `backend/tests/test_pic.py`
(utilisable en annexe du rapport).

## Déploiement sur Vercel

1. Pousser le dossier `veltis-app/` sur un dépôt GitHub.
2. Sur vercel.com : *Add New Project* → importer le dépôt → laisser les réglages par défaut
   (tout est dans `vercel.json`) → *Deploy*.
3. Vercel construit le front (`frontend/dist`) et crée la fonction Python `api/index.py`
   avec les dépendances de `requirements.txt`.

Vérification : `https://<votre-projet>.vercel.app/api/health` doit renvoyer `{"status":"ok"}`.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/health` | état de l'API |
| POST | `/api/auth/login` | connexion, renvoie un jeton |
| GET | `/api/auth/me` | utilisateur connecté |
| GET | `/api/pic/defaults` | données de base et paramètres par défaut |
| POST | `/api/pic/calculer` | calcule le PIC |
| POST | `/api/pic/comparer` | compare les 3 stratégies appliquées aux 12 mois |
| POST | `/api/pic/suggerer` | production régulière (mixte) qui minimise le coût |

Documentation interactive : `/api/docs`.

## Données

Toutes les données sont fictives (jeu du Sprint 1, `generate_data.py`, graine 42).
Les paramètres ajoutés pour le PIC sont listés et justifiés dans `docs/HYPOTHESES_PIC.md`.
