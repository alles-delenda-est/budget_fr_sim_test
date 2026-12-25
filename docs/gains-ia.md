# Gains de l'intelligence artificielle, énergie et permis industriels

Repris de `france-2040-sim` le 25 décembre 2026. Une valeur a changé depuis : la part obtenue par la France (72 % au lieu de 62), à reprendre là-bas. Étude détaillée : `docs/AI_CAPTURE.md` de ce dépôt.

**Les gains de l'IA ne sont pas comptés par défaut.** À notre connaissance, aucune projection officielle française ne les compte (décision du
24 décembre 2026). Le lecteur peut les ajouter, avec trois ampleurs. Ils comptent alors **avec et sans mesures**.

## Calcul

`gain de l'année = pointe × part obtenue par la France × courbe en cloche autour de 2033`, cumulé jusqu'en 2044. Le niveau de PIB gagné reste
ensuite acquis ; la croissance de long terme ne change pas. L'effet sur les recettes suit la même règle que les autres effets d'offre.

- **Pointe** (pays les plus avancés) : 0,10, 0,30 ou 0,65 point de croissance par an.
- **Part obtenue par la France** : 72 % aujourd'hui (62 à 82), 78,5 % avec la réforme complète de l'énergie et des permis, 85 % au plus.
  Le 72 % vient de l'OCDE (tableau ci-dessous). Le plafond et l'effet de la réforme restent des hypothèses sans source.

| Adoption de l'IA (OCDE, 2025) | France | États-Unis | Rapport |
|---|---|---|---|
| Lente, comme l'électricité | 0,253 | 0,410 | 62 % |
| **Moyenne, comme internet** | **0,717** | **0,993** | **72 %** |
| Rapide, comme le téléphone mobile | 1,051 | 1,282 | 82 % |

Gains de productivité du travail, en points par an pendant dix ans. Dans les cas moyen et rapide, l'OCDE suppose aussi une IA plus capable. Valeurs mesurées sur la figure 2 de la
[note SUERF n° 1283](https://www.suerf.org/publications/suerf-policy-notes-and-briefs/macroeconomic-productivity-gains-from-artificial-intelligence-in-g7-economies/)
des auteurs (Filippucci, Gal, Laengle et Schief), à environ 0,01 point près (le rapport du cas lent peut donc aller de 57 à 65 %) : le texte ne les donne pas, et le rapport complet n'a pas pu être lu. Seul le **rapport**
entre les deux pays est repris : la pointe de gains (0,10 à 0,65 point) reste celle du modèle, plus basse que celle de l'OCDE. Jusqu'au 25 décembre 2026, la part était de 62 %, sans source.

**Exemple.** Cas central, sans réforme : 10 années de pointe × 0,30 × 72 % ≈ 2,2 % de PIB, dont 2,1 % obtenus en 2040.

## Résultats, sans autre mesure

| Gains de l'IA | Réforme énergie et permis | PIB en 2040, % | Dette en 2040, % du PIB | Solde en 2040, % du PIB | Crise de la dette (panique) |
|---|---|---|---|---|---|
| Non comptés | non | 0 | 173,4 | −11,0 | 2049 (2043) |
| Non comptés | oui | 0,1 | 172,7 | −10,9 | 2049 (2043) |
| Prudents | non | 0,7 | 169,2 | −10,4 | 2050 (2044) |
| Prudents | oui | 0,9 | 168,1 | −10,2 | 2050 (2044) |
| Centraux | non | 2,1 | 161,0 | −9,2 | 2052 (2045) |
| Centraux | oui | 2,4 | 159,2 | −9,0 | 2052 (2046) |
| Ambitieux | non | 4,5 | 147,3 | −7,3 | 2056 (2049) |
| Ambitieux | oui | 5,0 | 144,4 | −6,9 | aucune avant 2057 (2050) |

L'IA retarde la crise de quelques années. Seule l'ampleur la plus forte, avec la réforme, l'évite d'ici 2056, et seulement si les marchés ne paniquent pas.

## Réforme de l'énergie et des permis

Raccordements et permis industriels plus rapides, nucléaire. Hors IA : +0,10 % de PIB à terme (0 à 0,30), en huit ans. **Aucune étude ne chiffre cette
réforme** ; c'est une valeur choisie. Aucun coût pour l'État n'est compté : à préciser avant d'en tirer une conclusion.

## Limites

La réforme de l'énergie et des permis relève la part obtenue par la France dès le début, sans attendre qu'elle soit en place. C'est un choix repris de
`france-2040-sim`, un peu favorable : avec la montée en charge de la réforme (huit ans), le gain supplémentaire de 2040 serait plus faible d'environ un cinquième.

**Recettes peut-être surestimées.** Chaque point de PIB gagné rapporte 0,436 point de recettes, comme pour les autres effets d'offre. Si l'IA profite
surtout au capital et que celui-ci est moins taxé que le travail, l'État en tirerait moins. Acemoglu (*Economic Policy*, 2025, lu dans le résumé) prévoit que l'IA creusera
l'écart entre revenus du capital et du travail. Cet effet n'est pas chiffré. La borne basse du paramètre (`fisc.eps_offre` = 0,34)
permet de tester un retour plus faible, même si elle a été choisie pour une autre raison.

`france-2040-sim` relève aussi la part obtenue par la France avec la réforme des règles de licenciement (poids 0,325). Ce levier n'est pas encore actif
ici : son poids sera ajouté avec lui.
