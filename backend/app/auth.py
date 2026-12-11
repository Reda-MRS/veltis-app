"""Connexion à l'application (identifiant + mot de passe) avec un jeton signé.

Les comptes ne sont PAS dans le code (le dépôt est public) : ils sont lus dans la
variable d'environnement ``APP_USERS``, au format ``identifiant:motdepasse``,
plusieurs comptes séparés par des points-virgules, par exemple ::

    APP_USERS="reda:MonMotDePasse;prof:UnAutreMotDePasse"

``APP_SECRET`` (facultatif mais conseillé) sert à signer les jetons.

En local, si ``APP_USERS`` n'est pas défini et qu'on n'est pas sur Vercel, un compte
de démonstration ``demo`` / ``demo`` est créé pour que l'enseignant puisse tester.
Sur Vercel, sans ``APP_USERS``, personne ne peut se connecter.

Le jeton est sans état (pas de base de données) : ``identifiant|expiration|signature``,
signature = HMAC-SHA256(APP_SECRET, "identifiant|expiration"). Durée : 12 heures.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import time

from fastapi import Header, HTTPException

DUREE_JETON_S = 12 * 3600


def comptes() -> dict[str, str]:
    raw = os.environ.get("APP_USERS", "").strip()
    if not raw:
        return {} if os.environ.get("VERCEL") else {"demo": "demo"}
    out = {}
    for item in raw.split(";"):
        if ":" in item:
            u, p = item.split(":", 1)
            if u.strip():
                out[u.strip()] = p.strip()
    return out


def _secret() -> bytes:
    s = os.environ.get("APP_SECRET") or ("veltis|" + os.environ.get("APP_USERS", "demo:demo"))
    return hashlib.sha256(s.encode()).digest()


def _signer(payload: str) -> str:
    return hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()


def creer_jeton(utilisateur: str) -> str:
    payload = f"{utilisateur}|{int(time.time()) + DUREE_JETON_S}"
    return base64.urlsafe_b64encode(f"{payload}|{_signer(payload)}".encode()).decode()


def verifier_jeton(jeton: str) -> str | None:
    """Renvoie l'identifiant si le jeton est valide et non expiré, sinon None."""
    try:
        utilisateur, exp, sig = base64.urlsafe_b64decode(jeton.encode()).decode().rsplit("|", 2)
    except Exception:
        return None
    if not hmac.compare_digest(sig, _signer(f"{utilisateur}|{exp}")):
        return None
    if int(exp) < time.time() or utilisateur not in comptes():
        return None
    return utilisateur


def connecter(utilisateur: str, mot_de_passe: str) -> str:
    attendu = comptes().get(utilisateur)
    if attendu is None or not hmac.compare_digest(attendu.encode(), mot_de_passe.encode()):
        raise HTTPException(401, "Identifiant ou mot de passe incorrect")
    return creer_jeton(utilisateur)


def utilisateur_connecte(authorization: str = Header(default="")) -> str:
    """Dépendance FastAPI : exige un en-tête « Authorization: Bearer <jeton> » valide."""
    jeton = authorization.removeprefix("Bearer ").strip()
    u = verifier_jeton(jeton) if jeton else None
    if not u:
        raise HTTPException(401, "Connexion requise")
    return u
