"""Tests du module PIC sur des cas calculables à la main (CDC section 11, « Qualité et fiabilité »).

Cas simple utilisé partout : 4 mois, prévisions 100 / 200 / 300 / 100,
stock initial 50, stock de sécurité 20, capacité régulière 200 u/mois, HS max 40 u/mois.
Lancer : ``pytest backend/tests -v`` depuis la racine du projet.
"""
import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.pic import (FamilleInput, Globaux, calculer_famille, production_lissee,  # noqa: E402
                             repartir_capacite)

PREV = [100, 200, 300, 100]


def famille(strategies, reg=None, part_hs=1.0, **kw):
    base = dict(
        code="TEST", prevision=PREV, strategies=strategies,
        production_reguliere=reg or [150] * 4, part_hs=part_hs,
        stock_initial=50, stock_securite=20,
        cout_unitaire=100.0, cout_horaire=40.0, temps_unitaire_h=0.5,
        cout_st=150.0, cout_possession=2.0, cout_rupture=300.0,
        part_capacite=1.0,
    )
    base.update(kw)
    return FamilleInput(**base)


# Capacité ligne = 100 h/mois ; temps unitaire 0,5 h -> Cap_reg = 200 u ; Cap_HS = 20 % -> 40 u
G = Globaux(capacite_ligne_h_mois=100.0, taux_hs_max=0.20, majoration_hs=1.25, inclure_matiere_hs=False)


def col(res, key):
    return [l[key] for l in res["lignes"]]


def test_lissage_formule():
    # (100+200+300+100 + 20 − 50) / 4 = 670 / 4 = 167,5 -> 168
    assert production_lissee(PREV, 50, 20) == 168


def test_repartition_capacite():
    assert repartir_capacite(150, 200, 40) == (150, 0, 0)
    assert repartir_capacite(230, 200, 40) == (200, 30, 0)
    assert repartir_capacite(300, 200, 40) == (200, 40, 60)


def test_synchronisation():
    res = calculer_famille(famille(["SYNCHRO"] * 4), G)
    assert col(res, "production") == PREV                  # Production = Prévision
    assert col(res, "stock_fin") == [50, 50, 50, 50]       # le stock reste stable
    # mois 3 : 300 = 200 régulier + 40 HS + 60 ST
    l3 = res["lignes"][2]
    assert (l3["production_reguliere"], l3["heures_sup_unites"], l3["sous_traitance"]) == (200, 40, 60)
    # coût mois 3 = 200×100 + 40×0,5 h×40×1,25 + 60×150 + 50×2 = 20000 + 1000 + 9000 + 100
    assert l3["cout"] == pytest.approx(30100.0)


def test_lissage():
    res = calculer_famille(famille(["LISSAGE"] * 4), G)
    assert col(res, "production") == [168] * 4
    # stock : 50+168−100=118 ; 118+168−200=86 ; 86+168−300=−46 -> rupture 46, stock 0 ; 0+168−100=68
    assert col(res, "stock_fin") == [118, 86, 0, 68]
    assert col(res, "rupture") == [0, 0, 46, 0]
    # coût mois 3 = 168×100 + 0 + 0 + 46×300 (rupture)
    assert res["lignes"][2]["cout"] == pytest.approx(16800 + 46 * 300)
    assert res["synthese"]["taux_service"] == pytest.approx((1 - 46 / 700) * 100, abs=0.01)


def test_mixte_hs_puis_st():
    res = calculer_famille(famille(["MIXTE"] * 4, reg=[150] * 4), G)
    # m1 : 50+150−100=100 ≥ 20 -> pas d'ajustement
    # m2 : 100+150−200=50 ≥ 20 -> rien
    # m3 : 50+150−300=−100 -> déficit 120 -> HS 40 (plafond), ST 80 -> stock 20
    # m4 : 20+150−100=70
    assert col(res, "heures_sup_unites") == [0, 0, 40, 0]
    assert col(res, "sous_traitance") == [0, 0, 80, 0]
    assert col(res, "stock_fin") == [100, 50, 20, 70]
    assert all(s >= 20 for s in col(res, "stock_fin"))     # Stock_fin ≥ Stock_sécurité
    assert sum(col(res, "rupture")) == 0


def test_mixte_part_hs():
    # part_hs = 0 : tout le déficit part en sous-traitance
    res = calculer_famille(famille(["MIXTE"] * 4, part_hs=0.0), G)
    assert col(res, "heures_sup_unites") == [0, 0, 0, 0]
    assert col(res, "sous_traitance") == [0, 0, 120, 0]


def test_strategie_par_mois():
    res = calculer_famille(famille(["SYNCHRO", "LISSAGE", "MIXTE", "SYNCHRO"]), G)
    assert col(res, "strategie") == ["SYNCHRO", "LISSAGE", "MIXTE", "SYNCHRO"]
    assert col(res, "production")[:2] == [100, 168]


def test_matiere_hs_option():
    g2 = Globaux(capacite_ligne_h_mois=100.0, inclure_matiere_hs=True)
    l3 = calculer_famille(famille(["SYNCHRO"] * 4), g2)["lignes"][2]
    # matière = 100 − 0,5×40 = 80 €/u ; coût HS = 40×0,5×40×1,25 + 40×80 = 1000 + 3200
    assert l3["cout_hs"] == pytest.approx(4200.0)


def test_api_et_performance(monkeypatch):
    monkeypatch.delenv("APP_USERS", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    from fastapi.testclient import TestClient
    from backend.app.main import app
    c = TestClient(app)
    assert c.get("/api/pic/defaults").status_code == 401          # connexion obligatoire
    assert c.post("/api/auth/login", json={"identifiant": "etudiant", "mot_de_passe": "faux"}).status_code == 401
    jeton = c.post("/api/auth/login", json={"identifiant": "etudiant", "mot_de_passe": "elog"}).json()["jeton"]
    c.headers["Authorization"] = f"Bearer {jeton}"
    d = c.get("/api/pic/defaults").json()
    assert [f["code"] for f in d["familles"]] == ["URBAN", "TRAIL", "CARGO"]
    body = {"familles": [{"code": f["code"], "prevision": f["prevision"], "strategies": f["strategies"]}
                         for f in d["familles"]]}
    t0 = time.perf_counter()
    r = c.post("/api/pic/calculer", json=body)
    assert r.status_code == 200
    assert time.perf_counter() - t0 < 5                    # CDC : recalcul < 5 s
    assert len(r.json()["familles"]) == 3 and len(r.json()["globale"]) == 12


def test_jeton(monkeypatch):
    from backend.app import auth
    monkeypatch.setenv("APP_USERS", "reda:abc;prof:xyz")
    j = auth.connecter("prof", "xyz")
    assert auth.verifier_jeton(j) == "prof"
    assert auth.verifier_jeton(j[:-4] + "AAAA") is None            # jeton modifié refusé
    monkeypatch.delenv("APP_USERS")
    assert auth.comptes() == {"etudiant": "elog", "enseignant": "prof"}   # comptes par défaut
    assert auth.verifier_jeton(auth.connecter("enseignant", "prof")) == "enseignant"
