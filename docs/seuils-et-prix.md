# Les seuils des impôts suivent les prix, pas les salaires (D17)

Décision de Patrick du 31 décembre 2026 : dans la trajectoire sans réforme, les seuils suivent la règle de la loi ou l'usage budgétaire. L'hypothèse
d'avant (tout suit les salaires, donc les recettes suivent le PIB) reste la borne basse.

## Ce qui suit quoi

| Montant | Suit | Base |
|---|---|---|
| Barème de l'impôt sur le revenu, plafonds, décote | les prix | usage de chaque loi de finances, pas une règle permanente ; il n'a pas été suivi pour les impôts de 2012 et 2013 |
| Seuils de CSG des retraités | les prix | code de la sécurité sociale |
| Prestations sociales, pensions de base | les prix | code de la sécurité sociale, art. L161-25 et L161-23-1 |
| SMIC, donc seuils des allègements de cotisations | les prix, plus la moitié du gain de pouvoir d'achat du salaire horaire ouvrier et employé | code du travail ; coups de pouce non comptés |
| Contribution sur les hauts revenus (250 000 €), IFI (1,3 M€), micro-foncier et quelques autres | les prix ici ; **gelés en euros dans la loi**, certains depuis plus de dix ans | simplification : le gain est un peu sous-estimé |
| Plafond de la sécurité sociale | les salaires | code de la sécurité sociale, art. L241-3 et D242-17 |
| Valeurs locatives des logements (taxe foncière) | les prix | code général des impôts, art. 1518 bis |

Quand les salaires montent plus vite que les prix, l'impôt sur le revenu rapporte donc une part croissante du PIB, et les allègements de cotisations près du
SMIC coûtent moins.

## Combien

**Méthode 1, ménage par ménage** (`france-2040-sim`, un tirage de 10 000 ménages, droit de `policyengine-fr`), par rapport à des seuils qui suivent les salaires :

| Md€ de 2026 | 2030 | 2035 | 2040 | 2048 | 2056 |
|---|---|---|---|---|---|
| Impôt sur le revenu | 3,9 | 9,3 | 15,2 | 24,4 | 35,3 |
| CSG, contributions sur la fortune et les hauts revenus | 0,5 | 1,1 | 1,8 | 3,6 | 5,8 |
| Cotisations des employeurs (allègements plus faibles) | 2,6 | 6,2 | 9,9 | 15,7 | 21,6 |
| **Total, % du PIB du simulateur** | **0,22** | **0,51** | **0,78** | **1,15** | **1,51** |

Soit +0,050 à +0,056 point de PIB par an. Le salaire réel y monte de 0,7 % par an, le PIB de 1,05 % : l'emploi fait la différence. On en retire :

- la TVA perdue parce que les ménages ont moins à dépenser : 0,004 ;
- les impôts qui suivent les prix alors que le PIB va plus vite. **Ordre de grandeur, pas une mesure** : taxe foncière (1,8 % du PIB, bases en volume
  supposées à +0,8 % par an contre 1,05 % pour le PIB) 0,0045 ; tabac, alcool et électricité (environ 1 % du PIB, volumes supposés stables) 0,0105.

**0,053 − 0,004 − 0,015 = 0,034 point de PIB par an.**

**Méthode 2, le passé.** De 1990 à 2019, les prélèvements obligatoires ont augmenté, hors mesures nouvelles, de 1,04 % quand le PIB en valeur augmentait de 1 %
(FIPECO, « L'évolution des prélèvements obligatoires depuis 30 ans », 11 juin 2020, chiffre vérifié dans l'original par la revue Gemini du 31 déc. 2026 ; le relèvement du barème avec les prix n'y
compte pas comme une mesure nouvelle, comme ici). `0,04 × 2,9 % × 43,6 % = 0,05 point par an`.

**Retenu : 0,04** (`ref.derive.recettes`), entre les deux méthodes, qui sont indépendantes. Bas : 0, les seuils suivent les salaires. Haut : 0,07, tous suivent
les prix, SMIC et plafond compris (0,066 à 0,075), sans rien en retirer. Statut : estimé (analyse interne).

## Ce que cela change, sans réforme

| | Bas : 0 (avant) | **Retenu : 0,04** | Haut : 0,07 |
|---|---|---|---|
| Recettes en plus en 2040, % du PIB | 0 | 0,48 | 0,84 |
| Dette 2036, % du PIB | 150,7 | **149,2** | 148,0 |
| Dette 2040, % du PIB | 173,4 | **169,8** | 167,1 |
| Crise de la dette (panique) | 2049 (2043) | **2050 (2044)** | 2051 (2044) |

La hausse commence en 2029 : jusqu'en 2028, le déficit est celui de la Commission européenne, qui la contient déjà. Le gain net va pour 70 % à l'État
(impôt sur le revenu, moins sa part de TVA et l'accise sur l'électricité) et pour 40 % à la sécurité sociale (cotisations et CSG, moins le tabac et l'alcool) ; les
collectivités en perdent 10 % (taxe foncière). Répartition arrondie, tirée des montants ci-dessus.

## Ce qui n'est pas ajouté

- **Les prestations qui prennent du retard sur les salaires** (13 Md€ d'économies en 2040 dans la méthode 1). La dérive des autres dépenses
  (`ref.derive.b_autres`) vient des dépenses passées, qui contiennent déjà ce retard : l'ajouter compterait deux fois la même économie.
- **L'effet de cette hausse d'impôt sur l'emploi et le PIB.** Elle est lente et la croissance de référence, tirée des prévisionnistes, est supposée la contenir.

## Limites

- Un gouvernement peut relever le barème plus que les prix, et l'a fait : baisses d'impôt de 2015-2017 et de 2020. La trajectoire dit ce qui arrive si personne
  ne décide rien, pas ce qui est probable.
- La hausse suit la croissance des salaires réels. Elle est ici constante, même si le lecteur choisit une croissance plus faible.
- **Le levier de l'impôt sur le revenu ne suit pas.** Son rendement reste une part fixe du PIB, alors que l'impôt grossit : une baisse de 10 % devrait coûter environ
  13 % de plus en 2040 et 30 % de plus en 2056. `france-2040-sim`, qui recalcule l'impôt des ménages chaque année, le compte.
- Dans la méthode 1, tous les salaires montent au même rythme, plus vite que le SMIC : ceux qui sont payés au SMIC en sortent peu à peu. Une partie du gain sur les
  allègements de cotisations (peut-être 3 Md€ sur 10 en 2040) en vient et pourrait ne pas se produire.
- Les taxes sur les carburants ont leur propre baisse (D16) ; la méthode 2 la contient en partie, ce qui rend 0,05 un peu prudent.
