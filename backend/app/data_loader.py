"""Chargement des CSV du Sprint 1 et calcul des paramètres agrégés par famille.

Les CSV sont embarqués dans ``backend/data`` (lecture seule) : l'API est sans
état et peut tourner en fonction serverless (Vercel) sans base de données.
Le résultat est mis en cache en mémoire (``lru_cache``) : les CSV ne sont lus
qu'une fois par instance.
"""
from __future__ import annotations

import math
from functools import lru_cache
from pathlib import Path

import pandas as pd

from .config import MOIS_LIBELLES, PARAMETRES_GLOBAUX, PRIX_VENTE_TTC

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


@lru_cache(maxsize=1)
def load_tables() -> dict[str, pd.DataFrame]:
    """Lit les 12 CSV du contrat commun (8 de generate_data.py + 4 de generate_parametres.py)."""
    names = ["articles", "nomenclatures", "postes", "gammes", "stocks",
             "previsions_familles", "previsions_produits", "commandes_fermes",
             "familles", "taux_derivation", "calendrier", "parametres_lotissement"]
    return {n: pd.read_csv(DATA_DIR / f"{n}.csv") for n in names}


def capacite_ligne_h_mois(globaux: dict) -> float:
    """Capacité disponible de la ligne en heures par mois (CDC 8.4).

    Capacité = Σ capacité_normale_poste (h/semaine) × semaines_par_mois × (1 − taux_aléas)
    """
    postes = load_tables()["postes"]
    return float(postes["capacite_normale_h_semaine"].sum()) * globaux["semaines_par_mois"] * (1 - globaux["taux_aleas"])


@lru_cache(maxsize=1)
def _famille_base() -> dict[str, dict]:
    """Agrège, pour chaque famille, les données produit pondérées par le taux de dérivation.

    - stock_initial  = Σ stock initial des produits finis de la famille
    - stock_securite = Σ stock de sécurité des produits finis
    - cout_unitaire  = Σ taux_dérivation × coût unitaire du produit (EUR)
    - temps_unitaire_h = Σ taux × Σ temps de gamme du produit / 60 (heures de ligne par vélo)
    - cout_horaire   = coût moyen d'une heure de ligne, pondéré par les temps de gamme
    - prix_vente_ttc = Σ taux × prix de vente TTC du produit
    """
    t = load_tables()
    art = t["articles"].set_index("code_article")
    stocks = t["stocks"].groupby("code_article")["stock_initial"].sum()
    gam = t["gammes"].merge(t["postes"], on="code_poste")
    gam["cout_min"] = gam["temps_unitaire_min"] * gam["cout_horaire"] / 60
    temps_pf = gam.groupby("code_article")["temps_unitaire_min"].sum()
    cout_mo_pf = gam.groupby("code_article")["cout_min"].sum()
    prev = t["previsions_familles"]

    out: dict[str, dict] = {}
    for _, fam in t["familles"].iterrows():
        code = fam["code_famille"]
        td = t["taux_derivation"][t["taux_derivation"]["code_famille"] == code]
        produits = []
        cu = temps = cout_mo = prix = 0.0
        si = ss = 0
        for _, row in td.iterrows():
            a, taux = row["code_article"], float(row["taux"])
            cu += taux * float(art.loc[a, "cout_unitaire"])
            temps += taux * float(temps_pf[a])
            cout_mo += taux * float(cout_mo_pf[a])
            prix += taux * PRIX_VENTE_TTC[a]
            si += int(stocks.get(a, 0))
            ss += int(art.loc[a, "stock_securite"])
            produits.append({"code_article": a, "designation": art.loc[a, "designation"], "taux": taux})
        prevision = (prev[prev["famille"] == code].sort_values("mois")["quantite_prevue"].astype(int).tolist())
        out[code] = {
            "code": code,
            "libelle": fam["libelle"],
            "produits": produits,
            "prevision": prevision,
            "stock_initial": si,
            "stock_securite": ss,
            "cout_unitaire": round(cu, 2),
            "temps_unitaire_h": round(temps / 60, 4),
            "cout_horaire": round(cout_mo / temps * 60, 2),
            "prix_vente_ttc": round(prix, 2),
            "heures_annuelles": sum(prevision) * temps / 60,
        }
    return out


def parametres_famille_defaut(globaux: dict | None = None) -> dict[str, dict]:
    """Paramètres PIC par défaut de chaque famille (tous modifiables dans l'interface).

    - part_capacite : part de la capacité de la ligne réservée à la famille, au prorata
      des heures de ligne demandées sur l'année (la ligne est partagée par les 3 familles).
    - cout_st (EUR/u)           = coef_sous_traitance × cout_unitaire
    - cout_possession (EUR/u/mois) = cout_unitaire × taux_possession_annuel / 12
    - cout_rupture (EUR/u)      = (prix_HT − cout_unitaire) + penalite × prix_HT
    - production_reguliere (mixte) : moyenne mensuelle des prévisions, arrondie à la dizaine
    """
    g = {**PARAMETRES_GLOBAUX, **(globaux or {})}
    base = _famille_base()
    total_h = sum(f["heures_annuelles"] for f in base.values())
    out = {}
    for code, f in base.items():
        prix_ht = f["prix_vente_ttc"] / (1 + g["taux_tva"])
        cu = f["cout_unitaire"]
        moyenne = sum(f["prevision"]) / 12
        out[code] = {
            **{k: v for k, v in f.items() if k != "heures_annuelles"},
            "part_capacite": round(f["heures_annuelles"] / total_h, 4),
            "cout_st": round(g["coef_sous_traitance"] * cu, 2),
            "cout_possession": round(cu * g["taux_possession_annuel"] / 12, 2),
            "cout_rupture": round(max(0.0, prix_ht - cu) + g["penalite_rupture"] * prix_ht, 2),
            "strategies": ["MIXTE"] * 12,
            "production_reguliere": [int(round(moyenne / 10.0) * 10)] * 12,
            "part_hs": 1.0,
        }
    return out


def defaults_payload() -> dict:
    """Tout ce dont le front a besoin pour initialiser l'écran PIC."""
    g = dict(PARAMETRES_GLOBAUX)
    return {
        "mois": MOIS_LIBELLES,
        "annee": 2027,
        "globaux": g,
        "capacite_ligne_h_mois": round(capacite_ligne_h_mois(g), 1),
        "postes": load_tables()["postes"].to_dict(orient="records"),
        "familles": list(parametres_famille_defaut(g).values()),
    }


def ceil_int(x: float) -> int:
    """Arrondi à l'entier supérieur, robuste aux erreurs de virgule flottante."""
    return int(math.ceil(round(x, 6)))
