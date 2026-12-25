# Passage à la capitalisation (variante chilienne)

Repris de `france-2040-sim`, lui-même calé sur CapiModel (réforme `chili_finance`, version `b4ca178`). Étude détaillée :
`docs/PENSION_TRANSITION_CALIBRATION.md` de `france-2040-sim`.

## Ce que fait la mesure

Dès 2027, les cotisations retraite vont sur des comptes individuels. L'État continue de verser les pensions déjà acquises : c'est le **coût de la
bascule**. Une partie de l'argent des comptes est **prélevée** pour le rembourser (30 % des versements, 2,5 % du capital par an, une part des gains).
Les deux se règlent séparément, pour voir ce que chacun pèse.

## Calcul

`cotisations(année) = 356,4 Md€ × PIB(année) / PIB(2026) × 0,9961^(année − 2026)`

`coût = cotisations × part de l'année` ; `prélèvements = cotisations × part de l'année` (parts : `capi.cout` et `capi.prelevements`).

**Exemple, 2040.** PIB 2026 = 1 → 1,496. Cotisations : 356,4 × 1,496 × 0,9961¹⁴ = 505 Md€. Coût : 505 × 0,942 = 476. Prélèvements : 505 × 0,903 = 456.
**Il reste 20 Md€ à emprunter cette année-là**, contre 345 en 2027.

| Md€ courants | 2027 | 2032 | 2040 | 2050 | 2056 |
|---|---|---|---|---|---|
| Coût de la bascule | −354 | −399 | −476 | −523 | −423 |
| Prélèvements sur les comptes | +9 | +354 | +456 | +544 | +519 |
| Net pour l'État | −345 | −45 | −20 | +21 | +96 |

## Résultats, avec Équinoxe 2025 et rien d'autre

| Dette, % du PIB | 2027 | 2032 | 2040 | Crise de la dette (panique) |
|---|---|---|---|---|
| Équinoxe 2025 seul | 119,8 | 133,5 | 169,6 | 2050 (2044) |
| Équinoxe 2025 et capitalisation | 130,6 | 167,5 | 227,9 | 2042 (2036) |

`france-2040-sim` trouve 130,6, 167,1 et 224,9. Il ne compte pas encore la baisse des taxes sur les énergies fossiles ; sans elle, ce simulateur donne 130,6, 167,2 et 225,2 :
les deux moteurs concordent. **Seule, la bascule avance la crise de huit ans** : l'argent emprunté les
premières années coûte plus cher en intérêts que ce que les prélèvements rapportent ensuite. Elle ne se conçoit qu'avec d'autres économies ou un impôt
dédié, que le lecteur peut ajouter avec les leviers de TVA et de CSG.

## Limites

1. **Flux fixes.** Ils viennent d'un seul calcul de CapiModel. Un autre rendement, une autre démographie ou un autre taux de prélèvement demandent un nouveau
   calage ; aucune fourchette n'est donc donnée. C'est la principale faiblesse.
2. **Jusqu'en 2056 seulement.** Le coût continue ensuite de baisser ; selon `france-2040-sim`, la dette de bascule est remboursée vers 2072.
   Les prélèvements ne sont pas limités à la dette qui reste à rembourser : sans effet d'ici 2056, mais à ajouter si l'horizon est allongé.
3. **Aucun effet sur le PIB.** Une épargne plus élevée pourrait en avoir un ; il n'est pas chiffré.
   Les flux repris supposent pourtant plus d'emploi : dans CapiModel, cette réforme porte le taux d'emploi à 75,9 % en huit ans, ce qui augmente les
   cotisations. Ici, le PIB ne suit pas : les deux modèles ne sont pas tout à fait cohérents sur ce point.
4. **Ventes de HLM non reprises.** Elles réduisent la dette sans améliorer le déficit, ce que ce moteur ne sait pas encore faire.
5. **Variante suédoise non reprise.** Son coût dans `france-2040-sim` repose sur un chiffre sans source.
6. La mesure s'ajoute à Équinoxe 2025 ; elle ne le contient pas. Avec un âge légal ou une indexation différents, les économies ne sont pas recalculées sur
   les pensions qui restent à verser.
