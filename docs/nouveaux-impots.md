# Nouveaux impôts : énergie, successions et fortune, niches fiscales

Quinze leviers ajoutés le 25 décembre 2026. Ce document donne les sources, les calculs et les limites.

**À retenir.** Les montants avant réaction viennent surtout de documents officiels. Les **réactions des contribuables** et les
**effets sur le PIB** sont presque tous des **choix raisonnés**, pas des estimations publiées. Le lecteur peut prendre le bas ou le
haut des fourchettes de réaction avec l'option « Réactions des contribuables » (sauf pour la CSG, dont la réaction vient, par défaut, de la microsimulation). Les effets sur le PIB suivent l'option
« Cas des effets d'offre ».

## Résultats

Chaque mesure seule, en Md€ de 2025 (même part du PIB). « Net » : après réaction et, pour l'énergie, pensions indexées sur les prix ;
l'effet du PIB sur les autres recettes n'est pas compris. PIB : hypothèse centrale, puis bas et haut.

| Mesure | Réglage | Avant réaction | Net en 2027 / 2031 / 2036 / 2056 | Net en 2036, réactions fortes à faibles | PIB en 2056, % |
|---|---|---|---|---|---|
| Taxe carbone sur les carburants et le gaz | +10 € par tonne de CO₂ | 1,70 | 1,32 / 0,83 / 0,61 / 0,28 | 0,37 à 0,74 | −0,02 (−0,03 à −0,01) |
| Accise sur l'électricité | +5 € par MWh | 1,55 | 1,41 / 1,20 / 1,15 / 1,15 | 1,01 à 1,29 | −0,04 (−0,05 à −0,02) |
| Fin des tarifs réduits sur le gazole professionnel | +100 % supprimé | 2,79 | 2,24 / 1,86 / 1,51 / 0,94 | 1,20 à 1,89 | −0,03 (−0,04 à −0,02) |
| Droits de succession et de donation | +10 % du produit | 2,12 | 0,74 / 1,91 / 2,01 / 2,20 | 1,54 à 2,25 | 0,00 (−0,05 à 0,02) |
| Abattement par enfant sur les successions | +50 milliers d'euros | −1,75 | −0,68 / −1,76 / −1,85 / −2,03 | −1,66 à −1,95 | 0,00 (−0,03 à 0,05) |
| Pacte Dutreil : baisse de l'exonération | +25 points (de 75 %) | 1,30 | 0,37 / 0,97 / 1,02 / 1,11 | 0,58 à 1,31 | 0,00 (−0,10 à 0,05) |
| Assurance-vie transmise : barème des successions | oui | 1,25 | 0,41 / 1,06 / 1,12 / 1,22 | 0,84 à 1,26 | 0,00 (−0,02 à 0,01) |
| Impôt sur la fortune immobilière (IFI) | +10 % du produit | 0,28 | 0,25 / 0,25 / 0,25 / 0,25 | 0,21 à 0,27 | 0,00 (−0,01 à 0,00) |
| Retour de l'impôt sur la fortune de 2017 (ISF) | oui | 4,50 | 3,37 / 3,34 / 3,31 / 3,18 | 2,43 à 3,97 | −0,05 (−0,50 à 0,00) |
| Impôt minimal de 2 % sur les patrimoines de plus de 100 M€ | oui | 20,00 | 7,92 / 7,61 / 7,24 / 5,92 | 3,62 à 13,57 | −0,20 (−1,00 à 0,00) |
| Impôt minimal de 0,5 % sur les patrimoines de plus de 2 M€ | oui | 2,10 | 1,47 / 1,45 / 1,43 / 1,34 | 1,02 à 1,73 | −0,01 (−0,05 à 0,00) |
| Crédit d'impôt recherche | +10 % supprimé | 0,73 | 0,69 / 0,69 / 0,69 / 0,69 | 0,62 à 0,73 | −0,05 (−0,19 à 0,00) |
| Crédit d'impôt pour les services à domicile | +10 % supprimé | 0,69 | 0,55 / 0,55 / 0,55 / 0,55 | 0,34 à 0,69 | 0,00 (−0,02 à 0,00) |
| Exonération d'impôt des heures supplémentaires | +10 % supprimé | 0,22 | 0,21 / 0,21 / 0,21 / 0,21 | 0,19 à 0,22 | 0,00 (−0,01 à 0,00) |
| Réduction d'impôt pour les dons des particuliers | +10 % supprimé | 0,22 | 0,22 / 0,22 / 0,22 / 0,22 | 0,20 à 0,22 | 0,00 (0,00 à 0,00) |

## Calcul

`net(t) = montant × assiette(t) × (1 − réaction(t))`

