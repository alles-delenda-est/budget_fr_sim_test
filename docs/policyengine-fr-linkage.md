# Intégration `policyengine-fr` (microsimulation ménages → moteur macro v2)

> **Statut :** Intégré et actif par défaut (`microCalibration = 'micro_emigration'`, Day 2a/2b).  
> **Dépôt compagnon :** `alles-delenda-est/policyengine-fr` (`main` : barèmes 2024–2025 IR/QF/décote/CEHR/PFU, cotisations salariales/patronales + réduction générale, CSG/CRDS/CASA pensions à 4 tranches, ARE, ASPA, APL secteur locatif ordinaire, RSA, Prime d'activité, AF/ASF — 224 tests YAML & 112 tests pytest validés avec oracles DGFiP & `openfisca-france`).

---

## 1. Pourquoi lier `policyengine-fr` au moteur budgétaire ?

Dans Day 1a, l'effet d'offre travail (`E5`) de l'IR (et, jusqu'au 25 déc. 2026, celui de la CSG) repose sur des ratios agrégés provisoires issus de sources primaires (`src/engine/params.js`) :
- `offre.ir.part_actifs = 1 017 / 1 475 ≈ 68,9 %` (DGFiP Statistiques n° 53, nov. 2026, Tableau 1 p. 3 — revenus 2025)
- `offre.csg.part_actifs = 110 670 / 157 207 ≈ 70,4 %` (CCSS octobre 2026, §1.3, Tableau 1 p. 55 — constaté 2025). *Depuis le 25 déc. 2026, ce ratio ne pondère plus σ ; il sert à l'effet sur le chômage et à la répartition entre payeurs (`docs/sigma-fiscal.md` §11).*

Cette approximation agrégée ne distingue pas la part active **tranche par tranche**, ni l'interaction exacte entre le barème IR, la **décote** (`45,25 %`), le **quotient familial**, la **Prime d'activité** (`39 %`) et les **4 tranches de CSG retraites** (`0 / 3,8 / 6,6 / 8,3 %`).

Une fois `policyengine-fr` doté d'un **jeu de microdonnées pondéré** (INSEE ERFS ou population synthétique calibrée sur DGFiP Stat n° 53 + DREES retraites + CCSS), la microsimulation calcule directement, foyer par foyer :
1. Les **taux marginaux effectifs sur revenus d'activité seuls** ($\partial T / \partial w$ pour les actifs uniquement, $0$ pour les retraités et revenus du capital) → remplace l'inversion de barème `ir-tranches.js` et les deux ratios plats `offre.ir.part_actifs` / `offre.csg.part_actifs`.
2. Les **rendements statiques unifiés** (`rend.ir`, `rend.csg`, `rend.sous_indexation_ciblee`) et les **retours fiscaux/sociaux mécaniques** (`comp.offset.prestations`, `comp.offset.pensions_hautes`).
3. Des **trajectoires démographiques** optionnelles en repondérant les ménages sur les projections INSEE 2021–2070 (déjà disponibles) afin que la part active évolue avec le vieillissement.

---

## 2. Architecture cible (zéro dépendance Python dans le navigateur)

Même contrat découplé et reproductible que `LVTShift` (`src/engine/data/lvt-yields.json` + `lvt-yields.source.json`) :

1. **Côté `policyengine-fr` (Python, hors ligne / CI) :**
   - Construire et calibrer un jeu de ménages pondérés (cibles : 42,1 M foyers DGFiP Stat n° 53, 92,6 Md€ IR net, 157,2 Md€ CSG CCSS, masse salariale et pensions DREES/INSEE).
   - Exécuter un script d'export déterministe (`scripts/export_macro_snapshot.py`) sur les réformes de `policyengine_fr/reforms/budget_levers.py`.
   - Produire un fichier JSON épinglé **`microsim-snapshot.json`** + **`microsim-snapshot.source.json`** (commit SHA, `as_of`, version de `policyengine-fr`, empreinte SHA-256).
2. **Côté `budget_fr_sim_test` (JS pur, navigateur) :**
   - Importer `src/engine/data/microsim-snapshot.json` avec validation stricte de schéma (comme `lvt-yields-schema.js`) et tests de provenance SHA-256.
   - Alimenter automatiquement :
     - `ir.delta_ln_net_active` & `ir.theta_reel_unit` (et ventilation par tranche `11 / 30 / 41 / 45 %`),
     - `csg.delta_ln_net_active` (séparant activité / remplacement / patrimoine),
     - `rend.ir`, `rend.csg`, `rend.sous_indexation_ciblee`,
     - `comp.offset.prestations`, `comp.offset.pensions_hautes` (et ventilation IR / CSG / RSA / PPA / APL).

---

## 3. État d'avancement (réalisé — Day 2a/2b actif par défaut)

