# Hypothèses et formules du module PIC (Sprint 2-3)

Section réutilisable dans le rapport. Toutes les valeurs ci-dessous sont les **valeurs par défaut** :
elles sont toutes modifiables dans l'écran « Données de base » de l'application.

## 1. Passage des données produit au niveau famille

Le PIC travaille par famille, mais le jeu de données du Sprint 1 est par produit. On agrège avec les
taux de dérivation (`taux_derivation.csv`).

| Donnée famille | Formule | Urban | Trail | Cargo |
|---|---|---|---|---|
| Stock initial (u) | Σ stock initial des PF (`stocks.csv`) | 110 | 40 | 11 |
| Stock de sécurité (u) | Σ stock de sécurité des PF (`articles.csv`) | 70 | 28 | 10 |
| Coût unitaire (€/u) | Σ taux × coût de revient du PF | 633,49 | 937,34 | 1 467,53 |
| Temps de ligne (h/u) | Σ taux × Σ temps de gamme / 60 | 0,705 | 0,868 | 1,182 |
| Coût horaire (€/h) | coût des postes pondéré par les temps de gamme | 42,10 | 41,85 | 41,97 |
| Prix de vente TTC (€) | Σ taux × prix du PF (CDC 7.3) | 1 442 | 2 300 | 3 400 |

Les réceptions programmées des produits finis (OF en cours) ne sont pas comptées dans le stock initial
du PIC : elles seront prises en compte au niveau PDP / MRP.

## 2. Capacité

La ligne d'assemblage est **partagée** par les 3 familles.

- Capacité de la ligne (CDC 8.4) = Σ capacité normale des 5 postes × semaines par mois × (1 − taux d'aléas)
  = 455 h/sem × 4,333 × 0,90 = **1 774,5 h/mois**.
- **HYPOTHÈSE – part de capacité par famille** : au prorata des heures de ligne demandées sur l'année
  (prévision annuelle × temps de ligne) : Urban 47,4 %, Trail 31,0 %, Cargo 21,6 %.
- Capacité régulière de la famille (u/mois) = part × 1 774,5 / temps de ligne → Urban 1 193, Trail 633, Cargo 323.
- Capacité en heures sup. = 20 % de la capacité régulière (CDC 7.2 d) → Urban 238, Trail 126, Cargo 64.

Limite : le PIC raisonne sur la charge globale de la ligne. Le goulot réel par poste (par exemple P3-ROUE,
35 h/semaine, utilisé seulement par Trail et Cargo) sera vu au niveau CRP.

## 3. Coûts

| Paramètre | Valeur par défaut | Source |
|---|---|---|
| Majoration HS | × 1,25 | CDC 8.1 |
| Coût de sous-traitance | 1,45 × coût unitaire (Urban 918,56 ; Trail 1 359,14 ; Cargo 2 127,92 €/u) | **HYPOTHÈSE**, milieu de la fourchette 1,3–1,6 du CDC 7.2 d |
| Coût de possession | coût unitaire × 20 % / 12 par unité et par mois (10,56 ; 15,62 ; 24,46 €) | **HYPOTHÈSE**, milieu de la fourchette 18–24 % du CDC 7.2 d |
| Coût de rupture | (prix HT − coût unitaire) + 5 % × prix HT, avec prix HT = TTC / 1,2 (628,26 ; 1 075,16 ; 1 507,47 €/u) | **HYPOTHÈSE** construite selon CDC 7.2 d |
| Matière des unités en HS | comptée par défaut (voir § 5) | **HYPOTHÈSE**, option désactivable |

## 4. Formules implémentées (`backend/app/pic.py`)

Pour chaque famille et chaque mois t :

- Prod(t) = Reg(t) + HS(t) + ST(t)
- Dispo(t) = Stock_fin(t−1) + Prod(t)
- Rupture(t) = max(0, Prév(t) − Dispo(t))
- Stock_fin(t) = max(0, Stock_fin(t−1) + Prod(t) − Prév(t))

**Synchronisation** : Prod(t) = Prév(t). La production est remplie d'abord en heures normales (jusqu'à la
capacité régulière), puis en HS (jusqu'au plafond), puis en sous-traitance.

**Lissage** : Prod(t) = ⌈(Σ Prév + Stock_sécurité − Stock_initial) / 12⌉, même découpage Reg / HS / ST.

**Mixte** : Reg(t) fixée par le joueur.
Déficit(t) = max(0, Stock_sécurité − (Stock_fin(t−1) + Reg(t) − Prév(t))) ;
HS(t) = min(part_HS × Déficit(t), plafond HS) ; ST(t) = Déficit(t) − HS(t).
Le stock de fin reste donc au moins égal au stock de sécurité.

**Coût du mois** (CDC 8.1) :
Coût(t) = Reg(t) × Coût_unitaire + HS_h(t) × Coût_horaire × 1,25 [+ HS(t) × Coût_matière]
+ ST(t) × Coût_ST + Stock_fin(t) × Coût_possession + Rupture(t) × Coût_rupture,
avec HS_h(t) = HS(t) × temps de ligne et Coût_matière = Coût_unitaire − temps de ligne × Coût_horaire.

## 5. Choix à expliquer dans le rapport

1. **Ventes perdues.** La formule du CDC autorise un stock négatif. On le borne à 0 et on compte la quantité
   manquante comme rupture (vente perdue). Sinon la même rupture serait comptée plusieurs mois de suite.
2. **Matière des unités en HS.** La formule 8.1 ne compte, pour les HS, que les heures majorées : une unité
   faite en HS coûterait environ 37 € contre 630 € en heures normales, ce qui fausse la comparaison.
   On ajoute donc la matière par défaut. La case à décocher dans « Données de base » applique la formule à la lettre.
3. **La synchronisation sort la moins chère** avec les paramètres par défaut, parce que les formules du CDC ne
   comptent aucun coût de changement de cadence (embauche, chômage partiel, formation). Le lissage provoque des
   ruptures car le pic de mai-juin arrive avant que le stock ait pu se constituer (taux de service ≈ 86–88 %).
   C'est un résultat à commenter en soutenance, pas une erreur de calcul.
4. **Suggestion de plan** (bonus CDC 5.3) : l'application teste toutes les productions régulières constantes
   de 0 à la capacité (pas de 5) en stratégie mixte et garde celle qui minimise le coût total.
