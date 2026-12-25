# Effets d'offre des leviers fiscaux : méthode et chiffres proposés (v2)

**Statut : approuvé par Patrick le 18 novembre 2026 (décisions en section 6). Mis en œuvre dans le moteur (branche `engine/tax-sigma`) : σ calculé dans `src/engine/supply.js`, θ réduit à sa part non réelle dans `src/engine/levers.js`.** Décision de Patrick du 17 novembre : σ central non nul pour les leviers fiscaux, tiré de la part « activité réelle » de la réponse comportementale.

**v3 (3 décembre 2026, décision de Patrick) : e_L ramené de 0,40 (0,20–0,55) à 0,25 (0,15–0,40)**, voir la section 8. Les sections 2 à 7 gardent le raisonnement et les chiffres du 18 au 25 novembre (e_L = 0,40) pour mémoire.

**v4 (24 décembre 2026) : σ de l'IS lu dans la littérature, −0,10 (−0,04 à −0,20) au lieu de −0,04**, voir la section 10. Le calcul des sections 1, 3 et 4 est gardé pour mémoire.

**v2 (18 novembre) :** e_L relevé de 0,19 à 0,40 (preuves des économies à prélèvements élevés, section 2) ; τ, z et α vérifiés (section 3) ; section 5 sur Laffer ; plafond Gemini abandonné pour les impôts larges sur le travail, gardé pour l'IS (à décider).

## 1. Méthode

**Principe.** Une baisse d'impôt déplace deux choses : les assiettes déclarées (optimisation, déplacement de revenus, calendrier) et l'activité réelle (heures, emploi, investissement). Seule la seconde change le PIB. σ mesure cette seconde partie.

**Impôts sur le travail (cotisations patronales, CSG, IR, TVA).** Ce qui compte pour l'offre de travail est le coin fiscal total, `1 − T` (ce que le salarié peut consommer par euro de coût du travail) :

`σ = e_L × |Δ ln(1 − T)|` (en % du PIB par unité de levier)

À long terme, le capital s'ajuste (K/Y constant) : le PIB varie comme le travail.

**IS.** Canal du coût d'usage du capital : `σ = α × ε_K × |Δc/c|`, avec `Δc/c = Δτ × (1/(1 − τ) − z/(1 − τz))`.

**Pas de double compte.** Quand σ ≠ 0, θ ne garde que la partie non réelle de la réponse (déplacements, calendrier). Sinon la réponse réelle sur l'assiette propre est comptée deux fois.

## 2. e_L : les économies à prélèvements élevés

La v1 prenait 0,19 du CBO : élasticité totale (non compensée), États-Unis. Deux raisons de la relever :

- **Élasticité compensée.** Notre convention (budget bouclé par une variable forfaitaire) appelle l'élasticité compensée (hicksienne), pas l'élasticité totale. Le CBO : substitution 0,24, revenu −0,05.
- **Les comparaisons dans le temps et entre pays riches donnent plus.**
  - Chetty, Guren, Manoli & Weber (2011, *AER P&P*) : élasticité hicksienne des heures agrégées 0,56 (micro) et 0,51 (macro) ; recommandation 0,3 (marge intensive) + 0,25 (marge extensive). Les estimations micro et macro concordent pour l'élasticité de long terme utile aux comparaisons entre pays.
  - Davis & Henrekson (2004) : dans les pays riches au milieu des années 1990, un écart de prélèvements de 12,8 points (un écart-type) va avec 122 heures de travail marchand en moins par adulte et par an et un taux d'emploi plus bas de 4,9 points. Élasticité implicite **0,34 à 0,44** (mon calcul, avec 1 200 à 1 400 heures par adulte et un coin moyen de 45 % à 50 %).
  - Ohanian, Raffo & Rogerson (2008) : 21 pays de l'OCDE, 1956–2004 ; les prélèvements expliquent une grande partie des écarts d'heures travaillées dans le temps et entre pays.
  - Prescott (2004) : au début des années 1970, les Français travaillaient plus que les Américains ; les écarts de fiscalité expliqueraient presque tout l'écart actuel (modèle calibré, élasticité élevée). Contestée : Alesina, Glaeser & Sacerdote (2005) jugent que la littérature micro n'en explique qu'une petite partie et mettent en avant syndicats et réglementation.
  - Keane & Rogerson (2012, *JEL* ; 2015) : les petites élasticités micro sont compatibles avec de grandes élasticités agrégées (capital humain, marge extensive).