- [x] **Microdataset calibré dans `policyengine-fr` :** depuis le 27 déc. 2026, 10 500 ménages simulés d'après les tableaux publiés de l'Insee (recensement, patrimoine, salaires), dont 2 500 parmi les 1 % aux plus hauts revenus, puis calés sur les totaux DGFiP, CCSS et DREES (18 cibles, écart de 1,1 % au plus). Gini, pauvreté et D9/D1 ne sont pas des cibles : 0,299, 14,2 % et 3,35, contre 0,302, 15,4 % et 3,48 (Insee, 2024). Avant : 11 800 ménages tirés de dix ménages types.
- [x] **Ce que l'instantané du 27 déc. 2026 change ici :** la réaction à la CSG passe de 31 à 20 % du rendement la première année (θ_total central, +1 pt), car l'ancienne population avait trop de ménages proches des seuils ; θ_réel de l'IR passe de 0,33 à 0,28. Effet sur le solde primaire de la première année : CSG +1 pt, 11,0 Md€ au lieu de 8,8 ; IR +10 %, 5,4 au lieu de 5,1. En 2036 : 12,9 au lieu de 12,5, et 3,1 comme avant.
- [x] **Ce que l'instantané du 29 déc. 2026 change ici :** les biens immobiliers ne sont plus presque tous chez les plus hauts revenus : les 40 700 foyers aux plus hauts revenus paient 23 % de l'IFI au lieu de 45 (15 % publiés). Le gain des 0,1 % les plus aisés avec la taxe sur le sol qui remplace aussi l'IFI (S3_IFI) passe de 3,61 (instantané du 27 déc.) à 0,74 Md€. Effet sur la dette : au plus 0,054 point de PIB en 2040 pour les dix réformes types (CSG +1 pt), moins de 0,01 pour les autres. Mesures d'inégalité non ciblées : Gini 0,300, pauvreté 14,1 %, D9/D1 3,37 (Insee, 2024 : 0,302, 15,4 % et 3,48).
- [ ] **Encore faux :** RSA à 9,7 Md€ pour 12,3 (prime d'activité : 10,8 pour 10,6 ; aides au logement : 16,1 pour 16,4) ; pauvreté trop basse d'un point environ ; trop de pauvres parmi les personnes seules, trop peu parmi les familles. La réaction à la CSG dépend du tirage.
- [x] **Prestations sous condition de ressources (`comp.offset.prestations`) :** ASPA et APL (secteur locatif ordinaire) modélisées dans le noyau statutaire de `policyengine-fr` et incluses dans `revenu_disponible`.
- [x] **Export `microsim-snapshot.json` + couplage par défaut :** instantané épinglé SHA-256 vendu dans `src/engine/data/microsim-snapshot.json`, activé par défaut via `DEFAULT_MICRO_CALIBRATION = 'micro_emigration'` (mode Day 1 conservé sur `mc=off`).

---

## 4. Contrat Stage B du panneau « Qui paie ? » (`microsim-snapshot.json` + audits en direct sur `05d6be1`)

Une exécution directe sur `policyengine-fr` (`05d6be1`, PR #32) sur 6 cas-types 2025 (SMIC, salarié médian, couple 2 enfants moyen/cadre, retraité 1 500 €/mois et 3 200 €/mois) a confirmé la capture exacte des non-linéarités françaises (**amplification par la décote** de `+17,9 %` à `+30,0 %` sur l'IR net pour `+10 %` au barème, plafonnement QF, **amortisseur PPA `39 %`** sur la CSG au SMIC, et **retour fiscal de 34,5 %** sur la sous-indexation D-P6 à `3 200 €/mois`), tout en identifiant **4 prérequis avant publication des déciles `D1–D10` et cas-types** (Stage B, le Stage A couvrant déjà 100 % du budget via `incid.js`) :

1. **Corriger le périmètre CSG dans `policyengine_fr/reforms/budget_levers.py` :** `make_csg_delta_reform()` ne décale aujourd'hui que `gov.urssaf.csg.activite` (`0 €` d'effet sur les retraités) ; ajouter `make_csg_all_bases_delta_reform()` couvrant `activite`, `remplacement` (`reduit`, `median`, `normal`, hors `exonere = 0 %`) et `patrimoine`.
2. **Ajouter `make_pension_indexation_reform` et relier `revenu_fiscal_de_reference`** aux variations de `pension_retraite_effective` (franchissements des seuils CSG retraite `12 817 / 16 755 / 26 004 €`).
3. **Compléter `ASPA` / `APL`** ou documenter la part hors minima vieillesse/logement pour l'amortisseur `comp.offset.prestations` (`~21,2 %`, Note IPP n° 129).
4. **Calibrer les poids ménages + couche TVA séparée :** exporter une grille de nœuds linéaire par morceaux par levier (`ir`, `csg`, `indexation_pensions`, `sous_indexation_ciblee`, `lvt`, plus couche séparée `indirect_vat_bdf` depuis Insee *Budget de famille*), une matrice d'interactions bilinéaires `(ir, csg)`, `(ir, indexation_pensions)`, `(indexation_pensions, sous_indexation_ciblee)`, et une règle de non-additivité pour `poverty_rate_60_delta_pp` / `gini_delta` (exacts levier par levier et sur les 6 préréglages neutres).
