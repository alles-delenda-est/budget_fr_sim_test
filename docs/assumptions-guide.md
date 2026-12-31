# Guide des hypothèses en langage clair — où concentrer votre attention

Ce guide résume, sans jargon ni symbole grec, les **354 paramètres** du simulateur : ce qui pèse vraiment sur les chiffres, ce qui relève d'un choix d'expert à valider, et ce qui est déjà solidement établi dans les sources officielles.

---

## Priorité 1 — Les 5 chiffres qui déplacent le plus les courbes

Sur la trajectoire tendancielle (sans réforme), **5 hypothèses** expliquent la quasi-totalité de la fourchette à 10 ans (en points de PIB de dette en 2036). Au-delà, elles déplacent surtout l'année où la dette devrait être restructurée (2050 au centre) :

1. **L'inflation de long terme (`macro.pi.long` — retenu : 1,85 %/an, fourchette 1,3 % à 2,3 %)**
   - *Effet 2036 :* **~12,8 points de PIB d'écart** entre le bas (156,4 %) et le haut (143,6 %) ; restructuration en **2047 ou 2052**.
   - *Pourquoi ça joue autant :* une inflation plus élevée fait monter le PIB en euros courants plus vite que le stock d'ancienne dette émis à taux fixe ; une inflation trop basse pèse mécaniquement sur le ratio dette/PIB.
2. **Le taux d'intérêt de la dette nouvelle, avant la prime de risque (`dette.taux_base` — retenu : 4,0 %, fourchette 3,75 % à 4,4 %)**
   - *Effet 2036 :* **~6,3 points de PIB** (146,8 % à 153,1 %) ; restructuration en **2051 ou 2048**.
   - *Origine :* décision du 24 décembre 2026, entre la moyenne des émissions de 2026 (3,61 %) et les taux de marché de la mi-décembre (environ 4,2 %). C'est un taux, pas une marge : la prime de risque s'y ajoute.
3. **La croissance de fond de l'économie hors inflation (`macro.g.potentielle` — retenu : 1,05 %/an, fourchette 0,85 % à 1,15 %)**
   - *Effet 2036 :* **~3,7 points de PIB** (148,0 % à 151,7 %) ; restructuration en **2050 ou 2049**.
   - *Origine :* médiane d'automne 2026 du FMI, de l'OCDE, de la Banque de France et de la Commission européenne.
4. **La tendance spontanée des dépenses hors retraites et santé (`ref.derive.b_autres` — retenu : +0,03 pt de PIB/an, fourchette 0 à +0,09)**
   - *Effet 2036 :* **~3,5 points de PIB d'écart** (148,0 % à 151,5 %) ; restructuration en **2051 ou 2048**.
   - *Pourquoi ça joue autant :* estime de combien les « autres dépenses » (État, collectivités, aides, investissement) augmentent sans mesure nouvelle. Le chiffre est calculé directement sur les séries Eurostat 1995–2024 (médiane à 0,03 pt/an, marquée *estimé (analyse interne)*). Il s'applique à partir de 2029 : jusqu'en 2028, le déficit suit la Commission européenne.
5. **La réaction des taux d'intérêt quand la dette augmente (`dette.beta` — retenu : 3 points de base par point de dette, fourchette 1 à 5)**
   - *Effet 2036 :* **~2,6 points de PIB** (147,9 % à 150,5 %) ; restructuration en **2053 ou 2048**
   - *Pourquoi ça joue autant :* si la dette monte fortement et que les marchés exigent une prime de risque plus élevée, l'effet « boule de neige » des intérêts domine tout à long terme.

*Point de départ commun (24 décembre 2026) :* sans réforme, le déficit suit jusqu'en 2028 la prévision de la Commission européenne (5,5, 5,4 et 5,7 % du PIB ; 2027 compte déjà les mesures du projet de budget, environ 0,8 % du PIB), comme dans `france-2040-sim`. À partir de 2029, les taxes sur les carburants et le gaz baissent avec la consommation d'énergies fossiles : 0,2 point de PIB de moins en 2036, 0,5 en 2050 (0,95 si les objectifs climatiques sont tenus). En sens inverse, les recettes montent de 0,04 point de PIB par an parce que le barème de l'impôt sur le revenu et la plupart des seuils suivent les prix et non les salaires (`ref.derive.recettes`, fourchette 0 à 0,07 : dette de 150,7 % à 148,0 % en 2036 ; `docs/seuils-et-prix.md`). `france-2040-sim` ne le compte pas encore.

---

## Priorité 2 — Les 3 choix de jugement à valider avant publication v1.0

