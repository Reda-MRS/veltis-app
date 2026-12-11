"""Module PIC — Plan Industriel et Commercial (CDC 5.1.2 et formules 8.1).

Fonctions PURES : entrées -> sorties, sans effet de bord (recommandation du CDC,
section 15). Le calcul porte sur une famille et 12 mois ; ``calculer_pic`` boucle
sur les familles et ajoute la vue globale de la ligne.

Notations (par famille, mois t = 1..12) :
    Prev(t)   prévision de vente (unités)
    Reg(t)    production régulière, en heures normales (unités)
    HS(t)     production en heures supplémentaires (unités) ; HS_h(t) = HS(t) × temps_unitaire_h
    ST(t)     production sous-traitée (unités)
    Prod(t)   = Reg(t) + HS(t) + ST(t)
    Dispo(t)  = Stock_fin(t−1) + Prod(t)                  (stock disponible pour vendre)
    Rupture(t)= max(0, Prev(t) − Dispo(t))                (ventes non servies)
    Stock_fin(t) = Stock_fin(t−1) + Prod(t) − Prev(t)     (CDC 8.1), borné à 0 :
                 hypothèse de ventes perdues, la rupture est comptée à part.

Capacités (par famille, en unités par mois) :
    Cap_reg = part_capacite × Capacité_ligne_h_mois / temps_unitaire_h
    Cap_HS  = taux_hs_max × Cap_reg        (CDC 7.2 d : HS ≤ 20 % de la capacité normale)
    Capacité_ligne_h_mois = Σ capacité postes (h/sem) × semaines_par_mois × (1 − taux_aléas)   (CDC 8.4)
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .data_loader import ceil_int

STRATEGIES = ("SYNCHRO", "LISSAGE", "MIXTE")


@dataclass
class FamilleInput:
    """Entrées du PIC pour une famille (toutes modifiables par le joueur)."""
    code: str
    prevision: list[int]
    strategies: list[str]
    production_reguliere: list[int]       # utilisé par la stratégie MIXTE
    part_hs: float                        # part du déficit couverte par HS (0..1), le reste en ST
    stock_initial: int
    stock_securite: int
    cout_unitaire: float                  # EUR / unité produite en interne
    cout_horaire: float                   # EUR / heure de ligne
    temps_unitaire_h: float               # heures de ligne par unité
    cout_st: float                        # EUR / unité sous-traitée
    cout_possession: float                # EUR / unité en stock / mois
    cout_rupture: float                   # EUR / unité non livrée
    part_capacite: float                  # part de la ligne allouée à la famille (0..1)
    libelle: str = ""


@dataclass
class Globaux:
    capacite_ligne_h_mois: float
    taux_hs_max: float = 0.20
    majoration_hs: float = 1.25
    inclure_matiere_hs: bool = False


@dataclass
class LignePIC:
    mois: int
    strategie: str
    prevision: int
    production_reguliere: int
    heures_sup_unites: int
    heures_sup_h: float
    sous_traitance: int
    production: int
    stock_disponible: int
    stock_fin: int
    rupture: int
    ecart: int                            # Prod(t) − Prev(t)
    cout_production: float
    cout_hs: float
    cout_st: float
    cout_possession: float
    cout_rupture: float
    cout: float
    charge_h: float                       # charge interne = (Reg + HS) × temps_unitaire_h
    capacite_h: float                     # capacité régulière allouée (h)
    capacite_max_h: float                 # capacité régulière + HS (h)
    taux_charge: float                    # charge_h / capacite_h × 100
    alertes: list[str] = field(default_factory=list)


def capacites_unites(f: FamilleInput, g: Globaux) -> tuple[int, int]:
    """Capacité régulière et capacité HS de la famille, en unités par mois (arrondi inférieur)."""
    cap_reg_h = f.part_capacite * g.capacite_ligne_h_mois
    cap_reg = int(cap_reg_h / f.temps_unitaire_h) if f.temps_unitaire_h > 0 else 0
    return cap_reg, int(g.taux_hs_max * cap_reg)


def production_lissee(prevision: list[int], stock_initial: int, stock_securite: int) -> int:
    """Stratégie de LISSAGE (CDC 8.1).

    Production(t) = constante = [Σ Prévision(t) sur 12 mois + Stock_sécurité_fin_horizon − Stock_initial] / 12
    arrondie à l'unité supérieure (et jamais négative).
    """
    n = len(prevision)
    return max(0, ceil_int((sum(prevision) + stock_securite - stock_initial) / n))


def repartir_capacite(production: int, cap_reg: int, cap_hs: int) -> tuple[int, int, int]:
    """Découpe une production imposée (synchro ou lissage) en Reg / HS / ST.

    Reg = min(Prod, Cap_reg) ; HS = min(Prod − Reg, Cap_HS) ; ST = le reste.
    On remplit d'abord les heures normales, puis les HS (moins chères), puis la sous-traitance.
    """
    reg = min(production, cap_reg)
    hs = min(production - reg, cap_hs)
    return reg, hs, production - reg - hs


def calculer_famille(f: FamilleInput, g: Globaux) -> dict:
    """Calcule le PIC d'une famille sur l'horizon (12 mois).

    Règles par stratégie (choisie mois par mois) :
      - SYNCHRO : Prod(t) = Prev(t), découpée en Reg/HS/ST selon la capacité.
      - LISSAGE : Prod(t) = constante de lissage (voir ``production_lissee``), découpée de même.
      - MIXTE   : Reg(t) = production régulière fixée par le joueur ;
                  Déficit(t) = max(0, Stock_sécurité − (Stock_fin(t−1) + Reg(t) − Prev(t))) ;
                  HS(t) = min(arrondi(part_hs × Déficit), Cap_HS) ; ST(t) = Déficit − HS(t).
                  Ainsi Stock_fin(t) ≥ Stock_sécurité ; si Reg > Prev, le surplus alimente le stock.

    Coût mensuel (CDC 8.1) :
      Coût(t) = Reg(t) × Coût_unitaire
              + HS_h(t) × Coût_horaire × majoration_hs     (+ HS(t) × Coût_matière si inclure_matiere_hs,
                                                              Coût_matière = Coût_unitaire − temps_unitaire_h × Coût_horaire)
              + ST(t) × Coût_ST
              + Stock_fin(t) × Coût_possession_mensuel
              + max(0, Prev(t) − Dispo(t)) × Coût_rupture
    """
    n = len(f.prevision)
    cap_reg, cap_hs = capacites_unites(f, g)
    lissage = production_lissee(f.prevision, f.stock_initial, f.stock_securite)
    cap_h = cap_reg * f.temps_unitaire_h
    cap_max_h = (cap_reg + cap_hs) * f.temps_unitaire_h

    cout_matiere = max(0.0, f.cout_unitaire - f.temps_unitaire_h * f.cout_horaire)
    stock = f.stock_initial
    lignes: list[LignePIC] = []
    for t in range(n):
        prev = int(f.prevision[t])
        strat = f.strategies[t] if t < len(f.strategies) else "MIXTE"
        if strat == "SYNCHRO":
            reg, hs, st = repartir_capacite(prev, cap_reg, cap_hs)
        elif strat == "LISSAGE":
            reg, hs, st = repartir_capacite(lissage, cap_reg, cap_hs)
        else:  # MIXTE
            reg = max(0, int(f.production_reguliere[t]))
            deficit = max(0, f.stock_securite - (stock + reg - prev))
            hs = min(int(round(f.part_hs * deficit)), cap_hs)
            st = deficit - hs
        prod = reg + hs + st
        dispo = stock + prod
        rupture = max(0, prev - dispo)
        stock_fin = max(0, dispo - prev)
        hs_h = hs * f.temps_unitaire_h

        c_prod = reg * f.cout_unitaire
        c_hs = hs_h * f.cout_horaire * g.majoration_hs + (hs * cout_matiere if g.inclure_matiere_hs else 0.0)
        c_st = st * f.cout_st
        c_pos = stock_fin * f.cout_possession
        c_rup = rupture * f.cout_rupture
        charge_h = (reg + hs) * f.temps_unitaire_h
        taux = charge_h / cap_h * 100 if cap_h > 0 else 0.0

        alertes = []
        if rupture > 0:
            alertes.append("RUPTURE")
        elif stock_fin < f.stock_securite:
            alertes.append("STOCK_SECU")
        if reg > cap_reg:
            alertes.append("SURCHARGE")
        elif taux > 85:
            alertes.append("TENSION")
        if st > 0:
            alertes.append("SOUS_TRAITANCE")

        lignes.append(LignePIC(
            mois=t + 1, strategie=strat, prevision=prev, production_reguliere=reg,
            heures_sup_unites=hs, heures_sup_h=round(hs_h, 1), sous_traitance=st, production=prod,
            stock_disponible=dispo, stock_fin=stock_fin, rupture=rupture, ecart=prod - prev,
            cout_production=round(c_prod, 2), cout_hs=round(c_hs, 2), cout_st=round(c_st, 2),
            cout_possession=round(c_pos, 2), cout_rupture=round(c_rup, 2),
            cout=round(c_prod + c_hs + c_st + c_pos + c_rup, 2),
            charge_h=round(charge_h, 1), capacite_h=round(cap_h, 1), capacite_max_h=round(cap_max_h, 1),
            taux_charge=round(taux, 1), alertes=alertes,
        ))
        stock = stock_fin

    total_prev = sum(l.prevision for l in lignes)
    total_rup = sum(l.rupture for l in lignes)
    synthese = {
        "cout_total": round(sum(l.cout for l in lignes), 2),
        "cout_production": round(sum(l.cout_production for l in lignes), 2),
        "cout_hs": round(sum(l.cout_hs for l in lignes), 2),
        "cout_st": round(sum(l.cout_st for l in lignes), 2),
        "cout_possession": round(sum(l.cout_possession for l in lignes), 2),
        "cout_rupture": round(sum(l.cout_rupture for l in lignes), 2),
        "prevision_totale": total_prev,
        "production_totale": sum(l.production for l in lignes),
        "heures_sup_h": round(sum(l.heures_sup_h for l in lignes), 1),
        "sous_traitance": sum(l.sous_traitance for l in lignes),
        "rupture_totale": total_rup,
        "taux_service": round((1 - total_rup / total_prev) * 100, 2) if total_prev else 100.0,
        "stock_moyen": round(sum(l.stock_fin for l in lignes) / n, 1),
        "mois_surcharge": sum("SURCHARGE" in l.alertes for l in lignes),
        "mois_sous_stock_secu": sum(("STOCK_SECU" in l.alertes) or ("RUPTURE" in l.alertes) for l in lignes),
    }
    return {
        "code": f.code,
        "libelle": f.libelle,
        "capacite_reguliere_unites": cap_reg,
        "capacite_hs_unites": cap_hs,
        "production_lissee": lissage,
        "lignes": [l.__dict__ for l in lignes],
        "synthese": synthese,
    }


def vue_globale(resultats: list[dict], g: Globaux) -> list[dict]:
    """Charge totale de la ligne (toutes familles) comparée à la capacité de la ligne, par mois."""
    n = len(resultats[0]["lignes"]) if resultats else 0
    out = []
    for t in range(n):
        row = {"mois": t + 1, "capacite_h": round(g.capacite_ligne_h_mois, 1),
               "capacite_max_h": round(g.capacite_ligne_h_mois * (1 + g.taux_hs_max), 1)}
        total = 0.0
        for r in resultats:
            row[r["code"]] = r["lignes"][t]["charge_h"]
            total += r["lignes"][t]["charge_h"]
        row["charge_h"] = round(total, 1)
        row["taux_charge"] = round(total / g.capacite_ligne_h_mois * 100, 1) if g.capacite_ligne_h_mois else 0.0
        out.append(row)
    return out


def calculer_pic(familles: list[FamilleInput], g: Globaux) -> dict:
    """PIC complet : une entrée par famille + vue globale de la ligne + synthèse entreprise."""
    res = [calculer_famille(f, g) for f in familles]
    syn = [r["synthese"] for r in res]
    prev = sum(s["prevision_totale"] for s in syn)
    rup = sum(s["rupture_totale"] for s in syn)
    return {
        "familles": res,
        "globale": vue_globale(res, g),
        "synthese": {
            "cout_total": round(sum(s["cout_total"] for s in syn), 2),
            "heures_sup_h": round(sum(s["heures_sup_h"] for s in syn), 1),
            "sous_traitance": sum(s["sous_traitance"] for s in syn),
            "rupture_totale": rup,
            "taux_service": round((1 - rup / prev) * 100, 2) if prev else 100.0,
            "stock_moyen": round(sum(s["stock_moyen"] for s in syn), 1),
        },
    }


def comparer_strategies(familles: list[FamilleInput], g: Globaux) -> list[dict]:
    """Coût et indicateurs de chaque famille si la même stratégie était appliquée aux 12 mois."""
    out = []
    for f in familles:
        row = {"code": f.code, "libelle": f.libelle}
        for s in STRATEGIES:
            f2 = FamilleInput(**{**f.__dict__, "strategies": [s] * len(f.prevision)})
            row[s] = calculer_famille(f2, g)["synthese"]
        out.append(row)
    return out


def suggerer_production_reguliere(f: FamilleInput, g: Globaux, pas: int = 5) -> dict:
    """Heuristique simple (CDC 5.3, « suggestion automatique d'un plan ») :
    teste toutes les productions régulières constantes de 0 à Cap_reg (par pas de ``pas``)
    en stratégie MIXTE sur les 12 mois et retient celle qui minimise le coût total.
    """
    cap_reg, _ = capacites_unites(f, g)
    best = None
    for pr in range(0, cap_reg + 1, pas):
        f2 = FamilleInput(**{**f.__dict__, "strategies": ["MIXTE"] * len(f.prevision),
                             "production_reguliere": [pr] * len(f.prevision)})
        syn = calculer_famille(f2, g)["synthese"]
        if best is None or syn["cout_total"] < best["synthese"]["cout_total"]:
            best = {"code": f.code, "production_reguliere": pr, "synthese": syn}
    return best