- **Proposition : e_L central 0,40, fourchette 0,20 / 0,55.** Le bas reste au-dessus du 0,19 du CBO (élasticité compensée) ; le haut est le chiffre hicksien de Chetty et al. Une estimation française reste à trouver.

## 3. τ, z, α vérifiés

| Paramètre | v1 | Vérifié | Source |
|---|---|---|---|
| τ (IS) | 25 % | 25 % taux normal ; 25,8 % avec la contribution sociale de 3,3 % (grandes entreprises) ; 36,1 % pour les entreprises de plus de 3 Md€ de chiffre d'affaires tant que dure la contribution exceptionnelle (prorogée par la LFI 2026 pour les deux premiers exercices clos à compter du 31 décembre 2025). Retenu : 25,8 % hors contribution exceptionnelle, temporaire | BOFiP, 12 août 2026 ; Legifiscal |
| z (valeur actuelle des amortissements) | 0,8 (de mémoire) | **0,742** (moyenne pondérée France 2025 : bâtiments 54,8 %, machines 88,0 %, incorporels 87,0 % ; actualisation 7,5 %) | Tax Foundation, *Capital Allowances in Europe 2025* |
| Δc/c par point | 0,33 % | **0,43 %** | calcul |
| α (part du capital des sociétés dans le PIB, brute) | 0,18 (de mémoire) | entre **0,16** (SNF seules ; mon estimation : taux de marge 31,4 % appliqué à leur valeur ajoutée) et **0,21** (EBE et revenu mixte des sociétés et entrepreneurs non financiers, 630,4 Md€ en 2025, sur PIB 2 991) ; 0,18 retenu | Insee, comptes nationaux 2025 |
| ε_K | 0,5 (de mémoire) | fourchette **0,25–1,0**, centre 0,5 choisi : 0,25 (Chirinko, Fazzari et Meyer 1999, États-Unis) et au plus 0,26 (Chatelain et Tiomo 2002, France 1990–1999, seule estimation française lue) avec des modèles à retards échelonnés ; ≈ 1 (Dwenger 2014, Allemagne ; Millar et Coulibaly 2010) en correction d'erreur ; 0,40 (panel long de Chirinko et al.) | résumés lus, 18 nov. 2026 |

## 4. Chiffres (e_L = 0,40 ; fourchette e_L 0,20–0,55)

Signes pour une **baisse**. « Par point de PIB » = par 1 % du PIB de coût statique.

| Levier | Δ ln(1−T) ou Δc/c | σ bas / central / haut (% du PIB) | Par point de PIB (central) | Plafond Gemini |
|---|---|---|---|---|
| Cotisations patronales, −1 pt | 0,73 % | 0,15 / **0,29** / 0,40 | 1,05 | 0,35 par point de PIB (n° 3, données CICE) |
| CSG, −1 pt | 1,36 % | 0,27 / **0,54** / 0,75 | 0,97 | aucun |
| TVA taux normal, −1 pt | 0,49 % | 0,10 / **0,19** / 0,27 | 0,79 | voir n° 6 |
| IS, −1 pt | 0,43 % | 0,02 / **0,04** / 0,09 | 0,52 | 0,15 par point (n° 4) |
| IR, −1 % du produit | dépend du taux marginal moyen pondéré | **en attente** | — | — |