- **Assiette.** Elle suit le PIB, sauf dans trois cas.
  - *Énergies fossiles.* Le volume taxé baisse (`assiette.fossile`) et le taux suit les prix ; le rendement est divisé par la croissance du PIB
    en volume. Le lecteur choisit entre les politiques actuelles (−19 % en 2036, −38 % en 2050) et les objectifs climatiques (−43 % et −95 %).
  - *Successions.* Elles croissent de 1 % par an de plus que le PIB jusqu'en 2040, puis de 0,5 % jusqu'en 2050 (fourchette : 0 à 2,4 %).
  - *Fortune.* L'impôt réduit la fortune taxée de 0,2 à 1 % par an, selon la mesure.
- **Réaction.** Une part fixe, sauf pour l'énergie : 60 % de la réaction la première année, le reste en dix ans.
- **Pensions et prestations.** La part des taxes sur l'énergie payée par les ménages entre dans les prix, donc dans l'indexation : 20 % de cette part, un an
  plus tard, comme pour la TVA (hypothèse). La hausse de prix est durable : ce coût reste même quand la consommation d'énergie fossile baisse. À long terme,
  une taxe carbone rapporte donc de moins en moins. **Si les objectifs climatiques sont tenus, elle finit par coûter un peu** : pour +10 €, +1,3 Md€ en 2027,
  +0,4 en 2036, −0,2 en 2050. Ce signe dépend de la part de 20 %, qui est supposée.

**Exemple, impôt minimal de 2 %, 2036.** 20 Md€ × (1 − 0,60) × 0,99¹⁰ = 7,2 Md€.

**Exemple, successions +10 %, 2036.** 21,2 × 10 % × 1,01¹¹ × (1 − 0,15) = 2,0 Md€.

**Exemple, taxe carbone +10 €, 2027.** 1,7 × 0,96 / 1,013 × (1 − 0,18) = 1,3 Md€.

## Les impôts existants dans la trajectoire sans réforme

**Les taxes sur les carburants et le gaz fondent : c'est compté depuis le 25 décembre 2026** (décision de Patrick). Elles rapportaient environ 34 Md€ en 2025,
soit 1,14 % du PIB. À partir de 2029, elles suivent la même consommation d'énergies fossiles que la taxe carbone ci-dessus :

`perte(t) = 34 / 2 991 × (assiette 2028 − assiette t)`, l'assiette étant la consommation taxée rapportée au PIB (2025 = 1).

| Recettes en moins, point de PIB | 2031 | 2036 | 2040 | 2050 |
|---|---|---|---|---|
| **Politiques actuelles (retenu)** | **0,10** | **0,22** | **0,31** | **0,50** |
| Objectifs climatiques tenus (choix du lecteur) | 0,16 | 0,41 | 0,59 | 0,95 |

**Exemple, 2050.** Consommation : 62 % de celle de 2025 ; PIB en volume : 1,285 fois celui de 2025 ; assiette = 0,62 / 1,285 = 0,48, contre 0,92 en 2028.
Perte = 1,14 % × (0,92 − 0,48) = 0,50 % du PIB.

Calculé le 25 décembre 2026, avant la hausse des recettes due aux seuils (D17, `docs/seuils-et-prix.md`), qui baisse la dette de 1,5 point en 2036 et de 3,6 en 2040 :

| Sans réforme | Avant | Politiques actuelles | Objectifs climatiques |
|---|---|---|---|
| Dette 2036, % du PIB | 149,6 | 150,7 | 151,6 |
| Dette 2040, % du PIB | 170,9 | 173,4 | 175,5 |
| Crise de la dette (panique) | 2049 (2044) | 2049 (2043) | 2048 (2043) |

Limites :

- **les taux sont supposés suivre les prix.** Gelés en euros à partir de 2028, la perte de 2050 serait de 0,68 point au lieu de 0,50 ;
- la taxe sur l'électricité, qui devrait rapporter un peu plus, n'est pas ajoutée ; la TVA sur les carburants non plus : l'argent sera dépensé ailleurs ;
- la répartition entre État (63 %) et collectivités (37 %) suppose que la taxe sur le gaz va entièrement à l'État ;
- le rapport du Conseil des prélèvements obligatoires (juin 2026) reprend une perte nette de 7 à 10 Md€ en 2030 et de 15 à 30 Md€ en 2050 (DG Trésor).
  Nous ne l'avons lu qu'à travers la presse. Notre cas central compte une perte plus faible : 3,4 Md€ en 2030 et 12,9 en 2050, en euros de 2025 et par rapport à 2025. Le rapport compte
  sans doute à partir d'une année plus ancienne (33 Md€ en 2019) ; ce point n'a pas pu être vérifié.
- la page Retraites garde toujours les politiques actuelles : elle n'offre pas le choix « objectifs climatiques ».