1. **L'effet économique d'une hausse d'impôt sur le revenu (`ir`)** — *statut : estimé (analyse interne)*
   - *Question simple :* quand on augmente l'impôt sur le revenu, est-ce que la baisse de travail ou d'heures travaillées réduit assez le PIB pour faire perdre une partie importante de la recette (voire coûter net à long terme) ?
   - *État actuel :* le curseur fonctionne et affiche explicitement le bandeau *« estimé (analyse interne) »* partout où il apparaît (panneau des leviers, décomposition, note de synthèse).
   - *Évitement (24 déc. 2026) :* en plus, 10 % du rendement échappe à l'impôt (fourchette 3 à 20 %), une fois déduit ce que l'État récupère par d'autres impôts (`comp.theta.ir`). Au total, +10 % d'IR améliore le solde primaire de 2036 d'environ 3 Md€, pour 14 Md€ attendus sans aucune réaction.
   - *Limite :* ces 10 % valent quand tous les taux bougent ensemble. Pour la seule tranche à 45 %, l'évitement serait bien plus fort (environ 35 %).
2. **Les modules optionnels (taxe sur la valeur du sol LVT & comptes notionnels NDC)** — *statut : estimé (analyse interne)*
   - Désactivés par défaut ; ne changent rien aux scénarios standards tant que l'utilisateur ne les coche pas explicitement.
3. **À partir de quand une crise de la dette éclaterait-elle ?**
   - Le simulateur suppose que l'État ne trouve plus de prêteurs quand la dette dépasse 250 % du PIB, ou quand un emprunt nouveau coûte 14,5 % : la dette est alors restructurée et les courbes s'arrêtent. Sans réforme, ce serait vers 2050, ou 2044 si les marchés paniquent. Ces seuils sont des choix, les mêmes que dans CapiModel, pas des estimations ; au-delà de 180 % du PIB, aucune étude ne mesure la réaction des taux.

---

## Priorité 3 — Ce qui est déjà solidement établi (rien à refaire)

- **D'où viennent les 354 paramètres (31 déc. 2026, décompte par statut, vérifiable dans l'onglet Hypothèses) :**
  - **169** reposent sur un chiffre officiel ou un texte de loi lu à la source, ou sur un calcul direct à partir de ce chiffre (statuts « sourcé » et « sourcé (calcul) » : comptes de l'Insee, lois de finances, DGFiP, CCSS, AFT, COR, Commission européenne, Banque de France, FMI, OCDE, Unédic, codes et traités). Exceptions signalées dans les sources : deux rendements repris de FIPECO (IR, CSG), et six repris de `france-2040-sim` sans relecture de leur source (prélèvement forfaitaire, droits de mutation, quotient familial, abattement des pensions, allocations familiales) ;
  - **75** sont des coefficients de comportement ou des hypothèses dont la fourchette vient de la littérature économique, y compris des documents de travail de la Banque de France, de l'Insee ou de la Commission, et dont le centre est un choix documenté (« sourcé (fourchette), centre choisi ») ;
  - **107** sont des estimations ou des valeurs choisies par nous, utilisées dans le calcul, dont le statut dit l'origine (décision du 20 déc. 2026) : **98** « estimé (analyse interne) » (dont 44 pour les nouveaux impôts et niches , 9 pour l'IA et l'énergie et 5 pour la capitalisation, voir `docs/nouveaux-impots.md`, `docs/gains-ia.md` et `docs/capitalisation-retraites.md` ; valeur calculée ou choisie par nous, méthode décrite dans la source : effets de l'assurance chômage et de l'âge légal sur le chômage, fermeture de l'écart transitoire, multiplicateur des prestations, dérive des autres dépenses, revenus et parts par tranche de l'IR, taux marginal moyen de l'IR (simple repère depuis le 24 déc. 2026, hors du calcul), taux d'actualisation foncière, part de la taxe foncière sur le bâti qui reste dans son prix, et les dix réglages de la crise de la dette, qui sont des choix, ainsi que les économies supposées sur l'État, Équinoxe 2025 et la refonte des allègements) et **9** « estimé (littérature) » (part des gains de l'IA obtenue par la France, part de la réaction gardée quand le prélèvement forfaitaire baisse, baisse des énergies fossiles taxées, borne haute de l'OCDE pour la taxe sur la valeur du sol, taux de chômage structurel de 2025 et de 2040, effet du coin fiscal sur le chômage, réaction au prélèvement forfaitaire, effet de la refonte des allègements sur le PIB) ;
  - **3** reposent sur une source secondaire (« sourcé (secondaire) » : les deux rendements de la TVA, relayés par Vie-publique faute de document primaire publié, et un paramètre de demande).
- **0 paramètre** en statut *« de mémoire »*, *« à collecter »* ou *« à valider »*.
- **Exactitude comptable vérifiée :** la décomposition du solde par cause et la ventilation par bloc APU / groupe payeur (`G1`–`G5`) bouclent à moins de `10⁻⁶ Md€` sur l'ensemble des horizons et des combinaisons testées.

---

## Liste de lancement (3 minutes quand vous décidez d'ouvrir au public)

1. Renseigner `COMMENT_URL` dans `src/config.js` (adresse courriel `mailto:` ou formulaire de retours).
2. Retirer `<meta name="robots" content="noindex, nofollow" />` dans `index.html` et ouvrir `public/robots.txt` (`Allow: /`) pour autoriser l'indexation.
3. Quand la revue externe est terminée : passer `package.json` à `1.0.0`, ajuster/retirer `ReviewBanner` dans `src/components/ReviewBanner.jsx`, et promouvoir `day1` → `main`.