*Note de mise à jour (25 nov. 2026) : le tableau ci-dessus conserve les chiffres historiques du 18 novembre (`rend.cotis = 8,5 Md€/pt`). Depuis le recalibrage de `rend.cotis` à `7,4 Md€/pt` (PR #32, 24 nov. 2026), l'effet « par point de PIB » des cotisations patronales vaut **1,19** (contre 1,05), à `σ = 0,29 %` du PIB par point de taux inchangé ; pour l'IR, voir la mise à jour tranche par tranche en section 7 (`σ = −0,122`).*

**Plafond.** Le plafond Gemini des cotisations vient de l'évaluation du CICE : peu d'emplois en deux ou trois ans, une moitié de la baisse passée en salaires. Cela mesure la demande de travail à court terme, pas l'offre à long terme : des salaires nets plus hauts sont justement le canal d'offre. Proposition : pas de plafond Gemini pour les impôts larges sur le travail ; plafond maintenu pour l'IS (méta-analyse de Gechert & Heimberger, 2022). À décider.

**IR.** Avec e_L = 0,40 et un taux marginal moyen de 25 % (de mémoire), une hausse uniforme de l'IR perdrait de l'argent à long terme : le levier multiplie tout le barème, les taux marginaux montent beaucoup plus que le rendement. Résultat trop fort pour un taux non sourcé : IR à 0 en attendant le taux marginal moyen pondéré par les revenus (Insee, IPP ou DG Trésor).

## 5. Laffer : où est le sommet pour les impôts sur le travail ?

Dans le cas simple d'un coin uniforme `T` sur le travail, la recette est maximale pour `T* = 1/(1 + e_L)`, et une hausse marginale perd à long terme la part `e_L × T/(1 − T)` de son rendement statique.

| e_L | T* | Perte à long terme, T = 58,2 % (coin marginal OCDE, sans TVA) | Perte, T ≈ 65 % (avec impôts sur la consommation, mon calcul) |
|---|---|---|---|
| 0,19 (v1) | 84 % | 26 % | 36 % |
| 0,40 (proposé) | 71 % | 56 % | 75 % |
| 0,55 (haut) | 65 % | 77 % | 103 % |

- **Avec e_L = 0,40, la France est près du sommet sans le dépasser** pour le salarié moyen : une hausse des impôts sur le travail ne rapporte à long terme qu'un quart à moitié de son rendement statique ; une baisse se finance pour moitié à trois quarts. Cohérent avec Trabandt & Uhlig (2011) : dans l'UE-14, 54 % d'une baisse des impôts sur le travail s'autofinance ; avec capital humain, les États-Unis et l'UE-14 sont près du sommet.
- **Dépasser le sommet demande e_L > 0,53** (coin avec TVA) **ou > 0,72** (sans) : dans le haut de la fourchette, pas au centre.
- **Exceptions où le sommet peut être dépassé :**
  - cotisations patronales au niveau du Smic : le salaire ne peut pas baisser, c'est l'élasticité de la demande de travail (0,5 à 0,9 selon la revue Gemini, n° 2) qui joue ; d'où un levier « allègements » distinct à prévoir ;
  - assiettes étroites et mobiles (dividendes, hauts revenus, patrimoine) : fortes réponses, surtout de déplacement. Exemples : le coût du PFU est très fortement réduit par la hausse induite des dividendes (comité d'évaluation, France Stratégie) ; le plafonnement de l'ISF a coûté environ 2 Md€, le double du coût statique (IPP).
- **« Les hausses rapportent moins que prévu » ne prouve pas le dépassement du sommet.** En 2013, les impôts devaient rapporter 28,3 Md€ de plus qu'en 2012 ; ils ont rapporté 15,6 Md€ de plus. La Cour des comptes l'attribue à une croissance plus faible et à des hypothèses d'élasticité des recettes trop optimistes. Moins que prévu, mais toujours plus. De même, la baisse du taux d'IS de 33,3 % à 25 % (2016–2022) s'est accompagnée d'une hausse de l'IS brut de 31 %, mais le bénéfice imposable a crû de 71 %, porté en partie par des résultats exceptionnels et financiers (Insee) : on ne peut pas attribuer cette hausse à la baisse du taux.

## 6. Décisions de Patrick (18 novembre 2026)

1. **Méthode approuvée** (coin fiscal × e_L ; coût d'usage pour l'IS), avec **e_L = 0,40** (fourchette 0,20–0,55).
2. **Pas de plafond Gemini** pour les impôts larges sur le travail (cotisations, CSG, TVA, IR). Le plafond de l'IS ne mord pas (0,04 contre 0,15).
3. **θ réduit à sa partie non réelle** quand σ ≠ 0 : θ_non réel = max(0, θ − θ_réel), où θ_réel est la perte de recette propre due à la baisse du PIB, rapportée au rendement statique.
4. **TVA alignée sur la méthode** : central −0,19 % du PIB par point de hausse (bas −0,27, haut −0,10 ; consommation des ménages Insee 2025, 1 545,9 Md€) ; tous taux à l'échelle du rendement.
5. **IR** : taux marginal moyen pondéré par les revenus **21 %** du revenu imposable (calculé, fourchette 18–23 %, voir section 7), soit environ 16 % du salaire brut ; σ activé avec la même méthode ; résultat marqué « estimé (analyse interne) » (avant le 21 déc. 2026 : « estimé — avis demandé ») et inscrit parmi les questions aux relecteurs.
6. Levier « allègements généraux » (bas salaires, élasticité de la demande) et cotisations au niveau du Smic : reportés après le Day 0.

## 7. Taux marginal moyen de l'IR (calcul du 18 novembre)

DGFiP (impôt 2026 sur les revenus 2025) : foyers et impôt moyen par taux marginal — 0 % : 13,1 M (−45 €) ; 11 % : 20,9 M (605 €) ; 30 % : 6,9 M (7 114 €) ; 41 % : 434 112 (40 983 €) ; 45 % : 61 476 (203 999 €). La DGFiP ne publie pas le revenu par tranche : je l'estime à partir de l'impôt moyen, avec des nombres de parts supposés (1,7 à 2,5), soit environ 1 290 Md€ au total. Taux marginal moyen pondéré par les revenus : environ 20 % au barème ; 21–22 % avec la décote (barème réel d'un célibataire : 16 % entre 17 062 et 29 315 €, FIPECO). Conversion en salaire brut (abattement de 10 %, CSG déductible) : × 0,76 environ. Point faible : les nombres de parts ; à resserrer avec les tableaux DGFiP.

**Mise à jour du 25 nov. 2026 (décision de Patrick) : σ de l'IR calculé tranche par tranche (formule remplacée le 23 déc. 2026, section 9).** Les effectifs ci-dessus portent en fait sur les revenus 2024 (tableur DGFiP `nid_25519_ir_taux_marginal.xlsx`, feuille 2024, lu directement), qui donne aussi l'impôt net par tranche : 12,66 / 48,86 / 17,79 / 12,54 Md€. Les revenus par tranche sont estimés par inversion du barème (parts 1,5 / 2,0 / 1,8 / 1,8 ; 5 Md€ d'impôt hors barème et de CEHR retirés en tranche 45 %) : 476 / 476 / 74 / 22,5 Md€, plus ≈ 96 Md€ à 0 % (total 1 144 Md€, taux marginal moyen implicite 20,6 %). Le levier étant proportionnel, +1 % du produit relève chaque taux de 0,01 × τ_i ; σ = −100 × e_L × Σ_i (Z_i / Z) × 0,01 × τ_i × (1 − 6,8 %) / (1 − w_i), avec le coin complet w_i = 9,7 % + 0,932 × τ_i (+ CEHR 3 % à 45 %) : 20,0 / 37,7 / 47,9 / 54,6 %. Résultat : **σ = −0,122** (−0,061 / −0,168) % du PIB par point, contre −0,112 (−0,056 / −0,154) avec la moyenne unique (21 % × 0,76 / 0,57) ; seuil de rentabilité e_L ≈ 0,23 (0,25) avec θ_IR = 0,15 et l'ancienne part réelle ; ≈ 0,25 depuis les décisions de Patrick du 25 nov. 2026 (`comp.theta.ir` = 0,35 avec le facteur de CSG déductible, part réelle de l'IR calculée avec les mêmes poids et coins que θ ; `docs/review-day0-parameters.md` §9) : au e_L central (0,40), une hausse proportionnelle de l'IR fait perdre des recettes à long terme ; elle ne se finance que si e_L < ≈ 0,25. Le paramètre `offre.ir.conv_brut` est supprimé. Simplification : le revenu imposable est traité comme le salaire brut ; le taux d'IR n'est multiplié que par 0,932 (1 − 6,8 % de CSG déductible), sans l'abattement de 10 % ni les cotisations salariales (l'ancien calcul appliquait × 0,76) ; question 5 aux relecteurs de la note. Code : `src/engine/ir-tranches.js` ; mêmes données que la dérivation de θ (`docs/review-day0-parameters.md` §9).

Conséquence : l'IR net (92,6 Md€ en 2025) vaut environ 7 % du revenu, pour un taux marginal de 21 % ; multiplier tout le barème augmente les taux marginaux trois fois plus vite que la recette. Avec e_L = 0,40, une hausse uniforme de l'IR perd de l'argent à long terme (même en excluant les pensions, environ 26 % des revenus déclarés) ; avec e_L = 0,20, elle garde environ 15 % de son rendement statique en 2056.

## 8. Mise à jour du 3 décembre 2026 : e_L = 0,25 (0,15–0,40)

**Décision de Patrick.** Centre 0,25, bas 0,15, haut 0,40 (contre 0,40 / 0,20 / 0,55).

**Raisons.**
- Elminejad, Havranek, Horvath et Irsova (2023, *Review of Economic Dynamics* 51, 1095–1113 ; résumé lu) : sur plus de 700 estimations par marge, la moyenne publiée (0,5) est gonflée par le biais de publication ; après correction et en privilégiant les études quasi expérimentales, l'élasticité de Frisch de la marge intensive tombe à 0,2, celle de la marge extensive devient « minuscule », et une élasticité des heures totales d'environ 0,25 est « la plus cohérente avec les données ». Dans le modèle standard, l'élasticité de Frisch majore l'élasticité compensée (hicksienne) que le moteur utilise : 0,25 est donc plutôt un plafond qu'un plancher pour cette mesure.
- Les chiffres de la section 2 qui justifiaient 0,40 (Chetty et al. 0,51–0,56 ; Davis et Henrekson 0,34–0,44 ; Prescott) ne sont pas corrigés du biais de publication, et les comparaisons entre pays prêtent aux impôts des écarts que d'autres attribuent à la réglementation (Alesina, Glaeser et Sacerdote 2005). Ils fixent désormais le haut de la fourchette (0,40), pas le centre.
- Bas 0,15 : hommes d'âge actif 0,05–0,15 (Bargain, Orsini et Peichl 2014, lu via une synthèse secondaire, non relu directement) et élasticité totale du CBO (0,19).
- Contrôle de cohérence (illustratif, pas une cible de calibrage) : ramener le coin fiscal moyen français au niveau moyen de l'UE-22 (47,2 % → 41,7 %, OCDE *Taxing Wages*) donne Δ ln(1 − T) ≈ 9,9 %, soit +2,5 % de PIB à long terme avec e_L = 0,25 (contre +4,0 % avec 0,40).

**Effets dans le moteur** (tests mis à jour) :

| Levier | σ bas / central / haut (% du PIB par point) — avant | après |
|---|---|---|
| Cotisations patronales, +1 pt | −0,15 / −0,29 / −0,40 | −0,11 / **−0,18** / −0,29 |
| CSG, +1 pt (révisé, section 11) | −0,19 / −0,38 / −0,52 | −0,14 / **−0,24** / −0,38 |
| TVA taux normal, +1 pt | −0,10 / −0,19 / −0,27 | −0,07 / **−0,12** / −0,19 |
| IR, +1 % du produit (révisé, section 9) | −0,042 / −0,084 / −0,116 | −0,032 / **−0,053** / −0,084 |
| IS, +1 pt | inchangé (ne dépend pas de e_L) | −0,02 / −0,04 / −0,09 |

- Par point de PIB de coût statique, la baisse des cotisations patronales passe de 1,19 à 0,74 % du PIB ; celle de la TVA de 0,77 à 0,48 (la section 4 donnait 0,79 ; le calcul avec σ = −0,194 et 7,5 Md€ par point sur un PIB de 2 991 Md€ donne 0,77).
- **IR** (*chiffres antérieurs au 23 déc. 2026, voir section 9*) : le seuil de rentabilité reste vers e_L ≈ 0,36 (mode Day 1). Au nouveau centre, une hausse de 1 % du produit de l'IR rapporte +0,53 Md€ au solde primaire en 2056 (contre −0,24 Md€) ; elle ne coûte qu'au haut de la fourchette (0,40). θ_réel de l'IR tombe à 0,26 < θ_IR = 0,35 : l'incohérence relevée en question 4 (part réelle supérieure à la réponse totale) disparaît au cas central du mode Day 1.
- **θ_non_réel** au cas central : cotisations 0,090 (contre 0,050), CSG 0,012 (contre 0 ; 0,003 depuis le 25 déc. 2026, section 11), IR 0,097 (contre 0) ; TVA et IS inchangés.
- **Laffer** (section 5) : avec e_L = 0,25, T* = 80 % ; une baisse des impôts sur le travail s'autofinance à long terme à 35 % (T = 58,2 %) ou 46 % (T ≈ 65 %, avec la consommation), un peu sous les 54 % de Trabandt et Uhlig (2011, UE-14), dont le modèle suppose une élasticité plus forte.
- L'effet d'offre σ (E5) se calcule avec e_L dans tous les modes, Day 2b compris : la baisse de σ y vaut aussi. En mode microsimulé Day 2b (policyengine-fr, défaut), θ et θ_réel de l'IR et de la CSG viennent de l'instantané de microsimulation (élasticités par tranche ; pour l'IR, seulement θ_réel depuis le 24 déc. 2026, l'évitement étant fixé à 10 %) ; les chiffres d'IR ci-dessus (seuil de rentabilité, θ_réel, θ_non_réel) sont ceux du mode Day 1 (`mc=off`).

## Sources

- CBO, *Dynamic Scoring at CBO* : élasticité totale 0,19 (substitution 0,24, revenu −0,05).
- Chetty, Guren, Manoli & Weber (2011), *AER* 101(3), 471–475.
- Davis & Henrekson (2004), NBER WP 10509.
- Ohanian, Raffo & Rogerson (2008), *Journal of Monetary Economics* 55(8), 1353–1362.
- Prescott (2004), FRB Minneapolis *Quarterly Review* 28(1) ; Alesina, Glaeser & Sacerdote (2005), *NBER Macroeconomics Annual*.
- Keane & Rogerson (2012), *JEL* 50(2), 464–476 ; (2015), *Annual Review of Economics* 7, 89–117.
- Trabandt & Uhlig (2011), *Journal of Monetary Economics* 58(4), 305–327.
- Elminejad, Havranek, Horvath & Irsova (2023), *Review of Economic Dynamics* 51, 1095–1113 (résumé lu).
- Bargain, Orsini & Peichl (2014), *Journal of Human Resources* 49(3), 723–838 (via synthèse secondaire).
- BOFiP, actualité du 12 août 2026 (contribution exceptionnelle) ; Legifiscal (taux global).
- Tax Foundation, *Capital Allowances in Europe 2025*.
- Insee, comptes nationaux 2025 (taux de marge des SNF ; compte des sociétés et entrepreneurs non financiers) ; Insee Analyses sur la réforme du taux d'IS.
- Cour des comptes, exécution du budget 2013 (via MoneyVox) ; comité d'évaluation des réformes de la fiscalité du capital (France Stratégie).
- OCDE, *Taxing Wages 2026* (dans `params.js`).
- DGFiP, statistiques de l'impôt 2026 (via MoneyVox) ; FIPECO, fiche IR-CSG ; Vie-publique, IR 2025.

## 9. Mise à jour du 23 décembre 2026 : σ de l'IR = −0,038 (−0,015 / −0,069)

Décision de Patrick, après la comparaison avec Mésange. Formule : `σ = −100 × part_actifs × Σ_i (Z_i / Z) × e_i × 0,01 × τ_i × 0,738 / net_i`.

- **Base** : 0,738 euro imposable par euro brut et 20,9 % de prélèvements hors IR, déduits du salaire net marginal de l'OCDE (57 % à 30 %), de la CSG-CRDS sur 98,25 % du brut et de l'abattement de 10 %. Appliquer ces taux du salaire moyen aux tranches à 41 et 45 % est une approximation.
- **Élasticité** : `e_i = min(e_L, ETI_i)`, et au plus 0,20 à 45 % (Piketty, Saez et Stantcheva).

| Tranche | Part du revenu | Δ ln(net) pour +1 % | e bas / central / haut |
|---|---|---|---|
| 11 % | 41,6 % | 0,114 % | 0,01 / 0,20 / 0,39 |
| 30 % | 41,6 % | 0,388 % | 0,08 / 0,20 / 0,39 |
| 41 % | 6,5 % | 0,619 % | 0,15 / 0,25 / 0,40 |
| 45 % | 2,0 % | 0,773 % | 0,15 / 0,20 / 0,20 |

Total central : 0,2 × (0,416 × 0,114 + 0,416 × 0,388 + 0,020 × 0,773) + 0,25 × 0,065 × 0,619 = 0,055 ; × 0,689 = **0,038**.

Le θ de l'IR (part de recette perdue) garde sa base et ses élasticités ; seule sa part réelle suit les nouvelles élasticités par tranche.

## 10. Mise à jour du 24 décembre 2026 : σ de l'IS = −0,10 par point (−0,04 / −0,20)

**Pourquoi.** Le calcul par le coût d'usage du capital donnait −0,04. Une revue de littérature (23 déc. 2026, `docs/CORPORATE_TAX_EFFECT.md` de `france-2040-sim`) conclut que c'est le bas de la fourchette défendable, pas son centre. Patrick a retenu 0,10 pour `france-2040-sim` le 23 décembre, et l'a confirmé pour ce simulateur le 24 ; les deux utilisent la même valeur.

**Ce que le calcul oubliait.**

| Étape (ε_K = 0,5, investissement financé par fonds propres) | % du PIB par point |
|---|---|
| Ancienne formule : 0,18 × 0,5 × 0,43 % | 0,039 |
| + un capital moins cher augmente la production, qui demande à nouveau du capital | 0,056 |
| + il augmente les salaires, donc le travail (élasticité 0,25) | 0,084 |
| + investissement étranger (× 1,25, rapport tiré de l'étude du fisc britannique) | **0,105** |
| Même calcul, un tiers financé par la dette | 0,086 |

**Ce que trouvent les études**, ramené à un point d'IS français (2,6 Md€, 0,085 % du PIB) :

| Étude | % du PIB par point |
|---|---|
| Kennedy et al. (2024), déclarations fiscales américaines | 0,03 (intervalle comprenant zéro) |
| OCDE, document de travail 1765 (2023), via le Sénat | 0,03 |
| Chodorow-Reich, Zidar et Zwick (2024), États-Unis | 0,08 |
| HM Revenue & Customs (2013), Royaume-Uni | 0,10 à 0,13 |
| Conseil allemand des experts économiques (2025) | 0,19 à 0,27 |
| Mésange, variante IS (France) | 0,22 à 0,24 |

La médiane, avec le calcul complété, est d'environ 0,10. L'incertitude reste forte : les conversions sont les nôtres, et deux études ont été lues à travers un autre document. **Un effet nul reste possible** : la méta-analyse de Gechert et Heimberger (2022, 441 estimations tirées de 42 études) ne peut pas l'écarter une fois corrigé le biais de publication. Elle n'est pas dans le tableau, car elle mesure un effet sur la croissance annuelle, pas sur le niveau du PIB. La borne basse (0,04) est donc proche de ce résultat, sans l'atteindre.

**Conséquences.**
- Une baisse de 5 points (13 Md€ par an) augmente le PIB de 0,50 % à long terme, au lieu de 0,19 %. La croissance rembourse environ la moitié de son coût (0,10 % × 2 991 × 0,436 = 1,30 Md€ pour 2,6 Md€ par point). Elle ne s'autofinance pas au cas central.
- **Avec un effet fort (−0,20), les conclusions s'inversent.** C'est le cas « haut » du site pour une baisse, et son cas « bas » pour une hausse. Avec les bénéfices ramenés en France, une baisse de 5 points rapporte un peu plus qu'elle ne coûte (108 %, soit +1,1 Md€ par an). Une hausse fait perdre de l'argent : −0,55 Md€ par an pour 1 point, −3,2 pour 5 points. Une hausse d'un point cesse de rapporter à partir de −0,16 environ. Deux des six études ci-dessus atteignent ou dépassent cette valeur, les autres sont en dessous.
- Une hausse de 5 points rapporte 0,09 % du PIB par an au lieu de 0,24 % : sur 0,43 % avant réaction, un quart part avec les bénéfices déplacés à l'étranger (0,10) et la moitié avec la croissance perdue (0,22). Les 0,02 restants viennent du PIB plus bas, auquel le déficit de référence est rapporté.
- **Délai : 16 ans au lieu de 7 (décision de Patrick du 24 décembre 2026).** L'effet commence après 1 an et est complet après 16. Pourquoi 16 : la revue suggère 15 à 20 ans, et dans Mésange 62 % de l'effet est là après 10 ans ; avec 16 ans, le simulateur en donne 60 %. Fourchette : 7 à 20 ans. Conséquence, pour une baisse de 5 points : en 2036, le PIB est plus haut de 0,27 % au lieu de 0,50 %, et le solde primaire plus bas de 0,27 point au lieu de 0,16. En 2056, le PIB et le solde primaire sont les mêmes, mais la dette est plus haute de 4 points (+19,5 points de PIB au lieu de +15,3), à cause des intérêts accumulés.
- Le plafond de 0,15 par point est supprimé : sa source ne le justifie pas (c'était un calcul de Gemini, pas un résultat de Gechert et Heimberger).

## 11. Mise à jour du 25 décembre 2026 : σ de la CSG = −0,34 (−0,20 / −0,54)

**Pourquoi.** La formule part du salaire d'un salarié : un point de CSG lui prend 0,9825 × 0,778 = 0,76 % de son salaire brut, dont il garde 57 %. Ce résultat était ensuite multiplié par la part de la CSG payée sur les revenus d'activité (70,4 %). C'était une erreur : que les retraités paient aussi la CSG ne change pas ce qu'elle coûte à un salarié. Décision de Patrick du 25 décembre 2026.

**Calcul à la main** : 100 × 0,25 × 0,01 × 0,9825 × 0,778 / 0,57 = **0,335 %** du PIB par point (avant : × 0,704 = 0,236 %).

**Ce qui garde la part de 70,4 %** : l'effet sur le chômage. Il part du rendement total de la CSG (17 Md€ par point), dont seule la part des salariés pèse sur le coin fiscal. Contrôle : 17 × 0,704 × 0,778 / 1 536 = 0,61 point, proche du calcul par salarié, 0,9825 × 0,778 / 1,364 = 0,56. Sans la part, on aurait 0,86.

**Recoupement avec Mésange** (CSG −1 point) : +0,49 % de PIB avec l'effet sur l'emploi, contre +0,45 % à 10 ans et +0,50 % à long terme. Avant : +0,39 %.

| +1 point de CSG, réglages par défaut, bas / central / haut | Avant | Après |
|---|---|---|
| PIB en 2056 | −0,69 / −0,39 / −0,22 % | −0,85 / **−0,49** / −0,28 % |
| Solde primaire en 2056, points de PIB | 0,18 / 0,32 / 0,44 | 0,10 / **0,28** / 0,41 |

L'effet de la première année et la trajectoire sans réforme ne changent pas.

**Une baisse de CSG coûte donc moins.** −1 point, solde primaire en 2056 : −0,42 / −0,26 / 0,00 point de PIB (avant : −0,45 / −0,31 / −0,07). Au cas haut, le plus favorable, elle s'autofinance presque : elle ne pèse plus en part de PIB, mais coûte encore environ 1,2 Md€ par an (à PIB de 2025).

**Asymétrie à connaître avec l'IR.** L'IR garde une pondération semblable (68,9 %, section 9), qui n'est pas plus juste en soi. Elle y est à peu près compensée : avec des élasticités limitées aux heures (0,15 à 0,18), justifiées si l'emploi est compté à part, on retrouve le même σ sans pondération (`docs/INCOME_TAX_RESPONSE.md` de `france-2040-sim`, §6, point 4). Le même argument appliqué à la CSG donnerait 0,20 à 0,24, proche de l'ancienne valeur. On ne le retient pas ici, car les cotisations patronales et la TVA utilisent aussi 0,25 sans pondération : baisser l'élasticité devrait se décider pour tous les impôts sur le travail ensemble.
