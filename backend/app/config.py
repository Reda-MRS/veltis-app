"""Paramètres du module PIC qui ne figurent pas dans les CSV du Sprint 1.

Toutes ces valeurs sont des HYPOTHÈSES (voir docs/HYPOTHESES_PIC.md). Elles sont
toutes modifiables depuis l'interface (panneau « Paramètres ») : les valeurs
ci-dessous ne sont que les valeurs par défaut renvoyées par l'API.
"""

# Prix de vente indicatifs TTC (EUR) des produits finis, CDC section 7.3
# (repris de generate_data.py, ils ne font pas partie des CSV du contrat commun).
PRIX_VENTE_TTC = {
    "URB-01": 1290, "URB-02": 1190, "URB-03": 1590, "URB-04": 2190,
    "TRA-01": 2090, "TRA-02": 2690, "TRA-03": 2390,
    "CAR-01": 3190, "CAR-02": 3690,
}

MOIS_LIBELLES = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin",
                 "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]

# Paramètres globaux par défaut (une seule valeur pour toute l'entreprise).
PARAMETRES_GLOBAUX = {
    # Capacité
    "semaines_par_mois": round(52 / 12, 4),   # 4,3333 semaines ouvrées par mois
    "taux_aleas": 0.10,                       # CDC 8.4 : 8 à 12 % (pannes, réglages, absentéisme)
    "taux_hs_max": 0.20,                      # CDC 7.2 d : HS plafonnées à 20 % de la capacité normale
    # Coûts
    "majoration_hs": 1.25,                    # CDC 8.1 : Heures_sup x Coût_horaire x 1,25
    "taux_possession_annuel": 0.20,           # CDC 7.2 d : 18 à 24 %/an -> 20 %
    "coef_sous_traitance": 1.45,              # CDC 7.2 d : 1,3 à 1,6 x coût interne -> 1,45
    "penalite_rupture": 0.05,                 # CDC 7.2 d : marge perdue + 5 % du prix de vente
    "taux_tva": 0.20,                         # pour passer du prix TTC au prix HT
    # La formule 8.1 du CDC ne compte, pour les unités faites en HS, que la main-d'oeuvre
    # majorée : une unité en HS coûterait alors ~37 EUR contre ~630 EUR en heures normales.
    # Par défaut on ajoute donc la matière (coût unitaire hors main-d'oeuvre) des unités en HS.
    # Mettre False pour appliquer la formule du CDC à la lettre.
    "inclure_matiere_hs": True,
}