**Reste hors de la trajectoire :** les droits de succession augmentent plus vite que le PIB, environ 0,15 point de PIB de plus en 2050 avec notre hypothèse centrale.

## Énergie

| Paramètre | Centre (fourchette) | Origine |
|---|---|---|
| +1 €/tCO₂ | 0,17 Md€ (0,14–0,21) | Calcul sur les volumes de 2025. Contrôle : 9,2 Md€ attendus en 2018 pour 44,6 €/t, hors TVA, soit 0,21 ([CPO, 2019](https://www.ccomptes.fr/system/files/2019-09/20190918-rapport-particulier4-CPO-fiscalite-environnementale.pdf)) |
| Réaction, dix ans | 30 % (20–50) | Élasticité × part de la taxe dans le prix, plus les achats à l'étranger |
| +1 €/MWh | 0,31 Md€ (0,27–0,34) | Environ 280 TWh taxés, déduits des recettes |
| Tarifs réduits | 2,87 Md€ de 2026 | [PLF 2026, Voies et moyens, tome II](https://www.assemblee-nationale.fr/dyn/dyn/contenu/visualisation/1087933/file/Voies_et_moyens_Tome_2_2026.pdf) : transport routier 1 178 M€, gazole agricole 1 693 M€ |
| PIB | −0,7 % pour une taxe d'un point de PIB (−0,4 à −1,3) | OFCE, ThreeME (2026) ; CAE, Note 80 (2023). Sans redistribution : si l'argent est rendu, l'effet est proche de zéro |

Volumes à venir : [CPO, *Quel avenir pour la fiscalité de l'énergie ?*, juin 2026](https://www.ccomptes.fr/sites/default/files/2026-06/20260603-Quel-avenir-pour-la-fiscalite-de-l-energie.pdf).
Le marché européen du carbone pour les carburants et le chauffage (ETS2) doit commencer le 1er janvier 2028. Il s'ajoutera à la taxe ; il n'est pas compté.

## Successions

Aucun barème ni abattement ordinaire n'a changé dans les lois de finances pour 2026 et 2027.

| Paramètre | Centre (fourchette) | Origine |
|---|---|---|
| Tous les droits, +1 % | 0,212 Md€ | 21,2 Md€ en 2025 : [Assemblée nationale, rapport général sur le PLF 2027](https://www.assemblee-nationale.fr/dyn/docs/RAPPANR5L17B3291-tI.pdf), lu |
| Réaction | 15 % (5–35) | Transposition de [Goupille-Lebret et Infante (2018)](https://eml.berkeley.edu/~saez/course/goupilleJpubE18.pdf) et de Kopczuk et Slemrod (États-Unis) |
| Abattement, +10 000 € | −0,35 Md€ (−0,2 à −0,5) | Coût de la baisse de 2012, actualisé. Pas de chiffre officiel récent |
| Dutreil, 75 → 50 % | 1,3 Md€ (0,75–1,85) | [Cour des comptes, septembre 2026](https://www.ccomptes.fr/sites/default/files/2026-09/20260921-note-structurelle-Fiscalite-du-patrimoine_1.pdf), lu : « à comportements inchangés » |
| Assurance-vie | 1,25 Md€ | Même note, lu. Le CPO parle d'environ 2 000 successions ; nous n'arrivons pas à retrouver 1,25 Md€ à partir de ce nombre |

La Cour chiffre aussi une baisse de 5 points de tous les taux : 2,1 Md€. Rapporté au produit total, ce chiffre paraît faible ; nous ne l'utilisons pas.

## Fortune

| Mesure | Avant réaction | Réaction | Origine |
|---|---|---|---|
| IFI | 2,8 Md€ en tout | 10 % (5–25) | Même rapport général, lu. L'immobilier ne se déplace pas |
| ISF de 2017 | 4,5 Md€ de plus que l'IFI (4–5,5) | 25 % (10–45) | [Sénat, juin 2026](https://www.senat.fr/fileadmin/cru-1781387320/Commissions/Finances/2025-2026/Controles/Rapport_IR_menages_aises.pdf) ; [CAE, Focus 118](https://cae-eco.fr/static/pdf/Focus_118_emigration_fiscale_250725_v2.pdf). Chiffre de 2022, reporté en 2025 |
| Minimum de 2 % au-delà de 100 M€ | 20 Md€ (15–25) | **60 % (25–80)** | voir ci-dessous |
| Minimum de 0,5 % au-delà de 2 M€ | 2,1 Md€ | 30 % (15–50) | [Assemblée nationale, rapport n° 3056](https://www.assemblee-nationale.fr/dyn/17/rapports/cepat/l17b3056-t1_rapport-enquete.pdf), lu : le ministère retient 1,5 Md€ après réaction |

**Le minimum de 2 % est le point le plus contesté.** Ses défenseurs perdent 20 à 25 % du rendement ([Sénat, rapport n° 689](https://www.senat.fr/rap/l24-689/l24-6891.pdf)) ; la DG Trésor,
citée par le Sénat, arrive à 3,5 à 5,5 Md€, soit environ 75 à 80 % de perte. L'OFCE écrit qu'on « ne peut réellement départager » les deux camps
([Allègre et Timbeau, 2026](https://ife.eco/ofce/wp/2026/6/v0/)). Notre centre, 60 %, est entre les deux et **provisoire**. L'Institut de l'entreprise part d'une assiette
différente : en déduisant l'impôt déjà payé par les entreprises, il trouve environ 5,5 Md€ avant toute réaction. Risque de censure constitutionnelle élevé :
le Conseil constitutionnel n'a admis un taux de 1,8 % qu'avec un plafonnement selon le revenu.

**Un seul de ces impôts à la fois.** L'ISF remplace l'IFI et les deux minimums ; le minimum de 2 % remplace celui de 0,5 %. Leur cumul n'est chiffré nulle part.
L'IFI est sans effet dans les scénarios 3 et 5 de la taxe sur la valeur du sol, qui le remplacent déjà.

**PIB.** Il n'existe pas d'estimation française utilisable, et le signe lui-même est discuté. En Norvège, une étude trouve un effet négatif sur l'investissement
(Berzins et al.), une autre un effet positif sur l'emploi des entreprises familiales (Bjørneby et al.). Après 2018, les évaluations n'ont pas trouvé d'effet positif du
remplacement de l'ISF. Rexecode (−0,5 à −1 point pour l'ISF) et l'Institut de l'entreprise (−1,3 à −1,8 %) supposent les liens au lieu de les mesurer.

## Niches fiscales

Montants de 2025 : même rapport général, lu. Ils ne comptent aucune réaction. L'État affiche 91,9 Md€ de niches pour 2027 ; la Cour des comptes, avec la
convention d'avant 2024, 105,6 Md€ pour 2025.

| Niche | Coût 2025 | Réaction | PIB pour −10 % |
|---|---|---|---|
| Crédit d'impôt recherche | 7,27 Md€ | 5 % (0–15) | −0,05 % (−0,19 à 0) |
| Services à domicile | 6,88 Md€ | 20 % (0–50) | 0 (−0,02 à 0) |
| Heures supplémentaires (impôt seul) | 2,21 Md€ | 5 % (0–15) | 0 (−0,01 à 0) |
| Dons des particuliers | 2,17 Md€ | 0 % (0–10) | 0 |

- **Recherche.** La [CNEPI (2021)](https://www.strategie-plan.gouv.fr/files/files/Publications/2021/0601%20CNEPI/fs-2021-rapport-cnepi-cir-juin.pdf) ne mesure aucun effet sur la valeur ajoutée ; son modèle NEMESIS donne +1,4 % de PIB pour la réforme de 2008.
  Notre centre se place entre les deux, plus près du premier.
- **Services à domicile.** [Cour des comptes (2024)](https://www.ccomptes.fr/sites/default/files/2024-03/20240327-Soutien-Etat-services-a-la-personne.pdf) : effet « quasi-nul sur la création d'emplois ». Exemple : si une heure sur dix disparaît et que 3 € d'allocations par heure s'y ajoutent, 20 % de l'économie est perdue.

**Non retenues :** la « niche Copé » (la Cour craint une perte de recettes), la garde d'enfants (pas d'évaluation), la taxe au tonnage (trop variable), le Pinel (fermé).

## Limites

1. Réactions et effets sur le PIB : choix raisonnés, à confirmer.
2. Énergie : aucun rendement officiel récent.
3. Les mesures se recoupent un peu (successions entre elles, ou impôt minimal et impôt sur le revenu). Les additionner est approximatif.
4. Les effets par niveau de revenu ne sont pas calculés : `policyengine-fr` ne couvre pas encore ces impôts.
5. La loi de finances pour 2027 (promulguée le 31 décembre 2026) plafonne à 1 000 € l'abattement de 10 % sur les pensions, contre 3 000 € dans le projet.
   Gain : 4,1 Md€ par an en régime de croisière, contre 1,1. Le levier « abattement » ne compte plus que ce qui reste à prendre, 1,9 Md€ (décision de Patrick du 1er janvier 2027). La trajectoire
   sans réforme, elle, attend la prochaine prévision de la Commission : le budget final a changé d'autres mesures, et n'ajuster que celle-ci la fausserait. D'ici là,
   environ 3 Md€ par an, 0,1 % du PIB, ne sont comptés ni dans la trajectoire ni dans ce levier.
