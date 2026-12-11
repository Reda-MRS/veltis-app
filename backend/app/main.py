"""API FastAPI du jeu VELTIS.

Architecture SANS ÉTAT : le navigateur garde le scénario du joueur et envoie
à chaque recalcul l'ensemble des entrées ; l'API renvoie les résultats. Cela
convient aux fonctions serverless de Vercel (pas de disque persistant).

Routes (toutes préfixées par /api) :
    GET  /api/health              état de l'API
    POST /api/auth/login          connexion -> jeton (toutes les routes /api/pic exigent ce jeton)
    GET  /api/auth/me             utilisateur connecté
    GET  /api/pic/defaults        données de base + paramètres par défaut du PIC
    POST /api/pic/calculer        calcule le PIC (3 familles × 12 mois)
    POST /api/pic/comparer        compare les 3 stratégies appliquées aux 12 mois
    POST /api/pic/suggerer        production régulière (mixte) qui minimise le coût
"""
from __future__ import annotations

import time
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from .auth import connecter, utilisateur_connecte
from .config import PARAMETRES_GLOBAUX
from .data_loader import capacite_ligne_h_mois, defaults_payload, parametres_famille_defaut
from .pic import FamilleInput, Globaux, calculer_pic, comparer_strategies, suggerer_production_reguliere

app = FastAPI(title="VELTIS – API de planification", version="0.2.0",
              docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

Strategie = Literal["SYNCHRO", "LISSAGE", "MIXTE"]


class GlobauxIn(BaseModel):
    semaines_par_mois: Optional[float] = Field(None, gt=0, le=5)
    taux_aleas: Optional[float] = Field(None, ge=0, lt=1)
    taux_hs_max: Optional[float] = Field(None, ge=0, le=1)
    majoration_hs: Optional[float] = Field(None, ge=1)
    inclure_matiere_hs: Optional[bool] = None


class FamilleIn(BaseModel):
    """Entrées d'une famille. Tout champ absent prend la valeur par défaut calculée depuis les CSV."""
    code: str
    prevision: list[int] = Field(..., min_length=12, max_length=12)
    strategies: list[Strategie] = Field(..., min_length=12, max_length=12)
    production_reguliere: Optional[list[int]] = Field(None, min_length=12, max_length=12)
    part_hs: Optional[float] = Field(None, ge=0, le=1)
    stock_initial: Optional[int] = Field(None, ge=0)
    stock_securite: Optional[int] = Field(None, ge=0)
    cout_unitaire: Optional[float] = Field(None, ge=0)
    cout_horaire: Optional[float] = Field(None, ge=0)
    temps_unitaire_h: Optional[float] = Field(None, gt=0)
    cout_st: Optional[float] = Field(None, ge=0)
    cout_possession: Optional[float] = Field(None, ge=0)
    cout_rupture: Optional[float] = Field(None, ge=0)
    part_capacite: Optional[float] = Field(None, ge=0, le=1)

    @field_validator("prevision")
    @classmethod
    def positives(cls, v: list[int]) -> list[int]:
        if any(x < 0 for x in v):
            raise ValueError("les prévisions doivent être positives ou nulles")
        return v


class PicRequest(BaseModel):
    globaux: GlobauxIn = GlobauxIn()
    familles: list[FamilleIn] = Field(..., min_length=1)


def _build(req: PicRequest) -> tuple[list[FamilleInput], Globaux]:
    g = {**PARAMETRES_GLOBAUX, **req.globaux.model_dump(exclude_none=True)}
    defaults = parametres_famille_defaut(g)
    fams = []
    for f in req.familles:
        if f.code not in defaults:
            raise HTTPException(422, f"Famille inconnue : {f.code}")
        d = {**defaults[f.code], **f.model_dump(exclude_none=True)}
        keys = FamilleInput.__dataclass_fields__.keys()
        fams.append(FamilleInput(**{k: d[k] for k in keys}))
    glob = Globaux(capacite_ligne_h_mois=capacite_ligne_h_mois(g), taux_hs_max=g["taux_hs_max"],
                   majoration_hs=g["majoration_hs"], inclure_matiere_hs=g["inclure_matiere_hs"])
    return fams, glob


class LoginIn(BaseModel):
    identifiant: str
    mot_de_passe: str


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/api/auth/login")
def login(body: LoginIn) -> dict:
    return {"jeton": connecter(body.identifiant.strip(), body.mot_de_passe), "utilisateur": body.identifiant.strip()}


@app.get("/api/auth/me")
def me(u: str = Depends(utilisateur_connecte)) -> dict:
    return {"utilisateur": u}


@app.get("/api/pic/defaults", dependencies=[Depends(utilisateur_connecte)])
def pic_defaults() -> dict:
    return defaults_payload()


@app.post("/api/pic/calculer", dependencies=[Depends(utilisateur_connecte)])
def pic_calculer(req: PicRequest) -> dict:
    t0 = time.perf_counter()
    fams, glob = _build(req)
    res = calculer_pic(fams, glob)
    res["capacite_ligne_h_mois"] = round(glob.capacite_ligne_h_mois, 1)
    res["duree_calcul_ms"] = round((time.perf_counter() - t0) * 1000, 2)
    return res


@app.post("/api/pic/comparer", dependencies=[Depends(utilisateur_connecte)])
def pic_comparer(req: PicRequest) -> dict:
    fams, glob = _build(req)
    return {"familles": comparer_strategies(fams, glob)}


@app.post("/api/pic/suggerer", dependencies=[Depends(utilisateur_connecte)])
def pic_suggerer(req: PicRequest) -> dict:
    fams, glob = _build(req)
    return {"familles": [suggerer_production_reguliere(f, glob) for f in fams]}
