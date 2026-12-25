# Gains de l'intelligence artificielle, énergie et permis industriels

Repris de `france-2040-sim` le 25 décembre 2026, avec les mêmes valeurs. Étude détaillée : `docs/AI_CAPTURE.md` de ce dépôt.

**Les gains de l'IA ne sont pas comptés par défaut.** À notre connaissance, aucune projection officielle française ne les compte (décision du
24 décembre 2026). Le lecteur peut les ajouter, avec trois ampleurs. Ils comptent alors **avec et sans mesures**.

## Calcul

`gain de l'année = pointe × part obtenue par la France × courbe en cloche autour de 2033`, cumulé jusqu'en 2044. Le niveau de PIB gagné reste
ensuite acquis ; la croissance de long terme ne change pas. L'effet sur les recettes suit la même règle que les autres effets d'offre.

- **Pointe** (pays les plus avancés) : 0,10, 0,30 ou 0,65 point de croissance par an.
- **Part obtenue par la France** : 62 % aujourd'hui, 73,5 % avec la réforme complète de l'énergie et des permis, 85 % au plus.
  Aucune source ne donne ces parts : ce sont des hypothèses.

**Exemple.** Cas central, sans réforme : 10 années de pointe × 0,30 × 62 % ≈ 1,9 % de PIB, dont 1,8 % obtenus en 2040.

## Résultats, sans autre mesure

| Gains de l'IA | Réforme énergie et permis | PIB en 2040, % | Dette en 2040, % du PIB | Solde en 2040, % du PIB | Crise de la dette (panique) |
|---|---|---|---|---|---|
| Non comptés | non | 0 | 170,9 | −10,5 | 2049 (2044) |
| Non comptés | oui | 0,1 | 170,2 | −10,4 | 2050 (2044) |
| Prudents | non | 0,6 | 167,3 | −10,0 | 2050 (2044) |
| Prudents | oui | 0,8 | 165,9 | −9,8 | 2051 (2044) |
| Centraux | non | 1,8 | 160,2 | −9,0 | 2052 (2046) |
| Centraux | oui | 2,2 | 157,6 | −8,7 | 2053 (2046) |
| Ambitieux | non | 3,9 | 148,4 | −7,4 | 2056 (2049) |
| Ambitieux | oui | 4,7 | 143,8 | −6,7 | aucune avant 2057 (2051) |

L'IA retarde la crise de quelques années. Seule l'ampleur la plus forte, avec la réforme, l'évite d'ici 2056.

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
