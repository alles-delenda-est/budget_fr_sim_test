// Paramètres du moteur v2 — note de modèle v0.3 (docs/model-note.md), §1, §4 et docs/baseline-data.md.
// Chaque paramètre : { id, value (central), low, high, unit, source, status, explanation }.
// status : "sourcé" | "estimé (littérature)" | "estimé (analyse interne)" | "sourcé (calcul)" | "sourcé (secondaire)" | "sourcé (fourchette), centre choisi" | "de mémoire" | "à collecter"
//          | "à valider" (fourchette sourcée, valeur centrale proposée mais pas encore fixée par le propriétaire ;
//            pour un levier ou une mesure : aucune estimation encore utilisée dans le calcul, σ = 0 ou désactivé).
// Convention d'unités : chaque `unit` dit comment lire `value` (ex. "%" = 2,1 pour 2,1 %). Le moteur convertit.
// Un paramètre « à collecter » porte une VALEUR PROVISOIRE (placeholder) : ne jamais la présenter comme sourcée.

import { LVT_BASE_FONCIERE, LVT_PROVENANCE } from './lvt-snapshot.js'

const p = (id, value, low, high, unit, source, status, explanation) => ({
  id, value, low, high, unit, source, status, explanation,
})
const obs = (id, value, unit, source, explanation, status = 'sourcé') =>
  p(id, value, value, value, unit, source, status, explanation)

// ---------- 1. Données de base (section 1, baseline-data.md) ----------
const S1 = 'Insee, Dépenses par administration publique 2025 [S1] ; Insee Première n° 2106 [S2] ; Insee, comptes nationaux annuels base 2020, tableaux 3.201 et 3.212 actualisés le 28 août 2026 (compte semi-définitif avancé : sécurité sociale et total APU révisés, État et collectivités inchangés)'
const BLOCS = [
  ['centrales', 'administrations centrales', [681.1, 53.3, -130.3, 550.8]],
  ['locales', 'collectivités locales', [335.5, 6.0, -15.6, 319.9]],
  ['secu', 'sécurité sociale', [803.2, 5.6, -5.8, 797.4]],
  ['apu', 'ensemble des administrations publiques (consolidé)', [1714.1, 64.7, -151.6, 1562.5]],
]
const baseBlocs = BLOCS.flatMap(([k, lib, [dep, int, sol, rec]]) => [
  obs(`base.depenses.${k}`, dep, 'Md€ 2025', S1, `Dépenses 2025, ${lib}.`),
  obs(`base.interets.${k}`, int, 'Md€ 2025', S1, `Intérêts payés en 2025, ${lib}.`),
  obs(`base.solde.${k}`, sol, 'Md€ 2025', S1, `Solde (capacité ou besoin de financement) 2025, ${lib}.`),
  obs(`base.recettes.${k}`, rec, 'Md€ 2025', `${S1} ; calcul : dépenses + solde`, `Recettes 2025, ${lib}.`),
])

// Parts par bloc dérivées des chiffres Insee ci-dessus (calcul).
const prim = { centrales: -130.3 + 53.3, locales: -15.6 + 6.0, secu: -5.8 + 5.6 }
const primSum = prim.centrales + prim.locales + prim.secu
const intSum = 53.3 + 6.0 + 5.6
const depSum = 681.1 + 335.5 + 803.2
const recSum = 550.8 + 319.9 + 797.4
const CALC = 'Calcul sur les chiffres Insee 2025 de la section 1.1 (normalisés pour sommer à 1)'
const partsBlocs = [
  ...['centrales', 'locales', 'secu'].flatMap((k, i) => {
    const kk = ['centrales', 'locales', 'secu'][i]
    return [
      obs(`bloc.part_primaire.${k}`, prim[kk] / primSum, 'part', CALC, `Part du solde primaire de référence portée par le bloc « ${k} ».`),
      obs(`bloc.part_interets.${k}`, [53.3, 6.0, 5.6][i] / intSum, 'part', CALC, `Part de la charge d'intérêts attribuée au bloc « ${k} ».`),
      obs(`bloc.part_depenses.${k}`, [681.1, 335.5, 803.2][i] / depSum, 'part', CALC, `Part des dépenses du bloc « ${k} » (sert à répartir la dérive des autres dépenses).`),
      obs(`bloc.part_recettes.${k}`, [550.8, 319.9, 797.4][i] / recSum, 'part', CALC, `Part des recettes du bloc « ${k} » (sert à répartir l'effet des stabilisateurs).`),
    ]
  }),
  // Ventilation État/ODAC (S1311) vs collectivités locales (S1313) par fonction COFOG 2024 (Eurostat gov_10a_exp, France, TE, M€) :
  // Enseignement (GF09) : S1311 106 078,3 / S1313 45 962,7 (S1314 = 0) ; Ordre et sécurité (GF03) : 42 175,9 / 10 325,0 (S1314 = 0) ;
  // Affaires économiques (GF04) : 123 826,5 / 56 428,3 (S1314 = 560,0, soit 0,3 % négligé). Normalisées pour sommer à 1.
  // Totaux de sous-secteurs NON consolidés : les transferts entre sous-secteurs (D7 + D9 versés à S1311/S1313/S1314) restent comptés chez le
  // payeur (S1311 + S1313 + S1314 − S13 = 3 401,4 / 387,9 / 14 742,0 M€). Parts nettes des transferts versés (dernier élément, affiché seulement) :
  // 69,8 % / 80,4 % / 66,9 % : la part État est surestimée surtout en affaires économiques (+1,8 pt). Valeurs moteur inchangées.
  ...([
    ['enseignement', 'enseignement (GF09)', 106078.3, 45962.7, 3401.4, 0.698],
    ['ordre_securite', 'ordre et sécurité publics (GF03)', 42175.9, 10325.0, 387.9, 0.804],
    ['affaires_economiques', 'affaires économiques (GF04)', 123826.5, 56428.3, 14742.0, 0.669],
  ]).flatMap(([slug, lib, c, l, recouvrement, partNette]) => {
    const pct = (v) => (100 * v).toFixed(1).replace('.', ',')
    const src = `Eurostat, gov_10a_exp (France, 2024, TE, M€, API officielle lue le 24 nov. 2026) : ${lib} — S1311 ${c.toFixed(1)} M€ / S1313 ${l.toFixed(1)} M€ (normalisé à 1). Totaux non consolidés : ${(recouvrement / 1000).toFixed(1).replace('.', ',')} Md€ de transferts entre sous-secteurs comptés chez le payeur ; part État nette des transferts versés ${pct(partNette)} % contre ${pct(c / (c + l))} % retenu (docs/review-day0-parameters.md §3)`
    return [
      obs(`bloc.cofog.${slug}.centrales`, c / (c + l), 'part', src, `Part des administrations centrales (État et ODAC) dans la fonction « ${lib} ».`, 'sourcé (calcul)'),
      obs(`bloc.cofog.${slug}.locales`, l / (c + l), 'part', src, `Part des collectivités locales (APUL) dans la fonction « ${lib} ».`, 'sourcé (calcul)'),
    ]
  }),
]

const baseMacro = [
  obs('base.pib.2025', 2991, 'Md€', 'RESF 2027, tableau 1, p. 188 [S17]', 'PIB en valeur 2025, observé.'),
  obs('base.dette.2025', 3460.1, 'Md€', 'Insee, Dette et déficit publics 2025 [S4], tableau 3.101 actualisé le 28 août 2026 (3 460,1 Md€, 115,7 % du PIB)', 'Dette publique brute (Maastricht) fin 2025.'),
  obs('base.dette.2024', 3306.1, 'Md€', 'Insee [S4] ; valeur déduite de la moyenne 2024–2025 de la note (1.1)', 'Dette publique brute fin 2024 (sert au calcul de la dette nouvelle de 2025).'),
  obs('base.chomage', 8.2, '% de la population active', 'Insee, Informations rapides n° 270, 10 nov. 2026 [S22]', 'Taux de chômage au troisième trimestre 2026 : point de départ 2026 de la trajectoire de référence du chômage (taux structurel + écart transitoire, section « emploi »).'),
  obs('base.is.produit_etat_2025', 59.9, 'Md€', 'Assemblée nationale, rapport n° 2847, tome I (projet de loi relatif aux résultats de la gestion 2025, 27 mai 2026), fiche 2, recettes nettes du budget général : IS exécution 2025 59,9 Md€ (LFG 2025 : 58,2 ; exécution 2024 : 57,4)', 'Produit net de l\'impôt sur les sociétés de l\'État en 2025 (exécution).'),
  obs('base.is.taux', 25, '%', 'PLF 2026, Voies et moyens, tome I, p. 18', 'Taux normal de l\'impôt sur les sociétés.'),
  obs('base.dette.ratio_2025', 115.7, '% du PIB', 'RESF 2027, tableau 14 [S17]', 'Dette brute 2025 en % du PIB (après révision).'),
]
const COFOG = [
  ['protection_sociale', 715.0, 'protection sociale'], ['sante', 267.6, 'santé'],
  ['services_generaux', 188.0, 'services généraux'], ['affaires_economiques', 168.8, 'affaires économiques'],
  ['enseignement', 149.6, 'enseignement'], ['defense', 56.7, 'défense'], ['ordre_securite', 53.1, 'ordre et sécurité publics'],
  ['culture', 43.6, 'loisirs, culture, culte'], ['logement', 42.4, 'logement et équipements collectifs'],
  ['environnement', 29.4, "protection de l'environnement"],
].map(([k, v, lib]) => obs(`base.cofog.${k}`, v, 'Md€ 2025',
  'Insee, tableau 3.301 « Dépenses des administrations publiques ventilées par fonction » (comptes nationaux annuels base 2020, fichier lu directement ; Insee Première n° 2140, 2 déc. 2026) : total 1 714,1 Md€ en 2025. Remplace les niveaux 2024 provisoires de l\'Insee Première n° 2093 [S19]',
  `Dépenses publiques 2025, fonction « ${lib} ».`))

// Allocations de l'Unédic (levier « assurance chômage »). Lu dans le PDF de l'Unédic par un outil de lecture : à reconfirmer sur le document.
const unedic = [
  obs('base.unedic.allocations', 37.2, 'Md€ 2025', 'Unédic, « Situation financière de l\'Assurance chômage à horizon 2028 », 17 juin 2026, tableau 4 p. 16, ligne « Allocations brutes et aides » (incluant notamment l\'Arce et la prime CSP) : 37,2 Md€ en 2025, 38,1 Md€ prévus en 2026 ; p. 11 : « stagné à 37,2 Md€ en 2025 ». Dépenses totales de l\'Unédic : 45,3 Md€ en 2025, 46,6 Md€ en 2026',
    'Allocations versées par l\'Unédic en 2025 (allocations brutes et aides, qui comprennent l\'ARE mais aussi l\'Arce et la prime CSP : l\'ARE seule n\'est pas isolée dans le document). Sert d\'étalon : 1 % de cette ligne = 0,372 Md€, soit 0,012 % du PIB.'),
]

// COR, rapport annuel de juin 2026, fichier « Données_RA2026_P2.xlsx » (lu directement), figure 2.22 : séries annuelles 2025–2070 en % du PIB.
const COR = Object.freeze({ 2025: 14.12, 2026: 14.13, 2027: 14.22, 2028: 14.23, 2029: 14.1, 2030: 14.07, 2031: 14.03, 2032: 14.0, 2033: 13.96, 2034: 13.97, 2035: 13.99, 2036: 14.0, 2037: 14.03, 2038: 14.04, 2039: 14.04, 2040: 14.04, 2041: 14.05, 2042: 14.07, 2043: 14.1, 2044: 14.13, 2045: 14.16, 2046: 14.2, 2047: 14.22, 2048: 14.27, 2049: 14.32, 2050: 14.37, 2051: 14.41, 2052: 14.46, 2053: 14.51, 2054: 14.55, 2055: 14.58, 2056: 14.62, 2057: 14.65, 2058: 14.68, 2059: 14.7, 2060: 14.74, 2061: 14.78, 2062: 14.82, 2063: 14.88, 2064: 14.95, 2065: 15.04, 2066: 15.11, 2067: 15.17, 2068: 15.22, 2069: 15.27, 2070: 15.3 })
const COR_PROD_HAUTE = Object.freeze({ 2025: 14.12, 2026: 14.13, 2027: 14.22, 2028: 14.23, 2029: 14.1, 2030: 14.07, 2031: 14.01, 2032: 13.97, 2033: 13.92, 2034: 13.92, 2035: 13.91, 2036: 13.9, 2037: 13.9, 2038: 13.88, 2039: 13.86, 2040: 13.83, 2041: 13.82, 2042: 13.83, 2043: 13.84, 2044: 13.85, 2045: 13.86, 2046: 13.86, 2047: 13.87, 2048: 13.88, 2049: 13.91, 2050: 13.94, 2051: 13.97, 2052: 13.99, 2053: 14.01, 2054: 14.04, 2055: 14.05, 2056: 14.07, 2057: 14.08, 2058: 14.09, 2059: 14.09, 2060: 14.11, 2061: 14.13, 2062: 14.16, 2063: 14.19, 2064: 14.25, 2065: 14.31, 2066: 14.36, 2067: 14.4, 2068: 14.44, 2069: 14.47, 2070: 14.49 }) // productivité 1,0 %
const COR_PROD_BASSE = Object.freeze({ 2025: 14.12, 2026: 14.13, 2027: 14.22, 2028: 14.23, 2029: 14.1, 2030: 14.08, 2031: 14.05, 2032: 14.03, 2033: 14.0, 2034: 14.03, 2035: 14.05, 2036: 14.08, 2037: 14.13, 2038: 14.15, 2039: 14.18, 2040: 14.2, 2041: 14.23, 2042: 14.27, 2043: 14.32, 2044: 14.38, 2045: 14.45, 2046: 14.51, 2047: 14.56, 2048: 14.63, 2049: 14.7, 2050: 14.77, 2051: 14.85, 2052: 14.92, 2053: 14.99, 2054: 15.06, 2055: 15.12, 2056: 15.18, 2057: 15.23, 2058: 15.28, 2059: 15.33, 2060: 15.38, 2061: 15.45, 2062: 15.51, 2063: 15.59, 2064: 15.68, 2065: 15.78, 2066: 15.87, 2067: 15.95, 2068: 16.03, 2069: 16.09, 2070: 16.14 }) // productivité 0,4 %
/** Années affichées pour résumer une série annuelle du COR (texte et tableaux). */
export const COR_KEY_YEARS = Object.freeze([2025, 2030, 2040, 2050, 2060, 2070])

// Solde primaire de référence, 2026 à 2028 (ref.spb) : déficits de la Commission + intérêts du moteur au taux de base.
const SPB = Object.freeze({ 2026: -2.98, 2027: -2.50, 2028: -2.47 })
const SPB_BAS = Object.freeze({ 2026: -3.08, 2027: -2.60, 2028: -2.57 })
const SPB_HAUT = Object.freeze({ 2026: -2.88, 2027: -2.40, 2028: -2.37 })

// Comparateurs et repères (jamais des cibles) — section 1.2 et section 5.
const cmp = (id, value, unit, source, explanation) => obs(id, value, unit, source, explanation)
const RESF = 'RESF 2027 [S17]'
const comparators = [
  cmp('cmp.gouv.pib.2026', 3051, 'Md€', `${RESF}, tableau 1`, 'PIB en valeur 2026 selon le Gouvernement (comparateur).'),
  cmp('cmp.gouv.pib.2027', 3135, 'Md€', `${RESF}, tableau 1`, 'PIB en valeur 2027 selon le Gouvernement (comparateur).'),
  cmp('cmp.gouv.solde.2026', -5.4, '% du PIB', `${RESF}, tableau 13`, 'Solde public 2026 selon le Gouvernement.'),
  cmp('cmp.gouv.solde.2027', -5.0, '% du PIB', `${RESF}, tableau 13`, 'Solde public 2027 selon le Gouvernement.'),
  cmp('cmp.gouv.dette.2026', 119.3, '% du PIB', `${RESF}, tableau 14`, 'Dette 2026 selon le Gouvernement.'),
  cmp('cmp.gouv.dette.2027', 121.7, '% du PIB', `${RESF}, tableau 14`, 'Dette 2027 selon le Gouvernement.'),
  cmp('cmp.gouv.interets.2026', 2.6, '% du PIB', `${RESF}, tableaux 13 et 17`, 'Charge d\'intérêts 2026 selon le Gouvernement.'),
  cmp('cmp.gouv.interets.2027', 2.9, '% du PIB', `${RESF}, tableaux 13 et 17`, 'Charge d\'intérêts 2027 selon le Gouvernement.'),
  cmp('cmp.gouv.croissance.2026', 0.5, '%', 'HCFP, avis n° 2026-5 [S7]', 'Croissance en volume 2026 selon le Gouvernement.'),
  cmp('cmp.gouv.croissance.2027', 1.0, '%', 'HCFP, avis n° 2026-5 [S7]', 'Croissance en volume 2027 selon le Gouvernement (jugée optimiste par le HCFP).'),
  cmp('cmp.gouv.croissance.potentielle', 1.2, '%', 'HCFP, avis n° 2026-5 [S7]', 'Croissance potentielle 2026–2027 selon le Gouvernement.'),
  cmp('cmp.ce.solde.2026', -5.5, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026, Institutional Paper 348, ip348_en.pdf lu directement), page France', 'Solde public 2026 selon la Commission (automne 2026) : retenu par la référence (ref.spb).'),
  cmp('cmp.ce.solde.2027', -5.4, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026, Institutional Paper 348, ip348_en.pdf lu directement), page France', 'Solde public 2027 selon la Commission (automne 2026), mesures du projet de budget 2027 comprises (environ 0,8 % du PIB) : retenu par la référence (ref.spb).'),
  cmp('cmp.ce.solde.2028', -5.7, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026), page France (lue directement le 24 déc. 2026, https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages-including-country-reports/france/economic-forecast-france_en)', 'Solde public 2028 selon la Commission (automne 2026, politique inchangée) : retenu par la référence (ref.spb).'),
  cmp('cmp.ce.interets.2026', 2.6, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026, ip348_en.pdf lu directement), page France', 'Charge d\'intérêts 2026 selon la Commission (automne 2026).'),
  cmp('cmp.ce.interets.2027', 3.0, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026), page France (lue directement le 24 déc. 2026, https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages-including-country-reports/france/economic-forecast-france_en) : « interest payments are projected to increase by 0.4 pps., to 3% of GDP » (corrige 2,8 le 24 déc. 2026)', 'Charge d\'intérêts 2027 selon la Commission (automne 2026).'),
  cmp('cmp.ce.interets.2028', 3.3, '% du PIB', 'Commission européenne, prévisions d\'automne 2026 (17 nov. 2026), page France (lue directement le 24 déc. 2026, https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages-including-country-reports/france/economic-forecast-france_en) : « interest payments are expected to increase further, to 3.3% of GDP »', 'Charge d\'intérêts 2028 selon la Commission (automne 2026).'),
  cmp('cmp.cour.interets.2025', 65.7, 'Md€', 'Cour des comptes, juin 2026, tableau 14 [S14]', 'Charge d\'intérêts 2025 (observé).'),
  cmp('cmp.cour.interets.2026', 77.4, 'Md€', 'Cour des comptes, juin 2026, tableau 14 [S14]', 'Charge d\'intérêts 2026 (prévision de printemps).'),
  cmp('cmp.cour.interets.2029', 100, 'Md€', 'Cour des comptes, juin 2026, p. 69 [S14]', 'Charge d\'intérêts 2029 : « plus de 100 Md€ par an » (seuil, non une série).'),
  cmp('cmp.cour.dette.2026', 118.5, '% du PIB', 'Cour des comptes, juin 2026 [S14]', 'Dette 2026 (prévision de printemps).'),
  cmp('cmp.cour.dette.2029_plafonds', 120.1, '% du PIB', 'Cour des comptes, tableau 19 [S14]', 'Dette 2029 si les plafonds de dépense nette sont tenus.'),
  cmp('cmp.cour.dette.2029_derive', 124.3, '% du PIB', 'Cour des comptes, tableau 21 [S14]', 'Dette 2029 dans le scénario « dérive ».'),
  cmp('cmp.dsm.dette.2025', 116.3, '% du PIB', 'Commission européenne, Debt Sustainability Monitor 2025, tableau 2.2 [S20]', 'Dette 2025, point de départ de la Commission (diffère de l\'Insee : recaler avant de superposer).'),
  cmp('cmp.dsm.dette.2036', 144.0, '% du PIB', 'Commission européenne, Debt Sustainability Monitor 2025, tableau 2.2 [S20]', 'Dette 2036 en scénario de base (solde primaire structurel maintenu à son niveau de 2026, hors vieillissement).'),
  cmp('cmp.cor.emplois.age_legal_10ans.bas', 160000, 'emplois', 'COR, Rapport annuel juin 2026, partie 2, chapitre 6, Tableau 2.10 p. 123 (DG Trésor, I-MIP CepreHANK, OFCE EmeRaude), AOD 64 → 65 ans', 'Effet d\'un relèvement d\'un an de l\'âge légal sur l\'emploi à 10 ans : bas de la fourchette des modèles du COR (comparateur, affiché à côté du levier âge légal).'),
  cmp('cmp.cor.emplois.age_legal_10ans.haut', 250000, 'emplois', 'COR, Rapport annuel juin 2026, partie 2, chapitre 6, Tableau 2.10 p. 123 (DG Trésor, I-MIP CepreHANK, OFCE EmeRaude), AOD 64 → 65 ans', 'Effet d\'un relèvement d\'un an de l\'âge légal sur l\'emploi à 10 ans : haut de la fourchette des modèles du COR (comparateur, affiché à côté du levier âge légal).'),
  cmp('cmp.ue.solde_seuil', -3.0, '% du PIB', 'Traité sur le fonctionnement de l\'Union européenne (TFUE), art. 126, et Protocole (n° 12) sur la procédure concernant les déficits excessifs, art. 1er (JO UE C 326 du 26 oct. 2012)', 'Valeur de référence européenne du solde public (besoin de financement des APU consolidées S.13 au plus égal à 3,0 % du PIB, soit solde ≥ −3,0 %) au sens du Protocole n° 12 annexé aux traités (repère juridique, jamais une cible interne du moteur).'),
  cmp('cmp.ue.dette_seuil', 60.0, '% du PIB', 'TFUE, art. 126, et Protocole (n° 12) sur la procédure concernant les déficits excessifs, art. 1er (JO UE C 326 du 26 oct. 2012)', 'Valeur de référence européenne de la dette publique brute au sens de Maastricht (60,0 % du PIB, Protocole n° 12).'),
  cmp('cmp.ue.dpn_plafond.2026_2028', 1.2, '%/an (nominal)', 'Conseil de l\'Union européenne, Recommandations du 21 janvier 2025 approuvant le plan budgétaire et structurel national à moyen terme (PSMT 2025–2029) de la France et visant à mettre fin à la situation de déficit excessif (art. 126§7 TFUE, échéance 2029), au titre du Règlement (UE) 2024/1263 du 29 avril 2024 (JO L, 2024/1263, 30 avr. 2024, art. 2 pt 2 et art. 22) : plafonds annuels de croissance nominale des dépenses primaires nettes fixés à +0,8 % en 2025, +1,2 % en 2026, +1,2 % en 2027, +1,2 % en 2028 et +1,1 % en 2029', 'Plafond annuel de croissance nominale des dépenses primaires nettes recommandé par le Conseil de l\'UE pour la France en 2026, 2027 et 2028 (+1,2 %/an).'),
  cmp('cmp.ue.dpn_plafond.2029', 1.1, '%/an (nominal)', 'Conseil de l\'Union européenne, Recommandations du 21 janvier 2025 approuvant le PSMT 2025–2029 de la France et visant à mettre fin à la situation de déficit excessif d\'ici 2029 (Règlement (UE) 2024/1263, art. 2 pt 2 et art. 22)', 'Plafond annuel de croissance nominale des dépenses primaires nettes recommandé par le Conseil de l\'UE pour la France en 2029 (+1,1 %, année d\'échéance de correction du déficit excessif).'),
]

// ---------- 4. Table des paramètres (section 4) ----------
const table = [
  // Macro : médiane directe des 4 prévisionnistes indépendants (millésime automne 2026, sources primaires API/PDF lues directement).
  p('macro.g.2026', 0.40, 0.17, 0.41, '% (volume)', 'Médiane de 4 prévisionnistes indépendants (sources primaires lues directement, millésime déc. 2026) : OCDE EO 120 (API SDMX DSD_EO@DF_EO, 4 déc. 2026) 0,17 ; Commission européenne automne 2026 (ip348_en.pdf, 17 nov.) 0,40 ; Banque de France (15 sept. 2026) 0,40 ; FMI WEO oct. 2026 (API SDMX IMF.RES,WEO,9.0.0) 0,41. Médiane (0,40 + 0,40) / 2 = 0,40 ; bas/haut = min/max', 'sourcé',
    'Croissance 2026 de référence : médiane des quatre prévisionnistes indépendants (millésime déc. 2026 : OCDE EO 120, Commission et FMI d\'automne, Banque de France de septembre ; sources primaires directes).'),
  p('macro.g.2027', 0.66, 0.46, 0.90, '% (volume)', 'Médiane de 4 prévisionnistes indépendants (sources primaires lues directement, millésime déc. 2026) : OCDE EO 120 (4 déc. 2026) 0,46 ; Commission européenne automne 2026 0,60 ; FMI WEO oct. 2026 0,72 ; Banque de France sept. 2026 0,90. Médiane (0,60 + 0,72) / 2 = 0,66 ; bas/haut = min/max', 'sourcé',
    'Croissance 2027 de référence : médiane des quatre prévisionnistes indépendants (millésime déc. 2026 : OCDE EO 120, Commission et FMI d\'automne, Banque de France de septembre ; sources primaires directes).'),
  p('macro.g.potentielle', 1.05, 0.85, 1.15, '% (volume)', 'Médiane primaire 2026–2027 de 4 institutions (automne 2026) : FMI WEO oct. 2026 (0,85 % en 2026–2027, 0,96 % en 2028) ; OCDE EO 120 (4 déc. 2026 : 1,09 % / 1,02 %, inchangé à 0,01 pt près) ; Banque de France, Eco Notepad n° 455 (8 juil. 2026 : ~1,1 % / 1,0 % / 0,9 %) ; Commission européenne AMECO (24 nov. 2026 : 1,15 % / 1,10 % / 1,07 %). Centre 1,05 % dans la fourchette 0,85–1,15 %', 'sourcé (fourchette), centre choisi',
    'Rythme auquel l\'économie croît sans surchauffe : médiane 2026–2027 des quatre institutions primaires (1,05 %, fourchette 0,85–1,15 %), appliquée dès 2028.'),
  p('macro.pi.2026', 2.46, 2.30, 2.60, '%', 'Médiane de 4 prévisionnistes indépendants (sources primaires lues directement, millésime déc. 2026) : Banque de France sept. 2026 (IPCH) 2,30 ; FMI WEO oct. 2026 (IPC) 2,41 ; OCDE EO 120 (IPCH, 4 déc. 2026) 2,50 ; Commission européenne automne 2026 (IPCH) 2,60. Médiane (2,41 + 2,50) / 2 = 2,455 ≈ 2,46 ; bas/haut = min/max', 'sourcé',
    'Hausse annuelle des prix en 2026 : médiane des quatre prévisionnistes indépendants (millésime déc. 2026 : OCDE EO 120, Commission et FMI d\'automne, Banque de France de septembre ; sources primaires directes).'),
  p('macro.pi.2027', 2.48, 1.90, 2.90, '%', 'Médiane de 4 prévisionnistes indépendants (sources primaires lues directement, millésime déc. 2026) : Banque de France sept. 2026 (IPCH) 1,90 ; FMI WEO oct. 2026 (IPC) 2,24 ; OCDE EO 120 (IPCH, 4 déc. 2026) 2,72 ; Commission européenne automne 2026 (IPCH) 2,90. Médiane (2,24 + 2,72) / 2 = 2,48 ; bas/haut = min/max', 'sourcé',
    'Hausse annuelle des prix en 2027 : médiane des quatre prévisionnistes indépendants (millésime déc. 2026 : OCDE EO 120, Commission et FMI d\'automne, Banque de France de septembre ; sources primaires directes).'),
  p('macro.pi.long', 1.85, 1.3, 2.3, '%', 'Banque de France, « Projections macroéconomiques France », 15 sept. 2026, p. 1 (PDF primaire lu directement : IPCH total 1,6 % et hors énergie/alimentation 1,9 % en 2028) ; FMI WEO oct. 2026 (1,88 % en 2028) ; BCE, Survey of Professional Forecasters T4 2026 (30 oct. 2026 : anticipations long terme 2031 ancrées à 2,0 %, cible symétrique BCE 2,0 %) ; comparateur RESF 2027 : 1,8 % en 2027. Centre 1,85 % conservé dans la fourchette 1,3–2,3 % (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Inflation à partir de 2028 : encadrée entre la projection Banque de France 2028 (1,6 % total ; 1,9 % sous-jacent), le FMI (1,88 %) et les anticipations long terme BCE (2,0 %).'),
  p('dem.lambda', 0.7, 0.5, 0.85, 'part', 'Profils de persistance des variantes budgétaires françaises (PDF primaires lus directement) : Insee / DG Trésor, Mésange G2017/04 (mai 2017, §§4.1.1–4.1.7 : demi-vie de l\'effet de demande de 2 à 3 ans après le pic, soit λ ≈ 0,65–0,80) ; Banque de France, WP 750 (FR-BDF, janv. 2020, Tableaux 11–15 : retour progressif vers la cible sur 4–6 ans, λ ≈ 0,60–0,85) ; centre 0,70 dans la fourchette 0,50–0,85', 'sourcé (fourchette), centre choisi',
    'Part de l\'effet de demande sur l\'activité qui subsiste l\'année suivante (calibrée sur les profils Mésange et FR-BDF : 0,70, fourchette 0,50–0,85).'),
  p('dem.m.achats_invest', 0.9, 0.5, 1.3, 'multiplicateur', 'Insee / DG Trésor, Mésange G2017/04 (mai 2017, PDF primaire lu directement) : investissement public 1,31 an 1 (§4.1.1, p. 102), dépense publique générique 0,78 an 1 (§4.1.2, p. 105) ; Ramey (2019, JEP 33(2) : achats publics 0,6–1,0) ; Gechert (2015, OEP 67(3), 104 études : ≈ 1,0, investissement +0,5) — synthèses lues (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    '1 € de commande publique en moins retire environ 0,9 € d\'activité la première année (Mésange : 0,78 dépense générique à 1,31 investissement public).'),
  p('dem.m.remunerations', 0.8, 0.5, 1.2, 'multiplicateur', 'Insee / DG Trésor, Mésange G2017/04 (mai 2017, PDF primaire lu directement, §4.1.2, pp. 105–106) : choc composite de dépense publique (dont 25 % de rémunérations publiques, moitié emploi / moitié salaire par tête) = 0,78 an 1 (1,06 an 2, 1,03 an 3) ; Banque de France, WP 883 (Aldama et al., 2022, EA-BDF, PDF primaire lu directement, p. 54) : consommation publique France 1,0–1,1 en moyenne sur 2 ans (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    '1 € de masse salariale publique en moins retire environ 0,8 € d\'activité la première année (Mésange : 0,78 sur la dépense publique générique).'),
  p('dem.m.prestations', 0.45, 0.2, 0.8, 'multiplicateur', 'Estimation interne calculée (src/engine/internal-derivations.js, docs/review-day0-parameters.md §5) : aucune variante « prestations seules » n\'existe dans Insee / DG Trésor, Mésange G2017/04 (les prestations en espèces sont 46 % du choc composite §4.1.2 pp. 105–106, multiplicateur 0,78 an 1 ; 0,41 est celui des variantes IR et CSG §§4.1.6–4.1.7). Méthode principale — équivalence cumulée sur 4 ans dans E4 (facteur 1 + λ + λ² + λ³ = 2,533 à λ = 0,7) de la seule variante française directe lue : Banque de France, WP 750 (Aldama et Ouvrard, janv. 2020, FR-BDF, PDF primaire lu directement, Tableau 11 p. 28, prestations sociales hors chômage : +0,09 / +0,26 / +0,37 / +0,43 % PIB, cumul 1,15) → 1,15 / 2,533 = 0,454 ≈ 0,45 (équivalent 2 ans : 0,35 / 1,70 = 0,206, cohérent avec la borne basse 0,2). Recoupements Mésange : proxy revenu disponible IR/CSG 0,41 (plancher bas) et résidu algébrique du choc composite §4.1.2 = 0,47 (à m_direct = 1,0) à 0,62 (aux centres moteur 0,8 / 0,9). Recoupement secondaire : Coenen et al. (2012, AEJ: Macro, transferts généraux 0,42, non relu dans la source primaire)', 'estimé (analyse interne)',
    'Multiplicateur de demande des prestations sociales : valeur interne de 0,45 estimée par équivalence cumulée sur 4 ans dans E4 à partir du profil français FR-BDF (Banque de France WP 750 : cumul 1,15 / 2,533 = 0,454), recoupée par les proxys Mésange (0,41 à 0,47–0,62). Fourchette 0,2 à 0,8 (détail dans la vue avancée de l\'onglet Hypothèses).'),
  p('dem.m.tva', 0.4, 0.2, 0.6, 'multiplicateur', 'Insee / DG Trésor, Mésange G2017/04 (mai 2017, PDF primaire lu directement, §4.1.5, pp. 112–113) : hausse de TVA de 1 pt de PIB = −0,32 pt de PIB an 1 (−0,66 an 2, −0,72 an 3) ; Coenen et al. (2012, AEJ: Macro, lu via synthèse) : taxe sur la consommation = 0,61 an 1 (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Effet d\'une hausse de TVA sur la consommation : multiplicateur de première année autour de 0,4 (Mésange : 0,32 an 1 ; Coenen et al. : 0,61).'),
  p('dem.m.ir_csg', 0.4, 0.2, 0.6, 'multiplicateur', 'Insee / DG Trésor, Mésange G2017/04 (mai 2017, PDF primaire lu directement, §4.1.6 CSG p. 115 et §4.1.7 IR p. 117) : baisse de 1 pt de PIB = +0,41 pt de PIB an 1 pour la CSG comme pour l\'IR (+0,84 / +0,83 an 2) ; Coenen et al. (2012, AEJ: Macro, lu via synthèse) : impôts sur le travail 0,23 an 1 (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Effet d\'un impôt sur le revenu des ménages (IR ou CSG) : 0,41 en première année dans le modèle Mésange.'),
  p('dem.m.cotisations', 0.4, 0.2, 0.7, 'multiplicateur', 'Insee / DG Trésor, Mésange G2017/04 (mai 2017, PDF primaire lu directement, §4.1.3, pp. 107–108) : baisse de 1 pt de PIB de cotisations employeurs = +0,20 pt de PIB an 1, +0,55 an 2, +0,76 an 3 ; le centre 0,4 se situe entre l\'an 1 et l\'an 2 (moyenne des deux premières années ≈ 0,38) : choix de modélisation, car E4 applique m dès l\'année 1 puis l\'estompe ; cotisations salariés §4.1.4 p. 110 : +0,38 an 1. Recoupement : Banque de France, WP 750 (FR-BDF, PDF primaire lu directement, Tableau 15 p. 36) : hausse de 1 pt de PIB des cotisations employeurs = −0,04 % de PIB an 1, −0,25 an 2, −0,57 an 3, −0,84 an 4. Coenen et al. (2012) : chiffre de première année non relu dans la source primaire, retiré (docs/review-day0-parameters.md §5)', 'sourcé (fourchette), centre choisi',
    'Effet du coût du travail à court terme : 0,4, entre la première (0,20) et la deuxième année (0,55) de la variante Mésange sur les cotisations employeurs (choix d\'une moyenne sur deux ans).'),
  p('dem.m.is', 0.2, 0.1, 0.4, 'multiplicateur', 'Coenen et al. (2012, AEJ: Macro, 7 modèles institutionnels, lu via synthèse ; accès PDF bloqué 403) : impôt sur les sociétés = 0,24 an 1 ; Insee / DG Trésor, Mésange G2017/04 (note 77 p. 105, PDF primaire lu directement) : les marges des entreprises n\'entrent pas directement dans l\'investissement de court terme ; Gechert et Rannenberg (2014, IMK WP 139, PDF primaire lu directement p. 5) estiment un multiplicateur agrégé des impôts ≈ 0,26 sans distinguer entre catégories fiscales (docs/review-day0-parameters.md)', 'sourcé (secondaire)',
    'Effet de court terme de l\'impôt sur les bénéfices : faible la première année (Coenen et al. : 0,24 ; Mésange : canal marginal à court terme).'),
  // Dynamiques avancées Day 1 (opt-in, désactivées par défaut : régime de demande E4 et inflation endogène E1b)
  p('dem.recession.mult_depenses', 1.35, 1.20, 1.50, 'facteur', 'Gechert et Rannenberg (2018, JES) ; Auerbach et Gorodnichenko (2012, AEJ: Policy) : les multiplicateurs de dépense publique augmentent fortement en bas de cycle (+35 % au centre, plafonnés à 1,60 pour achats/investissements et 1,50 pour rémunérations)', 'sourcé (fourchette), centre choisi',
    'Facteur multiplicatif des dépenses publiques directes en régime de récession (mode opt-in, sans effet en régime normal).'),
  p('dem.recession.mult_prestations', 1.45, 1.25, 1.65, 'facteur', 'Gechert et Rannenberg (2018, JES) ; ménages contraints par la liquidité en récession (+45 % au centre sur prestations sociales, plafonné à 1,20)', 'sourcé (fourchette), centre choisi',
    'Facteur multiplicatif des prestations sociales en régime de récession (mode opt-in, sans effet en régime normal).'),
  p('dem.recession.mult_impots', 1.05, 1.00, 1.15, 'facteur', 'Gechert et Rannenberg (2018, JES) : les multiplicateurs fiscaux restent peu sensibles au cycle (+5 % au centre, plafonné à 0,70 ; IS inchangé)', 'sourcé (fourchette), centre choisi',
    'Facteur multiplicatif des prélèvements larges (TVA, IR/CSG, cotisations) en régime de récession (mode opt-in).'),
  p('dem.elb.bonus_depenses', 0.25, 0.15, 0.40, 'multiplicateur', 'Banque de France, WP 883 (Aldama et al., 2022, EA-BDF) : majoration des multiplicateurs à la borne zéro des taux (ELB) lorsque la politique monétaire ne compense plus (+0,25 sur dépenses directes, +0,20 sur prestations, +0,10 sur impôts larges, +0,05 sur IS)', 'sourcé (fourchette), centre choisi',
    'Majoration additive des multiplicateurs à la borne zéro des taux directeurs (régime ELB, mode opt-in).'),
  p('dem.slack.z_mid', 1.5, 1.0, 2.0, 'points de chômage', 'Auerbach et Gorodnichenko (2012) : point médian logistique de l\'écart du chômage à son taux structurel (u_{t−1} − u*_{t−1}), fixé à +1,5 pt au-dessus de l\'écart transitoire de la référence (0,7 pt au plus). Cet écart active quand même en partie le régime : poids de récession de 11 % en 2027 et 17 % en 2028 sans aucune mesure, contre 5 % à l\'écart nul', 'sourcé (fourchette), centre choisi',
    'Écart de chômage (au-dessus du taux structurel) à partir duquel la probabilité de récession atteint 50 % en régime endogène.'),
  p('dem.slack.gamma', 2.0, 1.5, 3.0, 'pente', 'Auerbach et Gorodnichenko (2012) : raideur de la fonction logistique de transition entre expansion et récession', 'sourcé (fourchette), centre choisi',
    'Raideur de la transition logistique entre multiplicateurs normaux et de récession (mode endogène).'),
  p('infl.phillips.gamma', 0.20, 0.10, 0.35, 'pt d\'inflation par pt de yD', 'Banque de France, WP 1044 (FR-BDF réestimé, 2025) et Insee / DG Trésor, Mésange G2017/04 : pente de la courbe de Phillips sur l\'écart de demande cyclique yD (mode inflation endogène opt-in)', 'sourcé (fourchette), centre choisi',
    'Sensibilité de l\'inflation IPC à l\'écart de demande cyclique yD lorsque l\'inflation endogène est activée.'),
  p('infl.phillips.rho', 0.30, 0.15, 0.45, 'part', 'Banque de France, WP 1044 (FR-BDF, 2025) et Mésange G2017/04 : persistance annuelle des écarts d\'inflation sous ancrage BCE', 'sourcé (fourchette), centre choisi',
    'Persistance annuelle de l\'écart d\'inflation (composante courbe de Phillips) en mode inflation endogène.'),
  p('infl.tva.passthrough', 0.80, 0.60, 1.00, 'part', 'Gautier et Lalliard (2013/2014, Banque de France) ; Benedek et al. (2015, FMI WP 15/214) : répercussion moyenne d\'environ 80 % d\'une variation large de TVA sur les prix à la consommation', 'sourcé (fourchette), centre choisi',
    'Part d\'une variation mécanique de TVA répercutée sur les prix à la consommation (IPC) l\'année d\'entrée en vigueur.'),
  p('infl.deflateur.ratio', 0.85, 0.75, 0.95, 'ratio', 'Comptabilité nationale (Insee) : ratio de transmission de la composante Phillips IPC vers le déflateur du PIB (la TVA est transmise directement sur le PIB nominal sans facteur 2×)', 'sourcé (fourchette), centre choisi',
    'Sensibilité du déflateur du PIB par rapport à l\'IPC sur la composante Phillips (évite de surestimer l\'effet de la TVA sur le PIB nominal).'),
  p('infl.zone_euro.poids_fr', 0.20, 0.18, 0.22, 'part', 'Eurostat, pondération IPCH zone euro : la France représente environ 20 % de l\'inflation de la zone euro dans la fonction de réaction BCE', 'sourcé',
    'Poids de la France dans l\'inflation de la zone euro : borne la rétroaction des taux directeurs BCE sur i_new.'),
  p('infl.oati.part_stock', 0.11, 0.09, 0.13, 'part', 'AFT (2026) : part des obligations indexées sur l\'inflation (OATi et OAT€i) dans l\'encours de dette négociable (~10–12 %)', 'sourcé (fourchette), centre choisi',
    'Part du stock de dette indexée sur l\'inflation : transmet directement l\'écart d\'inflation à la charge d\'intérêts.'),
  p('infl.clamp_max', 3.0, 2.0, 5.0, 'points d\'inflation', 'Garde-fou numérique du moteur (mode inflation endogène) : borne les écarts d\'inflation annuels à ±3 points autour de la trajectoire de référence ancrée BCE', 'sourcé (fourchette), centre choisi',
    'Plafond de sécurité sur l\'écart d\'inflation annuel (±3 points autour de la référence) empêchant toute divergence.'),
  p('comp.theta.ir', 0.10, 0.03, 0.20, 'part', 'Décision de Patrick du 24 déc. 2026, après une étude de la littérature (france-2040-sim, docs/INCOME_TAX_RESPONSE.md) ; à reprendre dans france-2040-sim depuis le fichier partagé (demande séparée). Calcul : poids de chaque tranche dans une hausse proportionnelle, par unité d\'élasticité × élasticité d\'évitement supposée (0,01 / 0,04 / 0,12 / 0,20 aux tranches 11 / 30 / 41 / 45 %) = 0,10 (0,03 à 0,22) avant récupération et 0,08 (0,02 à 0,18) après ; le même calcul ménage par ménage donne 0,10 pour +10 % et 0,08 pour −10 %, après récupération. L\'élasticité d\'évitement par tranche est la réaction totale mesurée moins la vraie baisse d\'activité : Cabannes, Houdré et Landais (2014, Économie et Statistique n° 467-468, lu directement) : 0,02 ensemble, 0,31 pour le dernier décile ; Piketty, Saez et Stantcheva (2014, AEJ: Policy, lu directement) : 0,5 pour le centile supérieur, dont au plus 0,2 d\'activité et au moins 0,3 de négociation des salaires, surtout un transfert entre personnes ; Saez, Slemrod et Giertz (2012, JEL, lu directement) : 0,12 à 0,40 au total. Récupération déduite : 20 % (10 à 35 %), soit 0,30 de l\'évitement déplacé vers une assiette taxée × 35 % (IS puis PFU) / 55 % (coin de la tranche à 45 %) (Bach, Bozio et al., « Follow the money! », 2024 ; Lefebvre, Lehmann et Sicsic 2025 ; Harju et Matikka 2016, résumés lus). Remplace, depuis le 24 déc. 2026, la perte totale de 0,35 (25 nov. 2026) et la récupération séparée comp.recup.ir (7 déc. 2026)', 'sourcé (fourchette), centre choisi',
    'Part du rendement de l\'IR perdue parce que des revenus échappent à l\'impôt (optimisation, déplacement, départs à l\'étranger), une fois déduit ce que l\'État récupère par d\'autres impôts. La baisse du travail n\'y est pas : elle est comptée dans le PIB. Même part pour une hausse et une baisse. Elle ne vaut que si tous les taux varient ensemble : pour la seule tranche à 45 %, compter environ 35 % (10 à 60 %).'),
  p('comp.theta.csg', 0.03, 0.01, 0.05, 'part', 'Formule 3.2 (θ = e × τ / (1 − τ) à τ0 = 9,2 %, soit τ/(1−τ) = 0,101) ; Neisser (IZA DP 11958 / Economic Journal 2021, PDF primaire lu directement, Tableau 8 p. 55 imprimée, 852 estimations avant déductions / assiette large, 38 études) : médiane e = 0,203, moyenne 0,296 (salaires : 0,138–0,211), soit θ = 0,014–0,030. Centre recalibré à 0,03 par décision de Patrick du 24 nov. 2026 ; fourchette resserrée à 0,01–0,05 (approuvée le 24 nov. 2026 : 0,014–0,030 avec une marge ; l\'ancienne borne 0,20 n\'avait pas de source). Avec σ actif (calculé par salarié depuis le 25 déc. 2026), θ_réel (E5, cas central, +1 pt) = 0,031 < θ = 0,034 au taux après réforme : θ_non_réel = 0,003 (cas bas, e_L = 0,40 : θ_réel 0,049 > θ, bloqué à 0 ; cas haut : 0,015), avec e_L = 0,25 décidé le 3 déc. 2026 (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Part du rendement de la CSG perdue par réaction comportementale (0,03 sur assiette large au taux de 9,2 %, d\'après Neisser 2021). En mode Day 1 (mc=off) avec E5 actif (e_L = 0,25), sa part réelle vaut 0,031 < 0,034 après réforme, laissant θ_non_réel = 0,003 au cas central (bloqué à 0 uniquement au cas bas, e_L = 0,40).'),
  p('comp.theta.cotis', 0.15, 0.05, 0.30, 'part', 'Source indirecte : Bozio, Breda et Grenet (IZA DP 12502 / Review of Economic Studies, PDF primaire lu directement, pp. 5 et 27–28) mesurent la répercussion des cotisations employeurs sur les salaires, pas une perte de recettes : sans lien contributif fort, répercussion de 6 et 21 % (deux réformes françaises, non significatives) et 15 % en moyenne sur 11 estimations de la littérature (contre 103 % sur 7 estimations avec lien fort, 21 estimations au total) ; le coin pèse donc sur le coût du travail et l\'emploi. Insee / DG Trésor, Mésange G2017/04 (§4.1.3 pp. 107–108, lu directement) : solde primaire an 1 = −0,72 pt pour 1 pt de PIB ex ante (retour de 28 %). Centre 0,15 choisi : à τ0 = 36,4 %, θ = 0,15 correspond à e ≈ 0,26 (ramené à θ_non_réel = 0,090 quand σ est actif avec e_L = 0,25 ; docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Part du rendement des cotisations employeurs perdue via l\'emploi et les salaires. Source indirecte : l\'étude citée mesure la répercussion sur les salaires (faible hors lien contributif), non la perte de recettes ; centre 0,15 choisi, ramené à 0,090 en part non réelle avec E5.'),
  p('comp.theta.tva', 0.03, 0, 0.08, 'part', 'Commission européenne (DG TAXUD), VAT Gap in the EU 2025 (tableur officiel VAT-GAP-2025-tables.xlsx et fiche France nov. 2026 lus directement) : écart de conformité TVA France = 5,1 % en 2022, 5,6 % en 2023 (12,1 Md€), estimation rapide 2024 = 7,4 % (16,5 Md€), qui borne par le haut la fuite marginale lors d\'une hausse de taux ; centre 0,03 (0–0,08) : choix prudent (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Fraude et achats transfrontaliers (écart de conformité TVA France : 5,6 % en 2023, 7,4 % en estimation rapide 2024, DG TAXUD). Fuite non réelle : elle n’est pas diminuée de la part réelle de l’effet d’offre (E5), dans tous les modes.'),
  p('comp.theta.is', 0.20, 0.15, 0.30, 'part', 'Formule 3.2 (θ = η × τ à τ = 25 %), recalibrée pour la France le 7 déc. 2026 (décision de Patrick) : η = 0,8 au centre (θ = 0,20), 0,6 en bas (0,15), 1,2 en haut (0,30). (1) Semi-élasticité des bénéfices déclarés des multinationales : consensus ≈ 1 (Beer, de Mooij et Liu, J. Econ. Surveys 2020 / FMI WP 18/168, Tableau 2 : η = 0,974) ; en France, données fiscales 2014–2022 : 1,1 sur les bénéfices comptables, 1,9 sur le résultat fiscal (Aliprandi, François, Noyer et Le Pouhaër, EU Tax Observatory WP 34, 2025, document de travail : version antérieure 0,9 et 1,4). (2) Ces estimations portent sur les filiales de multinationales et sur l’écart de taux avec l’étranger ; comme le FMI (Beer, Klemm et Matheson, WP 18/166), on les pondère par leur part de l’IS : grandes entreprises et ETI ≈ 56 % de l’IS brut (Insee–DGFiP, données 2021 ; 54 % de la base imposable en 2017) ; PME domestiques ≈ 0,3 (regroupement au seuil du taux réduit, Bach 2017). Pondéré : 0,56 × (1,0 à 1,9) + 0,44 × 0,3 ≈ 0,7 à 1,2. (3) L’impôt minimum mondial de 15 % (Pilier 2, en vigueur dans l’UE depuis 2024 pour les groupes ≥ 750 M€) réduit l’écart avec les paradis fiscaux de ≈ 25 à ≈ 10 points ; l’OCDE estime que les bénéfices déplacés baissent de moitié environ (Hugger et al., OCDE WP 68, 2024), puis de 23 à 45 % après le paquet « side-by-side » (mise à jour de juillet 2026, chiffre de seconde main). Était 0,25 (0,20–0,38), η = 1 appliqué à toute l’assiette. Repère : le CAE (Focus n° 124, oct. 2025, non relu directement) retient des élasticités de 0,5 à 1 pour un retour à 33,5 %. Baisses de taux : voir comp.is.asym_baisse', 'sourcé (fourchette), centre choisi',
    'Bénéfices déplacés vers d’autres pays : 0,8 % de l’assiette par point de taux (semi-élasticité des multinationales ≈ 1, pondérée par leur part de l’IS, réduite par l’impôt minimum mondial). Fuite non réelle : elle n’est pas diminuée de la part réelle de l’effet d’offre (E5, coût du capital).'),
  p('comp.is.asym_baisse', 0.5, 0, 1, 'part (sans unité)', 'Choix motivé (décision de Patrick du 7 déc. 2026), sans estimation directe séparant hausses et baisses : les bénéfices déplacés reviennent moins qu’ils ne partent. Actifs incorporels déplacés une fois pour toutes, indépendamment des changements de législation (d’après Tørsløv, Wier et Zucman, NBER WP 24701) ; après la baisse américaine de 35 à 21 % (2017), la part des bénéfices étrangers comptabilisés dans les paradis fiscaux est restée ≈ 50 % de 2015 à 2020 (Garcia-Bernardo, Janský et Zucman, NBER WP 30086) ; pas de baisse du transfert de bénéfices après la baisse allemande de ≈ 10 points en 2008 (Brandstetter, FU Berlin DP 2014/10) ; coûts fixes du transfert (Bratta, Santomartino et Acciari 2024 ; Dowd, Landefeld et Moore 2017). Bornes : 0 (aucun retour) à 1 (symétrie)', 'sourcé (fourchette), centre choisi',
    'Part de la réaction de l’IS qui joue lors d’une BAISSE de taux : 0,5 = une baisse ne rapatrie que la moitié des bénéfices qu’une hausse équivalente ferait partir (η × 0,5). 0 = aucun retour, 1 = réaction symétrique.'),
  p('comp.offset.prestations', 0.20, 0, 0.3, 'part', 'Section 2, E3 ; Institut des politiques publiques (IPP), Note n° 129 (sept. 2026, Aubert, Duchesne, Tochev et Tô, modèle TAXIPP, PDF primaire lu directement, pp. 1, 3, Fig. 1 et Tab. 1) : un gel des pensions de base économise 6,6 Md€ bruts mais 5,2 Md€ nets toutes APU, soit un effet de retour mécanique de 21,2 % (« inférieur d\'environ 20 % ») par baisse de l\'IR et de la CSG sur les pensions et hausse des aides sous conditions de ressources (ASPA, APL) ; champ pensions uniquement. Centre calibré à 0,20 par décision de Patrick du 24 nov. 2026 (indexation_pensions et NDC_MODULE ont σ = 0 ; simplification comptable : le retour est imputé au bloc sécurité sociale ; docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Part de l\'économie sur une prestation (indexation des pensions, assurance chômage, module NDC) annulée par des pertes d\'IR/CSG et des hausses d\'ASPA/APL : 20 % par défaut (IPP Note n° 129 sept. 2026, 21,2 % mesuré sur les pensions).'),
  p('comp.offset.pensions_hautes', 0.38, 0.35, 0.45, 'part', 'Décision D-P6 (26 nov. 2026) : retour fiscal mécanique sur les pensions supérieures à 2 000 € bruts/mois (tranches marginales IR à 30 % et 41 % après abattement de 10 % + CSG taux plein 8,3 % / CRDS 0,5 % / CASA 0,3 %, soit 9,1 % dont 5,9 pts déductibles) ; recoupement DREES 2024–2025 et IPP Note n° 129 (sept. 2026) : 35 à 45 % contre 21,2 % sur un gel uniforme', 'sourcé (fourchette), centre choisi',
    'Part de l\'économie brute d\'une sous-indexation ciblée des pensions (> 2 000 €/mois) compensée par la baisse mécanique d\'IR et de CSG/CRDS/CASA sur ces pensions : 38 % au centre (fourchette 35–45 %).'),
  p('comp.offset.tva_indexation', 0.20, 0.15, 0.25, 'part', 'IPP, « Effets budgétaires et redistributifs des mesures socio-fiscales » (juin 2025), tableaux 2.1 et A2.3 : pour un point sur tous les taux, 2,3 Md€ sur 10,8 Md€ nets de la TVA payée par les administrations (21 %) si 80 % de la hausse passe dans les prix, 25 % si elle y passe en entier. Calculs à partir de ces tableaux : 18 à 22 % pour le seul taux normal, environ 16 % si 60 % de la hausse passe dans les prix. Même valeur que france-2040-sim (décision du 23 déc. 2026), confirmée pour ce simulateur le 24 déc. 2026', 'sourcé (fourchette), centre choisi',
    'Une hausse de TVA augmente les prix, donc les pensions et prestations indexées, avec un an de retard : part du rendement ainsi reversée par la sécurité sociale. Une baisse a l\'effet inverse. Sans objet quand l\'inflation endogène est activée : elle calcule déjà cet effet pour les pensions (mais pas pour les autres prestations, environ 0,5 Md€ sur 2,3 selon l\'IPP).'),
  p('comp.offset.age_legal', 0.20, 0.15, 0.33, 'part', 'DREES / DARES (janv. 2022), cité dans Cour des comptes, « Situation financière et perspectives du système de retraites », 20 févr. 2025, p. 67 et note 123 (PDF primaire 297428.pdf lu directement) ; recoupé par Rabaté et Rochut (2020, J. Pension Economics & Finance, lu via résumé). Ventilation : 52 % Unédic (ARE/AREF), 36 % indemnités journalières maladie, 12 % minima sociaux (RSA/ASS), 0 % invalidité/AAH (l\'âge d\'ouverture invalidité reste à 62 ans) ; COR, Rapport annuel juin 2026, partie 2, chapitre 6, pp. 119–120, citant Drees/Dares (séance COR de janvier 2022) : « près d\'un tiers des économies réalisées sur les dépenses de retraite grâce à un recul de l\'âge d\'ouverture des droits serait compensé à court terme par une hausse des dépenses sociales hors retraite ». Centre 0,20 : estimation stabilisée Cour des comptes / Drees-Dares sur la réforme de 2010 ; bas 0,15 : incertitude à la marge 64–65 ans ; haut 0,33 : effet de court terme selon le COR (décision de Patrick, 23 nov. 2026 ; docs/review-age-legal.md)', 'sourcé',
    'Part des économies (ou surcoûts) brutes de pensions d\'une variation de l\'âge légal compensée par des effets de report vers d\'autres prestations sociales (chômage 52 %, maladie 36 %, minima sociaux 12 %, invalidité 0 % tant que son seuil reste à 62 ans). Le centre (0,20) est l\'estimation stabilisée sur la réforme de 2010 ; le haut (0,33, « près d\'un tiers ») correspond à l\'effet de court terme cité par le COR. Appliquée dans E3 au seul levier age_legal.'),
  p('fisc.eps', 0.6, 0.5, 0.65, 'point de PIB par point d\'écart', 'Commission européenne (DG ECFIN), Mourre, Poissonnier et Lausegger (mai 2019), European Economy Discussion Paper 098, PDF primaire dp098_en.pdf lu directement : semi-élasticité du solde public de la France = 0,630 (Tableau I.3 p. 41 : recettes +0,004, dépenses −0,626 ; précédente estimation 2014 : 0,603, Tableau IV.3 p. 49 ; sensibilité par pondérations : 0,60–0,63, Tableau V.1 p. 50 ; moyenne UE 0,50, p. 16). Centre 0,60 conservé dans la fourchette 0,50–0,65 (docs/review-day0-parameters.md)', 'sourcé (fourchette), centre choisi',
    'Quand le PIB baisse de 1 %, le solde se dégrade d\'environ 0,6 point (estimation Commission européenne 2019 pour la France : 0,60–0,63).'),
  p('fisc.eps_offre', 0.436, 0.34, 0.47, 'point de PIB par point d\'écart d\'offre', 'Insee, comptes nationaux 2025, tableau 3.216 (T_3216_fr.xlsx lu directement : prélèvements obligatoires S13+S212 = 1 305,067 Md€, soit 43,632 % du PIB) ; Mourre, Astarita et Princen (Commission européenne, DP 098, 2019) et Girouard et André (OCDE, WP 434, 2005) confirment l\'absence de dépenses cycliques de chômage sur choc d\'offre permanent (ε_offre < ε). Fourchette recommandée (§12 Q2) : bas 0,34 reflétant l\'ajustement tendanciel des dépenses indexées sur les salaires et le PIB nominal à horizon 20–30 ans ; haut 0,47 (élasticité PO > 1 via progressivité IR/IS, hors recettes non fiscales peu élastiques de 0,522) ; docs/baseline-data.md', 'sourcé (fourchette), centre choisi',
    'Quand le PIB baisse durablement par l\'offre (moins de travail ou de capital), les recettes proportionnelles au PIB baissent, mais aucune dépense cyclique ne se déclenche : le solde se dégrade du taux de prélèvements obligatoires, soit environ 0,44 point par point de PIB.'),
  p('dette.M', 8.45, 8, 9, 'années', 'AFT, bulletin mensuel d\'août 2026 : 8 ans 163 jours [S12]', 'sourcé',
    'Durée moyenne avant qu\'un emprunt soit renouvelé.'),
  // Taux de base : une seule valeur décidée (24 déc. 2026). La courbe d'octobre 2026, pondérée par les parts ci-dessous, reste un repère affiché
  // (cmp.marche.*) ; les parts servent aussi au stress-test « Tension OAT », qui ne touche pas les BTF.
  // Parts : encours de dette négociable fin juillet 2026 pour les BTF (220 / 2 882 Md€ = 7,6 %, AFT bulletin d'août 2026 p. 3) ;
  // le reste réparti selon l'émission brute d'OAT de janvier à juillet 2026 (AFT, bulletin d'août 2026, p. 2) : 2–8 ans 107,3 Md€, 10 ans et plus 125,2 Md€
  // (la ligne non étiquetée de 12,1 Md€, probablement indexée, est répartie au prorata). Choix : part du STOCK pour les BTF, car E10 renouvelle une fraction
  // du stock ; le flux brut de BTF (renouvelés plusieurs fois par an) donnerait un poids trompeur.
  p('dette.taux_base', 4.0, 3.75, 4.4, '%', 'Décision de Patrick du 24 déc. 2026, entre trois repères : 3,61 % en moyenne sur les adjudications d\'OAT de janvier à octobre 2026 (cmp.aft.taux_emission.2026) ; environ 4,2 % aux taux de marché de la mi-décembre, bons du Trésor compris (calcul : 3 mois 2,8 %, 5 ans 4,06 %, 10 ans environ 4,5 %, sources secondaires) ; 4 % à long terme pour la Commission européenne, mais seulement après 30 ans (Debt Sustainability Monitor 2025, p. 44). Même valeur que CapiModel et france-2040-sim. Bas : proche des émissions de 2026 ; haut : courbe d\'octobre 2026 (4,39 %, cmp.marche.*), proche du plus haut de l\'année', 'sourcé (fourchette), centre choisi',
    'Taux que paie la France sur une dette nouvelle, avant la prime de risque. C\'est un taux, pas une marge : la prime (dette.beta) s\'y ajoute quand la dette dépasse dette.seuil_prime.'),
  p('dette.part_btf', 220 / 2882, null, null, 'part', 'AFT, bulletin mensuel d\'août 2026, p. 3 : BTF 220 Md€ sur 2 882 Md€ de dette négociable (31 juillet 2026) ; calcul. Part du stock, non du flux brut d\'émission', 'sourcé',
    'Part des bons du Trésor à court terme (BTF) dans les émissions servant à renouveler la dette.'),
  p('dette.part_moyen', (1 - 220 / 2882) * 107.3 / (107.3 + 125.2), null, null, 'part', 'AFT, bulletin d\'août 2026, p. 2 : émission brute d\'OAT janv.–juil. 2026, maturités 2 à 8 ans = 3,7 + 38,9 + 46,1 + 18,6 = 107,3 Md€ sur 232,5 ; calcul', 'sourcé',
    'Part des OAT de 2 à 8 ans (échéances intermédiaires) dans les émissions de renouvellement.'),
  p('dette.part_long', (1 - 220 / 2882) * 125.2 / (107.3 + 125.2), null, null, 'part', 'AFT, bulletin d\'août 2026, p. 2 : 10 ans 79,6 + 15–25 ans 33,4 + 30–50 ans 12,2 = 125,2 Md€ sur 232,5 ; calcul', 'sourcé',
    'Part des OAT de 10 ans et plus dans les émissions de renouvellement.'),
  p('cmp.marche.y_btf', 2.79, 2.5, 3.0, '%', 'AFT, « Dernières adjudications », BTF 3 mois adjugé le 26 octobre 2026 (échéance 3 février 2027) : taux moyen pondéré 2,787 % (https://www.aft.gouv.fr/en/dernieres-adjudications). Rendement d\'adjudication d\'un jour, non une moyenne mensuelle ; 6 mois 3,025–3,104 %, 12 mois 3,365 % au même jour', 'sourcé',
    'Repère de marché, jamais utilisé dans le calcul. Rendement des bons du Trésor à court terme (BTF 3 mois), dernier relevé de l\'AFT. Bas/haut : choix de l\'implémentation autour du point (la moyenne 2025 était de 2,15 %, les 6 et 12 mois sont plus hauts).'),
  p('cmp.marche.y_moyen', 4.1, 4.0, 4.4, '%', 'AFT, « Dernières adjudications », OAT adjugées le 15 octobre 2026 : 25/02/2031 4,01 % ; 25/11/2031 4,10 % (≈ 5,1 ans, retenu comme proxy du 5 ans) ; 25/02/2032 4,16 % ; 25/11/2033 4,41 % (https://www.aft.gouv.fr/en/dernieres-adjudications). Aucun rendement à 5 ans exact ni moyenne mensuelle trouvés. Bas/haut = fourchette des lignes 2031–2033', 'sourcé',
    'Repère de marché, jamais utilisé dans le calcul. Rendement des OAT de 2 à 8 ans : taux d\'adjudication de la ligne novembre 2031 (≈ 5 ans), 15 octobre 2026. Ce n\'est pas un rendement à exactement 5 ans.'),
  p('cmp.marche.y_long', 4.89, 4.4, 5.3, '%', 'Eurostat, série irt_lt_mcby_m (taux obligataire souverain 10 ans France, critère BCE, API officielle lue directement, décision D-P1 du 26 nov. 2026) : octobre 2026 = 4,89 % (moyenne 10 mois janv.–oct. 2026 : 3,89 % ; borne basse 4,4 % proche de la moyenne sept. 2026). Recoupement primaire AFT (tableur 2026-11_hist_mlt.xlsx lu directement) : adjudications OAT long terme (adju_LT) d\'octobre 2026 = 5,04 % en moyenne pondérée (15,61 Md€), cumul janv.–oct. 2026 = 3,99 % (146,29 Md€) ; borne haute 5,3 % encadre le 30 ans (5,27 %). Limite : irt_lt_mcby_m est un 10 ans exact, légèrement inférieur à la moyenne pondérée 10–50 ans en courbe pentue', 'sourcé',
    'Repère de marché, jamais utilisé dans le calcul. Rendement des OAT de 10 ans et plus : référence BCE/Eurostat 10 ans France d\'octobre 2026 (4,89 %, décision D-P1), recoupée par les adjudications long terme de l\'AFT d\'octobre 2026 (5,04 %).'),
  cmp('cmp.aft.taux_emission.2025', 3.14, '%', 'AFT, rapport annuel 2025, p. 5, 24, 29 : titres de moyen et long terme à taux fixe (plus d\'un an, hors indexés) 3,14 % (2,91 % en 2024). Le chiffre global de 2,73 % publié au même endroit couvre l\'ensemble des émissions, BTF de court terme compris (2,12 %) : ce n\'est pas un taux de moyen et long terme', 'Taux moyen à l\'émission 2025 des OAT de moyen et long terme à taux fixe, publié par l\'AFT. Quasi même périmètre que le repère 2026 (3,61 %, adjudications janv.–oct. hors syndications, quand 2025 couvre l\'année entière) : la hausse traduit la montée des rendements en 2026. Repère seulement : le taux pondéré du modèle inclut les BTF et porte sur octobre 2026.'),
  p('cmp.aft.taux_emission.2026', 3.61, null, null, '%', 'Calcul direct sur AFT, historique officiel des adjudications MLT (2026-11_hist_mlt.xlsx lu directement, adjudications du 8 janv. au 15 oct. 2026, hors syndications) : moyenne pondérée par les volumes des seules OAT nominales à taux fixe = 3,605 % ≈ 3,61 % sur 291,60 Md€ (adju_MT 145,31 Md€ à 3,219 % ; adju_LT 146,29 Md€ à 3,989 %). Les OAT indexées (adju_I, 17,24 Md€ à 1,731 %) sont exclues car leur taux est réel, hors inflation : les inclure, comme le faisait l\'ancien chiffre de 3,50 %, mélangeait taux réels et nominaux. Hors syndications, donc pas strictement identique au futur chiffre annuel de l\'AFT. Chiffre en cours d\'année (affichage seul, jamais utilisé dans le calcul)', 'sourcé (calcul)',
    'Taux moyen pondéré des adjudications d\'OAT nominales à taux fixe de moyen et long terme, janvier à octobre 2026 (3,61 % sur 291,6 Md€ ; OAT indexées exclues car leur taux est réel). Quasi même périmètre que le repère 2025 (3,14 %, année entière, syndications comprises). Affichage seul, jamais utilisé dans le calcul.'),
  p('dette.i_moy_2025', 1.9, null, null, '%', 'Cour des comptes : 65,7 Md€ en 2025, 2,2 % du PIB [S14] ; calcul : 64,7 / moyenne (3 306,1 ; 3 460,1)', 'sourcé',
    'Taux moyen payé sur toute la dette.'),
  // β : sourcé en fourchette seulement. Lu (pages récupérées le 18 nov. 2026) : Banque de France WP 494 ; résumé de Laubach (2009) sur le site de la Fed.
  // Non lu faute d'accès : le coefficient de la dette de Laubach (2009), Attinasi et al., Gruber et Kamin, Ardagna et al., Baldacci et Kumar, le DSM.
  p('dette.beta', 3, 1, 5, 'pb par point de PIB de dette',
    'Fourchette : Bortoli, Harreau et Pouvelle, Banque de France, Working Paper n° 494 (juin 2014), « Determinants of OECD countries\' sovereign yields », 22 pays de l\'OCDE, janv. 1999 – déc. 2013, écart du rendement à 10 ans sur le taux de swap, dette/PIB : 0,5 pb par point (tableau 3, modèle de base, non significatif) ; 1,3 pb (variante macro, significatif à 10 %) ; long terme PMG 0,7 pb (tableau 8 ; « 10 points de dette = 7 pb ») ; court terme PMG 4,5 pb ; zone euro après Lehman : −1,7 pb, non significatif (tableau 6) ; aucun seuil ni test de non-linéarité. '
    + 'Laubach (2009, Journal of the European Economic Association 7(4), 858-885 ; Fed, FEDS 2003-12), États-Unis, projections CBO/OMB : +1 point de déficit projeté/PIB = environ +25 pb sur les taux longs (résumé lu sur le site de la Fed) ; le résumé publié de l\'article donne 3 à 4 pb par point de dette projetée/PIB (la version de travail de 2003 : 4 à 5 pb). '
    + 'Kirpson et Staehr (Banque d\'Estonie, WP 2025-06, PDF primaire lu directement), zone euro, panel annuel 1999–2024, effets fixes et variables instrumentales : +1 point de dette/PIB = +2,95 à +3,12 pb*** sans non-linéarité statistiquement significative ; Pamies, Carnot et Pătărău (Commission européenne, DP 141, 2021, PDF primaire lu directement) : +2,91 pb*** en linéaire (4–6 pb au-delà de 100 % du PIB). Fed, FEDS 2026-031 (États-Unis, étude d\'événement) : 1 à 2 pb sur le taux neutre et 2 à 3 pb sur la prime de terme à 10 ans (résumé lu). '
    + 'Centre 3 : consensus zone euro de Pamies et al. (2021) et Kirpson et Staehr (2025), bas de Laubach ; bas 1 (≈ long terme de la Banque de France, 0,7), haut 5 (≈ court terme de la Banque de France, 4,5 ; Laubach 2003, 4 à 5). '
    + 'Ancre : la prime se mesure au-delà d\'un seuil fixe (dette.seuil_prime, ratio de 2027) : c\'est une convention du modèle, non une norme de la littérature (qui estime un effet de niveau, linéaire, sur le taux). '
    + 'Limites (décision D-P4) : les estimations portent sur des ratios de 40 à 180 % du PIB ; un indicateur explicite signale désormais tout franchissement de 180 % du PIB comme extrapolation hors échantillon.',
    'sourcé (fourchette), centre choisi',
    'Hausse du taux d\'émission quand la dette dépasse dette.seuil_prime : 3 points de base par point de PIB au centre (1 à 5), moins si la réforme est jugée crédible (dette.beta_credible). Hypothèse du modèle : les estimations empiriques sont dispersées et faibles pour la zone euro ; cette pente décide du chemin de dette à 30 ans (voir la note de modèle, E9).'),
  p('dette.seuil_prime', 119, null, null, '% du PIB',
    'Choix de modélisation (décision de Patrick du 24 déc. 2026 : la règle de crise de CapiModel dans les trois modèles ; CapiModel, rpThreshold1) : ratio de dette de départ de 2027. Repère de marché fixe : il ne bouge ni avec les leviers ni avec les chocs', 'estimé (analyse interne)',
    'Dette au-delà de laquelle les prêteurs demandent une prime de risque. En dessous, la prime est nulle ; elle n\'est jamais négative.'),
  p('dette.beta_credible', 1, null, null, 'pb par point de PIB de dette',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, rpSlopeReform) : bas de la fourchette de dette.beta', 'estimé (analyse interne)',
    'Prime par point de dette quand les marchés jugent la réforme crédible : elle abaisse la dette moyenne d\'ici 2056 d\'au moins dette.credit.baisse_min points (calcul sans prime), la dette n\'a pas augmenté l\'année précédente et elle reste sous dette.credit.dette_max.'),
  p('dette.credit.baisse_min', 10, null, null, 'points de PIB',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, reformMaterialityPp)', 'estimé (analyse interne)',
    'Baisse minimale de la dette moyenne 2027–2056, par rapport à l\'absence de mesures, pour qu\'une réforme soit jugée crédible. Les deux trajectoires sont comparées sans prime de risque.'),
  p('dette.credit.dette_max', 200, null, null, '% du PIB',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, creditCeilingPct)', 'estimé (analyse interne)',
    'Dette au-delà de laquelle aucune réforme n\'obtient la prime réduite. CapiModel fait une exception quand un fonds couvre la dette ; ce simulateur n\'a pas de fonds.'),
  p('dette.panique.seuil', 150, null, null, '% du PIB',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, calibration « stress »)', 'estimé (analyse interne)',
    'Option « panique des marchés » : dette à partir de laquelle la prime de panique remplace la prime ordinaire (jamais plus basse qu\'elle). Sans l\'option, ce paramètre ne sert pas.'),
  p('dette.panique.beta', 25, null, null, 'pb par point de PIB de dette',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, calibration « stress ») : environ huit fois la pente centrale. Scénario de crise, non une estimation', 'estimé (analyse interne)',
    'Option « panique des marchés » : prime par point de dette au-delà de dette.panique.seuil, jamais inférieure à la prime ordinaire.'),
  p('dette.panique.beta_credible', 5, null, null, 'pb par point de PIB de dette',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, calibration « stress »)', 'estimé (analyse interne)',
    'Option « panique des marchés » : prime par point de dette quand la réforme est jugée crédible.'),
  p('dette.taux_max', 15, null, null, '%',
    'Choix de modélisation (décision de Patrick du 4 déc. 2026, CapiModel, r_d_cap) : au-delà, le pays n\'a plus accès aux marchés', 'estimé (analyse interne)',
    'Plafond du taux d\'une dette nouvelle, prime comprise.'),
  p('dette.restructuration.dette', 250, null, null, '% du PIB',
    'Choix de modélisation (CapiModel, GREEK_COLLAPSE_TRIGGER_PCT). Repères : Reinhart et Rogoff (« This Time Is Different ») ne trouvent aucun pays ayant gardé plus de 300 % sans restructuration (cité d\'après CapiModel) ; Japon, 258 % en 2020 (FMI), record des économies avancées. Plus bas pour un pays de la zone euro, soumis aux règles budgétaires européennes', 'estimé (analyse interne)',
    'Dette au-delà de laquelle le simulateur suppose une restructuration forcée : l\'État ne rembourse plus tout ce qu\'il doit. Les courbes s\'arrêtent cette année-là.'),
  p('dette.restructuration.taux', 14.5, null, null, '%',
    'Choix de modélisation (CapiModel, GREEK_R_D_RESTRUCTURE_TRIGGER) : 0,5 point sous le plafond dette.taux_max', 'estimé (analyse interne)',
    'Taux d\'une dette nouvelle à partir duquel le simulateur suppose une restructuration forcée, même si la dette est plus basse.'),
  p('emploi.kappa', 0.35, 0.30, 0.45, 'point de chômage par % de PIB (écart de demande)', 'Ball, Leigh et Loungani (NBER WP 18668 / FMI WP 13/10, PDF primaire lu directement, Tableaux 5–6 pp. 29–30 ; publié JMCB 2017) : coefficient d\'Okun estimé pour la France = −0,367*** (erreur-type 0,044 ; pré-1995 −0,400, post-1995 −0,335) ; centre 0,35 (décision de Patrick du 22 déc. 2026, docs/review-unemployment.md), fourchette 0,30–0,45',
    'sourcé (fourchette), centre choisi',
    '1 % de PIB de demande en moins : 0,35 point de chômage en plus. Depuis le 22 déc. 2026, la loi d\'Okun ne porte que sur l\'écart de DEMANDE (yD) ; les effets d\'offre durables passent par le taux structurel (leviers du marché du travail et coin fiscal, lignes emploi.u.*).'),
  // Chômage structurel u*(t) et écart transitoire (décisions de Patrick des 21 et 22 déc. 2026 ; docs/review-unemployment.md, docs/model-note.md E12)
  p('emploi.u_star.2025', 7.8, 7.7, 7.9, '% de la population active', `Banque de France, Bulletin n° 264/1 (Devulder et Palladino, mai–juin 2026) : chômage structurel ≈ 7,8 % en 2025 (étiquette du graphique, lue par la revue docs/review-unemployment.md ; chômage observé 2025 = 7,7 %) ; recul de 1,3 point de 2015 à 2025, dont plus de 80 % dû aux réformes`, 'estimé (littérature)',
    'Taux de chômage structurel de départ (2025) : le taux vers lequel l\'économie revient quand la demande est normale, compte tenu des institutions et des politiques en place. Lu sur un graphique de la Banque de France (± 0,1 point).'),
  p('emploi.u_star.2040', 7.0, 6.0, 7.8, '% de la population active', 'COR, rapport annuel de juin 2026 : « Le COR a décidé de conserver une cible de taux de chômage de 7 % à partir de 2040 » (variantes 5 % et 10 %) ; bas 6,0 % = prolongement du rythme 2015–2025 (−0,13 pt/an, BdF, soit 5,9 % en 2040, arrondi) ; haut 7,8 % = aucun nouveau recul (docs/review-unemployment.md)', 'estimé (littérature)',
    'Taux structurel atteint en 2040 (trajectoire linéaire depuis 2025, constante ensuite). Le centre est l\'hypothèse du COR, cohérente avec la dérive des retraites utilisée par le moteur.'),
  p('emploi.prev.2027', 8.4, 8.2, 9.2, '% de la population active', 'Banque de France, Projections macroéconomiques, 18 déc. 2026 : « Le taux de chômage atteindrait un pic à 8,4 % en 2027, avant de diminuer progressivement à 8,0 % en 2029 » ; haut : Commission européenne, prévisions d\'automne 2026 (9,2 % en 2027) ; bas : choix interne', 'sourcé (fourchette), centre choisi',
    'Chômage prévu en 2027 (pic) : sert à mesurer l\'écart transitoire au taux structurel. 2028 est interpolé entre 2027 et 2029.'),
  p('emploi.prev.2029', 8.0, 7.8, 9.8, '% de la population active', 'Banque de France, Projections macroéconomiques, 18 déc. 2026 (8,0 % en 2029) ; haut : Commission européenne, automne 2026 (9,8 % en 2028, dernière année publiée) ; bas : choix interne', 'sourcé (fourchette), centre choisi',
    'Chômage prévu en 2029 : dernier point de la prévision avant la fermeture de l\'écart transitoire.'),
  p('emploi.ecart.annee_fermeture', 2032, 2030, 2035, 'année', 'Choix de Patrick (22 déc. 2026) : l\'écart au taux structurel se referme linéairement entre 2029 et 2032', 'estimé (analyse interne)',
    'Année où l\'écart transitoire (chômage au-dessus du taux structurel, dû à une demande faible et à l\'incertitude sur les politiques publiques) est refermé.'),
  p('emploi.ecart.persistance', 0, 0, 0.5, 'part de l\'écart 2029', 'Analyse interne (docs/review-unemployment.md, hystérésis) : 0 = l\'écart se referme entièrement ; 0,5 = la moitié persiste (chômage de longue durée)', 'estimé (analyse interne)',
    'Part de l\'écart de 2029 qui ne se referme pas. À 0,5, une moitié de l\'excès de chômage devient durable, par exemple si sa cause est une politique qui persiste. Elle reste comptée dans l\'écart, pas dans le taux structurel.'),
  p('emploi.u.coin', 0.28, 0.14, 0.56, 'point de chômage par point de coin fiscal', 'Bassanini et Duval (OCDE, Employment patterns in OECD countries, 2006) : « a 10 percentage point reduction in the tax wedge [...] would be associated with a drop in the unemployment rate by about 2.8 [...] percentage points » (lu par la revue docs/review-unemployment.md) ; fourchette ×0,5 / ×2 (docs/review-unemployment.md). Recoupement : Mésange (Cour des comptes, avril 2025) donne +0,3 point de chômage à 10 ans pour +1 point de cotisations employeurs, contre +0,13 ici au centre et +0,27 en haut ; effet total sur le PIB (σ + emplois) voisin de Mésange G2017/04 pour les cotisations, un peu plus faible pour la CSG, plus fort pour l\'IR (docs/model-note.md, E12)', 'estimé (littérature)',
    'Effet durable sur le chômage structurel d\'un point de coin fiscal sur le travail (écart entre coût du travail et salaire net) : passe par la négociation salariale, canal distinct de l\'offre de travail déjà comptée dans σ. Les emplois créés ou détruits entrent dans le PIB et dans le solde (impôts, cotisations, allocations chômage).'),
  obs('emploi.remuneration_salaries.2025', 1536.2, 'Md€', 'Insee, comptes nationaux annuels 2025 (base 2020), tableau 1.105 « Produit intérieur brut : les trois approches à prix courants », ligne D1 (T_1105_fr.xlsx lu directement) : 1 536,2 Md€ en 2025 (PIB 2 991,1 Md€)',
    'Rémunération des salariés (salaires bruts et cotisations employeurs) : convertit le rendement d\'un impôt sur le travail en points de coin fiscal. Ne comprend pas le revenu des indépendants (effet de l\'IR surestimé d\'environ 7 %).'),
  p('emploi.coin.part_travail.tva', 0, 0, 0.3, 'part', 'Analyse interne : le coin fiscal de l\'OCDE exclut les impôts sur la consommation (centre 0) ; en cas favorable, la TVA pèse aussi sur le salaire réel de consommation : part 0,3 = moitié de la part de la consommation financée par les revenus du travail (≈ 0,6), l\'indexation des salaires et des revenus de remplacement absorbant le reste', 'estimé (analyse interne)',
    'Part du rendement de la TVA traitée comme un coin fiscal sur le travail (0 au centre ; seulement dans le cas le plus favorable).'),
  p('emploi.u.lag.coin', 10, 7, 15, 'années', 'docs/review-unemployment.md (cotisations employeurs : L = 10, t0 = 0) ; Mésange, effets à 10 ans (Cour des comptes, avril 2025)', 'estimé (analyse interne)',
    'Années pour que l\'effet du coin fiscal sur le chômage structurel soit complet (montée linéaire dès l\'entrée en vigueur).'),
  p('emploi.u.assurance_chomage', 0.035, 0.018, 0.053, 'point de chômage par % de la ligne (plus de générosité)', `Banque de France, Bulletin n° 264/1 (Devulder et Palladino, mai–juin 2026) : la réforme de 2023 (durée maximale −25 %, ≈ −4 mois) réduit le chômage structurel de 0,4 point (taux d'emploi +0,3 point) ; Unédic, « Effets de l'adaptation des règles d'assurance chômage à la conjoncture », synthèse, juill. 2023 (PDF primaire lu directement) : « les moindres dépenses d'allocation atteindraient alors 4,2 Md€ » en régime de croisière, soit 11,3 % des allocations 2025 (37,2 Md€) ; 0,4 / 11,3 = 0,035 ; fourchette ×0,5 / ×1,5 (docs/review-unemployment.md). Décision de Patrick du 22 déc. 2026 (« faute de mieux »)`, 'estimé (analyse interne)',
    'Effet durable sur le chômage structurel de 1 % de générosité en plus de l\'assurance chômage : +0,035 point (−0,35 point pour un resserrement de 10 %). Le même retour à l\'emploi fixe l\'effet sur le PIB (σ calculé : effet sur le chômage × productivité relative ÷ (1 − taux de chômage)) et partage son calendrier (offre.lag.assurance_chomage, offre.t0.assurance_chomage). Ne pas réappliquer la réforme de 2023, déjà dans la référence.'),
  p('emploi.productivite_retour', 0.85, 0.70, 1.00, 'part', 'Hypothèse interne, sans source directe : productivité des personnes revenant à l\'emploi, rapportée à la moyenne (même valeur que l\'hypothèse de travail retenue pour les travailleurs immigrés dans la recherche de déc. 2026)', 'estimé (analyse interne)',
    'Convertit en PIB les emplois créés par une baisse du chômage structurel (assurance chômage, impôts sur le travail) : un retour à l\'emploi apporte 85 % de la production d\'un emploi moyen. Les cas bas et haut gardent cette valeur centrale, pour ne pas cumuler les extrêmes.'),
  p('emploi.u.age_legal', 0.15, 0.06, 0.27, 'point de chômage par année d\'âge légal', 'docs/review-unemployment.md (analyse interne, non sourcée) : effet d\'attente des seniors restés plus longtemps sur le marché du travail ; COR et Cour des comptes : l\'effet s\'estompe (« effet horizon »), rythme non publié', 'estimé (analyse interne)',
    'Hausse temporaire du chômage par année d\'âge légal en plus : elle monte pendant 5 ans, puis s\'estompe jusqu\'à 0 en 15 ans (forme retenue par Patrick le 22 déc. 2026). L\'âge légal relève surtout l\'emploi des seniors (effet d\'offre σ).'),
  p('emploi.u.age_legal.pic', 5, 3, 7, 'années', 'Choix de forme (22 déc. 2026), aucune source publiée sur le rythme', 'estimé (analyse interne)',
    'Années entre l\'entrée en vigueur et le maximum de l\'effet d\'attente de l\'âge légal sur le chômage (montée linéaire, comme la montée en charge par génération).'),
  p('emploi.u.age_legal.fin', 15, 10, 20, 'années', 'Choix de forme (22 déc. 2026), aucune source publiée sur le rythme', 'estimé (analyse interne)',
    'Année (depuis l\'entrée en vigueur) où l\'effet d\'attente de l\'âge légal sur le chômage a disparu.'),
  // ref.derive (D7)
  p('ref.derive.a_retraites', COR, COR_PROD_HAUTE, COR_PROD_BASSE, '% du PIB, par année', 'COR, rapport annuel de juin 2026 [S23], fichier Données_RA2026_P2.xlsx (lu directement), figure 2.2 (scénario de référence) et figure 2.22 (variantes de productivité) : séries annuelles 2025–2070, arrondies à 0,01 pt (14,12 % en 2025, 14,00 % en 2036, 14,04 % en 2040, 14,37 % en 2050, 14,62 % en 2056, 15,30 % en 2070 ; productivité 1,0 % : 14,49 % en 2070 ; 0,4 % : 16,14 %). Champ : régimes obligatoires y compris FSV, hors RAFP ; législation en vigueur (suspension de la réforme de 2023 incluse)', 'sourcé',
    'Dépenses de retraites à droit en vigueur, année par année ; le vieillissement est l\'écart avec 2025. Bas/haut : variantes de productivité 1,0 % / 0,4 % du COR, année par année.'),
  p('ref.derive.a_sante', 1.37 / 45, 0.66 / 45, (1.37 + 2.89) / 45, 'points de PIB par an', 'Commission européenne, 2024 Ageing Report (Institutional Paper 279, ip279_en.pdf et annexe statistique lus directement, Tableaux II.1.107 et II.1.114, fiche France p. 275 ; décision D-P2 du 26 nov. 2026 : rebasage 2025 → 2070) : dépense publique de santé (HC) 8,41 % du PIB en 2025 → 9,07 % en 2070 (+0,66 pt ; 8,75 % en 2022) ; soins de longue durée (LTC) 1,90 % → 2,61 % (+0,71 pt). Centre = HC + LTC = +1,37 pt / 45 ans = 0,0304 pt/an (décision de Patrick du 8 déc. 2026 : la dépendance n\'est couverte ni par le COR, limité aux retraites, ni par ref.derive.b_autres, estimée hors santé GF07 et vieillesse GF1002 ; recouvrement mineur : la dépendance des personnes handicapées, en GF1001, reste dans b_autres). Bas = santé seule, 0,66 / 45 = 0,0147 pt/an. Haut = scénario de risque de la Commission (même rapport, Tableau I.5.5 p. 158, lu directement : pour la France, santé + LTC +3,0 pt de PIB de plus que le scénario de référence sur 2022–2070, dont 0,3 pt sur 2022–2030), rebasé 2025 → 2070 : 1,37 + (3,0 − 0,3 × 3/8) ≈ 4,26 pt / 45 ans ≈ 0,095 pt/an. Le profil réel de la dépendance est concentré sur 2026–2045 ; la dérive linéaire le lisse', 'sourcé (fourchette), centre choisi',
    'Dérive annuelle de la dépense publique de santé et de dépendance due au vieillissement, en points de PIB par an (scénario de référence de la Commission, rebasé 2025 → 2070 : +1,37 pt sur 45 ans, dont santé +0,66 pt et soins de longue durée +0,71 pt). Bas : santé seule ; haut : scénario de risque de la Commission (+4,3 pt). Pas de double comptage avec les retraites (COR) ni avec ref.derive.b_autres (estimée hors santé GF07 et vieillesse GF1002).'),
  p('ref.accises_fossiles', 34.0, 32.3, 34.0, 'Md€ 2025', 'FIPECO, « Les taxes sur les carburants » (6 juil. 2026) : 30,5 Md€ d\'accise sur les produits pétroliers en 2025 (comptabilité nationale) ; Opéra Énergie (23 sept. 2026, d\'après Les Echos) : 3,5 Md€ sur le gaz. Bas : 28,8 Md€ de produits pétroliers selon Opéra Énergie', 'sourcé (calcul)',
    'Taxes existantes sur les carburants et le gaz. Sans réforme, elles baissent par rapport au PIB avec la consommation d\'énergies fossiles (assiette.fossile), à partir de 2029.'),
  p('ref.accises_fossiles.part_locale', 0.37, null, null, 'part', 'Calcul : 12,1 Md€ reçus par les collectivités sur 33,1 Md€ en comptabilité budgétaire en 2025 (FIPECO ; gaz : 3,5 Md€, supposés aller à l\'État)', 'sourcé (calcul)',
    'Part de cette perte supportée par les collectivités ; le reste par l\'État.'),
  p('ref.derive.b_autres', 0.03, 0, 0.09, 'points de PIB par an', 'Estimation interne calculée sur séries officielles Eurostat (gov_10a_exp, gov_10a_main, nama_10_gdp, France S13, 1995–2024, API lue le 24 nov. 2026 ; src/engine/internal-derivations.js, docs/review-day0-parameters.md §4) : dépense primaire hors vieillissement (TOTAL − intérêts D41PAY − santé GF07 − vieillesse GF1002 = 32,66 % PIB en 2024). Formule D7 face à g_pot = 1,05 % (automne 2026) : s_2024 × max(0, g_dép − g_pot) sur 5 fenêtres structurelles = +0,094 (1995–2024, borne haute 0,09), +0,088 (2000–2024), +0,033 (2007–2024, médiane des 5 fenêtres), 0 (2011–2024 et 2011–2019, plancher D7 à 0). Valeur interne retenue : médiane arrondie = +0,03 pt/an (était +0,05 à g_pot = 1,00 % en Day 0)', 'estimé (analyse interne)',
    'Dérive annuelle des dépenses primaires hors vieillissement (intérêts, santé GF07 et vieillesse GF1002 exclus) : valeur interne de +0,03 point de PIB par an estimée sur Eurostat 1995–2024 face à g_pot = 1,05 % (médiane des 5 fenêtres structurelles = +0,033 ; fourchette 0 à +0,09 ; détail dans la vue avancée de l\'onglet Hypothèses).'),
  p('ref.spb', SPB, SPB_BAS, SPB_HAUT, '% du PIB, par année', 'Calcul : soldes publics prévus par la Commission européenne (automne 2026, mesures du projet de budget 2027 comprises, puis politique inchangée en 2028 : −5,5 % en 2026, −5,4 % en 2027, −5,7 % en 2028, cmp.ce.solde.*) + charge d\'intérêts calculée par ce moteur avec un taux de base de 4,0 % (2,52 %, 2,90 %, 3,23 % du PIB ; la Commission : 2,6 %, 3,0 %, 3,3 %, cmp.ce.interets.*). Décision de Patrick du 24 déc. 2026 (france-2040-sim, docs/DECISION_NO_REFORM_PATH.md) ; remplace l\'ancrage sur 2026 seul (−2,8 %, RESF 2027) et le retrait explicite de la CEBGE, que la Commission compte elle-même. Bas / haut : ±0,1 point, arrondi des chiffres publiés. À réviser avec la prévision de printemps : celle-ci précède l\'adoption du budget 2027 (18 déc. 2026)', 'sourcé (calcul)',
    'Solde primaire (hors intérêts) sans réforme, de 2026 à 2028. Nombres fixes : une mesure ou un autre taux d\'intérêt ne les change pas. Après la dernière année de la série, le solde est maintenu, moins la dérive (vieillissement, autres dépenses, taxes sur les énergies fossiles).'),
]

// ---------- 4bis. Effets d'offre (E5, note de modèle) : σ par mesure, délai de montée en charge L et délai de grâce t0 ----------
// σ : effet de long terme sur le niveau du PIB, en % du PIB par unité du levier (voir src/engine/supply.js).
// Valeurs : revue de preuves Gemini (docs/review-supply-effects-gemini.md), après les corrections et les décisions de Patrick du 17 novembre 2026.
// Les études citées par Gemini n'ont été lues que sur résumé ou synthèse ; les sources de 2026 ne sont pas vérifiées.
const GEM = 'Revue de preuves Gemini (docs/review-supply-effects-gemini.md, 17 nov. 2026 ; études lues sur résumé ou synthèse seulement)'
const LAG_SRC = 'Calibration sur modèles structurels primaires lus directement : Insee / DG Trésor, Mésange G2017/04 (mai 2017, profils d\'ajustement à 5–10 ans) ; Commission européenne, QUEST III (Varga et in \'t Veld, Economic Papers 541, 2014) ; CBO et OCDE (Égert et Gal, 2017)'
const lag = (id, v, lo, hi, lib) => p(`offre.lag.${id}`, v, lo, hi, 'années', `${LAG_SRC} — ${lib}`, 'sourcé (fourchette), centre choisi',
  `Nombre d'années après l'entrée en vigueur de la mesure pour atteindre l'effet d'offre complet (${lib}).`)
const t0 = (id, v, lo, hi, lib) => p(`offre.t0.${id}`, v, lo, hi, 'années', `${LAG_SRC} — ${lib}`, 'sourcé (fourchette), centre choisi',
  `Délai de grâce avant que l'effet d'offre ne démarre (${lib}).`)

// Éducation : Gemini donne 0 / +0,8 / +2,5 % du PIB par point de PIB de dépense ; Patrick retient 0 / 0 / +0,8.
// Conversion en % du PIB par % de la ligne : 1 % de la ligne = 149,6/100 Md€ (COFOG 2025, base.cofog.enseignement) ; 1 point de PIB = 2 991/100 Md€ (base.pib.2025).
const SIGMA_ENS_HAUT = 0.8 * (149.6 / 100) / (2991 / 100)

const offre = [
  p('offre.sigma.enseignement', 0, 0, SIGMA_ENS_HAUT, '% du PIB (niveau) par % de la ligne', `${GEM}, n° 9 ; Bénabou, Kramarz et Prost (2009) ; DEPP 2026 (non vérifié) ; Jackson, Johnson et Persico (2016). Gemini : 0 / +0,8 / +2,5 par point de PIB de dépense ; fourchette retenue par Patrick (17 nov.) : 0 / 0 / +0,8. Conversion : 0,8 × 1,496 / 29,91 = 0,0400 (COFOG 2025)`, 'sourcé (fourchette), centre choisi',
    'Effet de long terme sur le niveau du PIB d\'une hausse de 1 % de la ligne « enseignement » (capital humain), symétrique pour une baisse. Le centre est nul parce que le levier n\'est pas ciblé (variation uniforme de la dépense) et que les évaluations françaises ne montrent pas d\'effet durable ; le haut suppose une dépense bien ciblée. Conversion : 1 % de la ligne = 1,49 Md€ = 0,0498 % du PIB, donc 0,8 % du PIB par point de PIB de dépense vaut 0,8 × 0,0498 = 0,040 % du PIB par % de la ligne. Effet attendu après 35 ans, à partir de 8 ans.'),
  lag('enseignement', 35, 25, 50, 'renouvellement générationnel du capital humain, EC QUEST EP 541'), t0('enseignement', 8, 5, 10, 'durée de la scolarité avant l\'entrée sur le marché du travail'),
  lag('tva', 5, 4, 8, 'ajustement offre de travail et salaires réels, Mésange G2017/04'), t0('tva', 0, 0, 1, 'effet dès l\'entrée en vigueur'),
  p('offre.sigma.age_legal', 0.50, 0.30, 0.70, '% du PIB (niveau) par année d\'âge légal', `DG Trésor, « Simulations pour le COR », mars 2026 (COR, séance du 26 mars 2026, document n° 3, Tableau 4, méthode comptable, AOD 64 → 65 ans avec montée en charge immédiate et complète) : PIB +0,5 % à 2 et 5 ans, +0,6 % à 10 ans, +0,7 % à « 20 ans » (simulé à 18 ans) ; emploi +142 000, +198 000, +210 000 ; solde APU +0,4 / +0,5 pt de PIB ; hypothèses : élasticité unitaire du PIB à l'emploi, productivité des seniors égale à la moyenne, statuts d'activité figés (pas d'effet sur le chômage), donc estimation haute ; Mésange jugé inadapté à un décalage de l'AOD. COR, Rapport annuel juin 2026, partie 2, chapitre 6, Tableau 2.10 p. 123 (DG Trésor, I-MIP CepreHANK, OFCE EmeRaude) : PIB +0,1 à +0,5 % à 2 ans, +0,5 à +0,7 % à 10 ans, +0,1 à +0,8 % à 20 ans ; emploi +160 000 à +250 000 à 10 ans, +200 000 à +240 000 à 20 ans ; solde primaire APU +0,3 à +0,6 pt à 10 ans, +0,3 à +0,65 pt à 20 ans (le texte pp. 122–123 indique +0,7 à +0,9 point de PIB à long terme : incohérence relevée entre texte et tableau). Centre +0,50 : bas de la fourchette des modèles à 10 ans, pour tenir compte d'une productivité et d'une durée du travail des seniors inférieures à la moyenne (choix) ; haut +0,70 : méthode comptable DG Trésor à 20 ans ; bas +0,30 : substitution et bas de la fourchette à 20 ans. Décision de Patrick du 23 nov. 2026 (remplace +0,15 / +0,30 / +0,50 du 17 nov.) ; voir aussi Cour des comptes, 20 févr. 2025, pp. 66–68 ; ${GEM}, n° 1 ; docs/review-age-legal.md`, 'sourcé (fourchette), centre choisi',
    'Effet de long terme sur le niveau du PIB d\'un relèvement d\'un an de l\'âge légal de départ en retraite, via l\'emploi des seniors. Le centre (+0,50) se situe au bas de la fourchette des modèles du COR à 10 ans (+0,5 à +0,7 %), car les simulations supposent une productivité des seniors égale à la moyenne et aucun effet sur le chômage ; le taux d\'emploi chute entre 60 et 65 ans (40 % pour les 60–64 ans contre 77 % pour les 55–59 ans, Cour des comptes p. 66). Dans E7, ε_offre = 43,6 % (tous prélèvements obligatoires) capte déjà 100 % du retour fiscal y compris les cotisations retraites (~20,5 %), exclues de rend.age_legal.* pour éviter tout double compte (docs/review-age-legal.md).'),
  p('offre.emplois_par_pt_pib.age_legal', 315000, 300000, 330000, 'emplois par point de PIB (niveau)', 'Calcul sur DG Trésor, « Simulations pour le COR », mars 2026 (COR, séance du 26 mars 2026, document n° 3, Tableau 4, méthode comptable, AOD 64 → 65 ans) : +198 000 emplois pour un PIB +0,6 % à 10 ans, soit ≈ 330 000 emplois par point de PIB ; +210 000 emplois pour +0,7 % à « 20 ans », soit 300 000. Centre 315 000 : milieu des deux ratios (choix). Ce ratio reflète l\'hypothèse d\'élasticité unitaire du PIB à l\'emploi de la DG Trésor (1 % d\'emplois en plus = 1 % de PIB en plus, productivité des seniors égale à la moyenne), donc ≈ 1 % de l\'emploi total. Le catalogue ne contient pas de paramètre d\'emploi total (base.emploi*) : la conversion est tirée du même document que offre.sigma.age_legal pour rester cohérente avec lui', 'sourcé (calcul)',
    'Nombre d\'emplois correspondant à 1 % de PIB pour le relèvement de l\'âge légal, déduit des simulations de la DG Trésor pour le COR (emplois / effet sur le PIB). Sert uniquement à l\'affichage : emplois implicites = σ (offre.sigma.age_legal, cas choisi) × années d\'âge légal × ce ratio ; il n\'entre pas dans le calcul du solde. Hypothèse d\'élasticité unitaire du PIB à l\'emploi : si les seniors ajoutés sont moins productifs que la moyenne, un même effet sur le PIB suppose davantage d\'emplois.'),
  lag('age_legal', 6, 5, 10, 'montée en charge des cohortes LFSS 2026 et simulations COR'), t0('age_legal', 0, 0, 0, 'effet dès la première génération concernée'),
  p('offre.sigma.lvt', 0.20, 0.10, 0.45, '% du PIB (niveau), remplacement complet', `${GEM}, n° 15 (Gemini : +0,10 / +0,30 / +0,60 pour le remplacement des DMTO et de la taxe foncière) ; Patrick (17 nov.) : taxe foncière seule, sans les DMTO, +0,10 / +0,20 / +0,45. Non lu par le module LVT depuis le 24 nov. 2026 (D2, docs/review-lvt-module.md §6)`, 'sourcé (fourchette), centre choisi',
    'Effet de long terme sur le niveau du PIB du remplacement intégral de la taxe foncière par une taxe sur la valeur du sol, à rendement égal et sans toucher aux droits de mutation (calibrage du 17 nov. 2026). Ce paramètre n\'est pas lu par le module LVT : ses scénarios S1 à S3 remplacent aussi les DMTO, hors du champ de ce calibrage, et le module applique la décision D2 (effet d\'offre central nul ; borne OCDE en cas haut, si l\'option est cochée). Seuls les délais offre.lag.lvt et offre.t0.lvt, calibrés pour ce σ, sont repris. La moitié haute de la fourchette suppose un assouplissement des règles d\'urbanisme.'),
  lag('lvt', 12, 10, 20, 'ajustement du bâti et de l\'usage des sols (lu par le module LVT pour la borne OCDE)'),
  t0('lvt', 1, 1, 2, 'délai initial d\'adaptation immobilière (lu par le module LVT pour la borne OCDE)'),
  // Assurance chômage : σ calculé (supply.js) à partir de emploi.u.assurance_chomage, plus de paramètre offre.sigma.* propre.
  lag('assurance_chomage', 3, 2, 5, 'retour à l\'emploi des chômeurs, durée moyenne d\'indemnisation'), t0('assurance_chomage', 0, 0, 1, 'effet dès l\'entrée en vigueur'),
  // Leviers fiscaux (cotisations, CSG, TVA, IR, IS) : σ calculé à partir de offre.e_L et des paramètres de la section 4ter (supply.js), plus de paramètre offre.sigma.* propre.
  lag('ir', 5, 4, 8, 'IR : ajustement de l\'offre de travail, Mésange G2017/04 et CBO'), t0('ir', 0, 0, 1, 'IR'),
  lag('is', 16, 7, 20, 'IS : accumulation du stock de capital. Centre 16 ans (décision de Patrick du 24 déc. 2026, 15 à 20 ans ; 7 ans auparavant) : 60 % de l\'effet est là après 10 ans, comme dans Mésange, variante IS (62 % : 1,75 sur 2,83, docs/sigma-fiscal.md §10). Bas 7 ans : EC QUEST EP 541'), t0('is', 1, 0, 2, 'IS : délai d\'investissement'),
  lag('cotis', 5, 5, 10, 'cotisations employeurs : Mésange G2017/04 (56 % à 5 ans, 75 % à 10 ans)'), t0('cotis', 0, 0, 1, 'cotisations'),
  lag('csg', 5, 4, 8, 'CSG : aligné sur l\'IR et les prélèvements sur le travail, Mésange G2017/04'), t0('csg', 0, 0, 1, 'CSG'),
]

// ---------- 4ter. Effets d'offre des impôts : élasticité e_L, coin fiscal (docs/sigma-fiscal.md, décisions de Patrick du 18 nov. 2026) ----------
// σ de l'IS est lu dans offre.sigma.is (littérature, docs/sigma-fiscal.md §10). σ des autres impôts est CALCULÉ dans supply.js à partir de ces paramètres :
//   travail (cotisations, CSG, TVA, IR) : σ = −e_L × |Δ ln(1 − T)|.
const SF = 'docs/sigma-fiscal.md (v2, approuvé le 18 nov. 2026)'
const offreFiscal = [
  p('offre.e_L', 0.25, 0.15, 0.40, 'élasticité (sans unité)', `Centre 0,25 : Elminejad, Havranek, Horvath et Irsova (2023, Review of Economic Dynamics 51, 1095–1113, résumé lu) : après correction du biais de publication et en privilégiant les études quasi expérimentales, élasticité de Frisch de la marge intensive ≈ 0,2, marge extensive « minuscule », élasticité des heures totales ≈ 0,25 « la plus cohérente avec les données » ; dans le modèle standard, l'élasticité de Frisch majore l'élasticité compensée (hicksienne) utilisée ici. Bas 0,15 : hommes d'âge actif 0,05–0,15 (Bargain, Orsini et Peichl 2014, Journal of Human Resources, via le tableau de preuves « What taxes do » du 2 nov. 2026, non relu directement) et élasticité totale du CBO 0,19. Haut 0,40 : entre l'ancien centre et l'élasticité hicksienne agrégée 0,51 à 0,56 de Chetty, Guren, Manoli et Weber (2011, AER Papers & Proceedings 101(3)), non corrigée du biais de publication ; Davis et Henrekson (2004, NBER WP 10509) : 0,34 à 0,44 (calcul). Décision de Patrick du 3 déc. 2026 (remplace 0,40 / 0,20 / 0,55 du 18 nov.) ; ${SF}, section 2 et mise à jour du 3 déc.`, 'sourcé (fourchette), centre choisi',
    'Élasticité compensée de l\'offre de travail au coin fiscal : une hausse de 1 % de ce que le salarié garde par euro de coût du travail (1 − T) fait varier le travail, donc le PIB de long terme, de e_L %. Pour l\'IR, appliquée uniquement à la part des revenus d\'activité (offre.ir.part_actifs = 68,9 %) afin de ne pas prêter d\'élasticité d\'offre de travail aux pensions ni aux revenus du capital. Pour la CSG, le calcul part du salaire d\'un salarié : un point de plus lui coûte un point entier, que les retraités paient ou non. Pour l\'IR, plafonnée dans chaque tranche à l\'élasticité du revenu imposable (0,20 à 11, 30 et 45 %).'),
  p('offre.ir.part_actifs', (949 + 49 + 14 + 5) / (1553 - 61 - 17), (949 + 49 + 14 + 5) / 1553, (949 + 49 + 14 + 5) / (949 + 49 + 14 + 5 + 414), 'part',
    'DGFiP Statistiques n° 53 (nov. 2026, « L\'impôt sur le revenu 2025 », PDF primaire lu directement, Tableau 1 p. 3, fichier Pote) : revenus d\'activité professionnels 2025 = traitements et salaires (949 Md€) + BNC pro (55 − 6 = 49 Md€) + BIC pro (26 − 12 = 14 Md€) + BA (5 Md€) = 1 017 Md€, rapportés aux revenus relevant du barème progressif hors RCM (61 Md€) et revenus divers/plus-values (17 Md€) majoritairement au PFU hors barème (1 553 − 61 − 17 = 1 475 Md€), soit 1 017 / 1 475 = 68,9 % (2024 : 1 002 / 1 449 = 69,2 %). Bas : rapporté au revenu net total déclaré 1 017 / 1 553 = 65,5 % ; haut : rapporté aux seuls activité + pensions 1 017 / (1 017 + 414) = 71,1 %. Proxy agrégé provisoire en attendant les taux marginaux effectifs par foyer issus de policyengine-fr (docs/policyengine-fr-linkage.md)',
    'sourcé (calcul)',
    'Part des revenus d\'activité professionnels dans l\'assiette du barème de l\'IR (1 017 / 1 475 = 68,9 %, DGFiP Stat n° 53, revenus 2025 ; hors pensions 414 Md€, fonciers 26 Md€ et BIC/BNC non pro 18 Md€). Pondère Δ ln(1 − T) et θ_réel de l\'IR afin que taxer les pensions ou le capital ne réduise pas artificiellement les heures travaillées.'),
  p('offre.csg.part_actifs', 110670 / 157207, 107361 / 156087, 110670 / (157207 - 687), 'part',
    'Commission des comptes de la sécurité sociale (CCSS), « Les Comptes de la Sécurité Sociale — octobre 2026 » (PDF primaire lu directement, §1.3, Tableau 1 p. 55, source DSS/SDEPF/6A, rendement de la CSG par assiette tous affectataires) : constaté 2025 = CSG revenus d\'activité 110 670 M€ / CSG brute totale 157 207 M€ = 70,4 % (revenus de remplacement 28 259 M€ dont retraites 25 439 M€, capital 17 590 M€, jeux 687 M€ ; constaté 2024 : 108 175 / 153 800 = 70,3 %). Bas : prévision 2026 CCSS 107 361 / 156 087 = 68,8 % ; haut : constaté 2025 hors jeux 110 670 / 156 520 = 70,7 %. Proxy agrégé provisoire en attendant la microsimulation par assiette policyengine-fr (docs/policyengine-fr-linkage.md)',
    'sourcé (calcul)',
    'Part des revenus d\'activité dans le rendement total de la CSG toutes assiettes (110 670 / 157 207 = 70,4 %, CCSS oct. 2026, constaté 2025 ; hors remplacement 18,0 %, capital 11,2 % et jeux 0,4 %). Répartit le rendement de la CSG entre payeurs et donne la part qui pèse sur le coin fiscal des salariés (chômage structurel). Ne pondère plus l\'effet d\'offre E5 depuis le 25 déc. 2026 : il est calculé par salarié.'),
  p('comp.coin.part_nette', 0.57, null, null, 'part du salaire brut', 'OCDE, Taxing Wages 2026, tableau 3.7 : taux marginal IR + cotisations salariales au salaire moyen 43,0 % ; calcul : 1 − 0,430', 'sourcé (calcul)',
    'Part de chaque euro de salaire brut qui reste au salarié moyen après l\'impôt sur le revenu et les cotisations salariales (CSG comprise). Sert de dénominateur pour convertir une variation d\'impôt en variation de ce que le salarié garde. Les cotisations patronales (comp.tau0.cotis) s\'ajoutent au coût du travail.'),
  p('offre.sigma.is', -0.10, -0.20, -0.04, '% du PIB (niveau) par point de taux', 'Revue de littérature du 23 déc. 2026 (france-2040-sim, docs/CORPORATE_TAX_EFFECT.md), effets ramenés à un point français (2,6 Md€). Bas de l\'effet : Kennedy et al. (2024, déclarations fiscales américaines) 0,03 ; OCDE, WP 1765 (2023, via le Sénat) 0,03. Milieu : Chodorow-Reich, Zidar et Zwick (2024) 0,08 ; HM Revenue & Customs (2013) 0,10 à 0,13. Haut : Conseil allemand des experts économiques (2025) 0,19 à 0,27 ; Mésange, variante IS 0,22 à 0,24. Médiane ≈ 0,10. Calcul par le coût du capital, complété : 0,086 à 0,105 (docs/sigma-fiscal.md §10)', 'sourcé (fourchette), centre choisi',
    'Effet de long terme sur le niveau du PIB d\'une hausse d\'un point du taux de l\'impôt sur les sociétés, par l\'investissement, les salaires et l\'implantation des entreprises. Une baisse a l\'effet inverse. Les bénéfices déplacés sans changement d\'activité sont comptés à part (comp.theta.is).'),
  p('offre.csg.part_deductible', 6.8 / 9.2, null, null, 'part', 'Code de la sécurité sociale : CSG de 9,2 % sur les revenus d\'activité, dont 6,8 points déductibles de l\'impôt sur le revenu', 'sourcé',
    'Part de la CSG déductible de l\'assiette de l\'impôt sur le revenu (6,8 sur 9,2) : un point de CSG en plus coûte moins cher au salarié imposé.'),
  p('offre.csg.tmi_salarie', 30, null, null, '%', 'Barème officiel de l\'impôt sur le revenu 2026 (CGI art. 197 ; service-public.gouv.fr) : tranche marginale de 30 % pour un revenu net imposable par part de 29 580 € à 84 577 €, couvrant le salarié célibataire au salaire moyen OCDE', 'sourcé',
    'Taux marginal d\'impôt sur le revenu auquel est déduite la part déductible de la CSG, pour le salarié moyen (tranche de 30 %).'),
  p('offre.csg.assiette', 0.9825, null, null, 'part', 'Code de la sécurité sociale, art. L. 136-2 : abattement de 1,75 % (assiette = 98,25 % du salaire brut)', 'sourcé',
    'Part du salaire brut qui entre dans l\'assiette de la CSG sur les revenus d\'activité.'),
  obs('base.conso_menages', 1545.9, 'Md€', 'Insee, comptes nationaux annuels 2025 (base 2020), publiés le 29 mai 2026 : dépense de consommation finale des ménages 1 545,9 Md€ (tableau « Le PIB et les opérations sur les biens et les services »)', 'Consommation finale des ménages en valeur : sert à convertir un point de TVA en variation du prix à la consommation (rendement du point / consommation).', 'sourcé'),
  obs('base.ir.2025', 92.6, 'Md€', 'DGFiP 2025 ; Vie-publique, IR 2025 (docs/sigma-fiscal.md, section 7)', 'Produit net de l\'impôt sur le revenu en 2025 (référence). Depuis le 25 nov. 2026, θ non réel de l\'IR n\'utilise plus la recette propre : sa part réelle est calculée tranche par tranche (ir-tranches.js, thetaReelIr).'),
  p('base.tva.2025', 208.8, 200, 215, 'Md€', 'Insee, comptes nationaux annuels 2025 (base 2020), tableau « Impôts, données annuelles de 1995 à 2025 » (https://www.insee.fr/fr/statistiques/2381408 ; aussi tableau 3.217 « Principaux impôts par catégorie ») : TVA (D211) 208,8 Md€ en 2025 (provisoire), 207,8 Md€ en 2024 ; au sens des comptes nationaux, un peu inférieure à la TVA totale (la TVA sur les subventions agricoles est classée en autres impôts sur la production). Fourchette : écart entre sources (DGFiP et PLF 2026 révisé, environ 210 Md€ toutes affectations ; IFRAP, environ 206 Md€ en estimation basse ; bornes arrondies, choix)', 'sourcé',
    'TVA totale, toutes administrations (208,8 Md€) : recette propre qui varie avec le PIB (calcul de θ non réel). Si la valeur est supérieure à environ 120 Md€, θ non réel de la TVA est nul.'),
  obs('base.is.produit_etat_2026', 60.3, 'Md€', 'Sénat, rapport général n° 156 (2026-2027) sur le PLF 2027, tome I, § II.A.2 : IS net prévu à 58,5 Md€ en 2027, « en légère diminution » de 1,8 Md€, soit 2026 révisé ≈ 60,3 Md€ (calcul ; hors contribution exceptionnelle, comptée en autres impôts). Ancienne valeur : PLF 2026, 59,0 Md€', 'Produit net de l\'IS de l\'État en 2026 : recette propre qui varie avec le PIB (calcul de θ non réel).'),
]

// ---------- 4quater. Module « taxe sur la valeur du sol » (src/engine/lvt-module.js ; docs/review-lvt-module.md, décisions D11 et D12) ----------
// Les rendements de LVTShift sont lus dans src/engine/data/lvt-yields.json (import épinglé, src/engine/lvt-snapshot.js) ;
// ici, les paramètres du mécanisme, et l'assiette foncière, lue dans le même fichier (land_base.taxable_meur).
const LVTR = 'Revue du module taxe sur la valeur du sol, 17 nov. 2026 (docs/review-lvt-module.md) [S26]'
const fmtMeur = (v) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v)
const lvt = [
  obs('lvt.base_fonciere.2025', LVT_BASE_FONCIERE.montant, `Md€ ${LVT_BASE_FONCIERE.annee}`, `yields.json de LVTShift (commit ${LVT_PROVENANCE.commit}, importé le ${LVT_PROVENANCE.importeLe}), land_base.taxable_meur = ${fmtMeur(LVT_BASE_FONCIERE.meur)} M€, arrondi au Md€ : ${LVT_BASE_FONCIERE.source} : ${LVT_BASE_FONCIERE.url} ; vérifié directement dans Insee Première n° 2135 (tableurs ip2135.xlsx et série 2830290, 12 nov. 2026) : terrains bâtis hors APU = 7 032,38 − 941,39 = 6 090,98 Md€ + 31,45 Md€ non bâtis ; ${LVTR}, §1.3 et §4.4`,
    'Valeur du sol qui sert d\'assiette à la nouvelle taxe (vérifiée directement dans Insee Première n° 2135). La capitalisation de la taxe dans le prix du sol réduit cette assiette (D12).', 'sourcé (calcul)'),
  p('lvt.capi.part', 0.80, 0.60, 1.00, 'part', `${LVTR}, §4.2 et §4.4 : capitalisation de 60 à 100 % de la valeur actuelle d'une taxe récurrente (Palmon et Smith 1998 : 62 % ; Høj et al. 2018 : complète au Danemark). Vérification d'héritage LVTShift (25 nov. 2026, lecture directe du dépôt alles-delenda-est/LVTShift) : yields.json n'exporte aucun paramètre de capitalisation (modèle statique à produit constant), donc aucun héritage programmatique n'est possible ; la note de recherche lvtshift-fr/docs/research/dynamic-effects.md §5.4 recommande en prose 100 % en central et 60 % en sensibilité. Centre 0,80 (milieu de la fourchette) retenu par Patrick le 24 nov. 2026 avec la capitalisation nette (option 3) et conservé dans ce module ; module retenu pour le Day 0 le 25 nov. 2026. Même part pour la nouvelle taxe et pour les impôts supprimés (symétrie, décision du 24 nov. 2026) : aucune estimation d'une asymétrie n'a été trouvée dans les sources de la revue`, 'sourcé (fourchette), centre choisi',
    'Part de la valeur actuelle d\'une taxe récurrente qui se reporte dans le prix des biens (D12). Elle s\'applique dans les deux sens (décision du 24 nov. 2026) : baisse du prix du sol sous l\'effet de la nouvelle taxe nationale, hausse du prix des biens après la suppression des impôts nationaux sur les plus-values, les loyers et, selon la variante, l\'IFI. Plus elle est forte, plus l\'assiette nette et donc le produit de la taxe baissent à taux fixé. Centre 0,80 retenu par Patrick (24 nov. 2026) ; en S2 et S3, part effective nette ≈ 0,80 × (1 − 0,454) ≈ 0,44 (sans effet en S1).'),
  p('lvt.capi.part_sol', 4190 / (4190 + 4812 + 235), 3829 / (3829 + 4847 + 233), 0.60, 'part',
    `Insee Première n° 2135, « Le patrimoine économique national en 2025 », 12 nov. 2026, tableau 1, ménages fin 2025 : terrains bâtis 4 190 Md€ / (terrains bâtis 4 190 + logements 4 812 + autres bâtiments et génie civil 235) (calcul) : https://www.insee.fr/fr/statistiques/9111734. Bas : Insee Première n° 2028, 11 déc. 2024, ménages fin 2023 : 3 829 / (3 829 + 4 847 + 233) (calcul) : https://www.insee.fr/fr/statistiques/8305990. Haut 0,60 : choix de l'implémentation ; LVTShift (METHODOLOGIE.md, commit de85827, chiffres inchangés depuis 322190e) mesure une part foncière de 60,0 % à Lyon, 63,5 % en couronne parisienne et 75,8 % à Paris, où se concentrent loyers, plus-values et IFI ; aucune part nationale propre à ces biens n'a été trouvée. LVTShift borne la part foncière imputée de chaque parcelle entre 15 et 85 %`, 'sourcé (calcul)',
    'Part du sol dans la valeur des biens immobiliers des ménages. Quand un impôt national sur les revenus ou le patrimoine immobiliers est supprimé, le prix des biens monte ; seule la part « sol » de cette hausse entre dans l\'assiette de la taxe sur la valeur du sol et compense en partie la capitalisation de la nouvelle taxe (D12, capitalisation nette). Une part plus forte réduit la perte nette.'),
  p('lvt.capi.taux_actualisation', 3.5, 3, 4, '% (réel)', `${LVTR}, §4.4 (calcul, non relu) ; LVTShift, capitalisation indicative à 3 % et 4 % réel. Centre 3,5 % : milieu de la fourchette (choix de l'implémentation)`, 'estimé (analyse interne)',
    'Taux d\'actualisation réel qui transforme une taxe annuelle en baisse de la valeur du sol : valeur capitalisée = taxe / taux. Un taux plus bas donne une capitalisation plus forte.'),
  p('lvt.ps.cle_etat', 7.5 / 17.2, null, null, 'part', `Code de la sécurité sociale, art. L. 136-8 IV (LFSS 2026, loi n° 2025-1403, art. 12 : maintient expressément le taux de CSG de 9,2 %, soit 17,2 % au total, sur les revenus fonciers et plus-values immobilières des particuliers malgré le relèvement à 18,6 % sur les revenus financiers) ; Code général des impôts, art. 235 ter (prélèvement de solidarité de 7,5 % intégralement affecté au budget général de l'État ; reste = 9,2 % CSG + 0,5 % CRDS pour la sécurité sociale et la Cades) ; ${LVTR}, §2.3`, 'sourcé',
    'Part de l\'État dans les prélèvements sociaux sur les plus-values et les loyers (7,5 / 17,2 : CGI art. 235 ter et CSS art. L. 136-8 IV). Le complément est la perte de la sécurité sociale quand la taxe nationale sur le sol, versée à l\'État (D11), remplace ces prélèvements.'),
  p('lvt.ys.ocde_par_point', 1.0, 0.25, 1.0, '% du PIB (niveau) par point de recettes déplacé', `${LVTR}, §4.2 et §4.3 : OCDE, Arnold et al. (2011, Economic Journal 121), cité par O'Connor et al. (2016) et par la note dynamic-effects.md de LVTShift (non relu) : transférer 1 % des recettes fiscales des impôts sur le revenu vers la consommation et le patrimoine immobilier relève le PIB par habitant de 0,25 à 1 % à long terme. Ne résiste pas aux tests de robustesse (Xing 2012 ; Baiardi et al. 2019)`, 'estimé (littérature)',
    'Repère de l\'OCDE, utilisé seulement pour la borne haute de l\'effet d\'offre du module (cas « haut », désactivé par défaut) : la valeur utilisée est le haut de la fourchette (1 % du PIB par point de recettes déplacé). Le cas central reste nul (D2). Ne s\'applique pas à S1 (échange entre impôts fonciers).'),
]

// ---------- 3.1 Rendements statiques (étalons) et taux avant réforme ----------
const rend = [
  p('rend.tva_normal', 7.5, null, null, 'Md€ par point', 'DG Trésor 2025, repris par Vie-publique [S9] (relais secondaire : recherche d\'une sensibilité publiée dans un document primaire — Voies et moyens, rapports AN n° 2847 et Sénat n° 156 — sans succès au 8 déc. 2026 ; ordre de grandeur cohérent avec la TVA 2025 de 208,8 Md€, Insee 3.217)', 'sourcé (secondaire)', 'Un point de TVA au taux normal rapporte environ 7,5 Md€.'),
  p('rend.tva_tous_taux', 11.4, null, null, 'Md€ par point', 'DG Trésor 2025, via [S9] (même relais secondaire que rend.tva_normal ; aucun document primaire trouvé au 8 déc. 2026)', 'sourcé (secondaire)', 'Un point sur tous les taux de TVA rapporte environ 11,4 Md€ nets.'),
  p('rend.csg', 17, null, null, 'Md€ par point', 'FIPECO, 29 mai 2025 [S10] (2024)', 'sourcé', 'Un point de CSG, toutes assiettes, rapporte environ 17 Md€.'),
  p('rend.ir', 1.0, null, null, 'Md€ par % du produit', 'FIPECO [S10] (produit 2024 : 100 Md€ avant crédits, 91 après)', 'sourcé', 'Une variation de 1 % du produit de l\'impôt sur le revenu vaut environ 1 Md€.'),
  p('rend.cotis', 7.4, 7.0, 10, 'Md€ par point', 'Rapport d\'évaluation des politiques de sécurité sociale – Financement 2026 (annexe 1 au PLACSS 2025, indicateur 1.4.1, pp. 32–33, données Commission des comptes de la sécurité sociale, PDF primaire lu directement) : valeur 2025 d\'un point de cotisation, calculée avant exonérations (rendement constaté augmenté des exonérations, rapporté au taux), vieillesse déplafonnée 7,3 Md€ (dont secteur privé 6,9 Md€, graphique 2), vieillesse plafonnée 6,3 Md€, maladie et famille 10,7 Md€, dont secteur privé 7,4 Md€ (graphique 2, p. 33 : appui direct du centre 7,4 ; le reste, 3,4 Md€, vient des fonctionnaires, de certaines grandes entreprises, des agricoles et des indépendants). Eurostat nama_10_gdp (API officielle lue directement) : salaires bruts D11 = 1 129,3 Md€ en 2025. Urssaf : masse salariale privée 726 Md€ en 2024 (lu via synthèse) et +1,85 % en moyenne annuelle en 2025 (Stat\'Ur n° 415, févr. 2026, lu directement), soit ≈ 739 Md€ (calcul). PLFSS 2026, annexe 4 (PDF primaire lu directement) : 71,5 Md€ = coût total 2026 des exonérations sur le champ des régimes obligatoires de base (ROBSS), allègements généraux 61,8 + exonérations ciblées compensées 6,9 + non compensées 2,8 (Tableau 6, p. 23) ; les seuls allègements généraux dépassent 75 Md€ en 2024 en incluant les régimes spéciaux (p. 36). Borne basse ramenée de 6,2 à 7,0 : le chiffre de 6,2 (« Cour des comptes / Sénat ») n\'a pas été retrouvé ; 7,0 encadre la valeur du point du secteur privé (6,9) et de la vieillesse déplafonnée (7,3). Borne haute historique Ecalle ≈ 10 Md€ [S11], proche du champ maladie et famille (10,7). Centre calibré à 7,4 Md€/pt par décision de Patrick du 24 nov. 2026 (docs/review-day0-parameters.md §7)', 'sourcé (fourchette), centre choisi',
    'Un point de cotisations employeurs rapporte environ 7,4 Md€ (valeur 2025 du point de cotisation maladie et famille dans le secteur privé : 7,4 Md€ ; vieillesse déplafonnée : 7,3 Md€, dont 6,9 Md€ pour le privé ; les employeurs publics s\'annulent au consolidé).'),
  p('rend.is', 2.6, 2.3, 2.9, 'Md€ par point', 'DGFiP Statistiques n° 51 (sept. 2026, PDF primaire dgfip_stat_51_is-2025.pdf lu directement) : entreprises à l\'IS, résultat fiscal 176 Md€ (287 de bénéfices − 111 de déficits, p. 2), IS brut 70,5 Md€ (+2,0 %, p. 2), bénéfice imposable à 25 % = 257 Md€, à 15 % = 31 Md€, assiette CEBGE 20 Md€ (graphique 2, p. 3), IS net provisoire 64,8 Md€ (p. 3) ; les 83,7 Md€ d\'impôt brut et 70,7 Md€ d\'impôt net (p. 1) portent sur l\'ensemble des entreprises, IS et IR sur bénéfices professionnels réunis, après 13,1 Md€ de réductions et crédits d\'impôt (Tableau 3, p. 7). Centre : 1 point de taux normal sur les 257 Md€ imposés à 25 % = 2,57 ≈ 2,6 Md€/pt (calcul statique, avant comportements, appliqués ensuite par θ). Les crédits d\'impôt, forfaitaires, ne varient pas avec le taux : le rendement statique brut est donc aussi le rendement net, et le ratio IS net / 25 n\'a pas de sens économique propre (décision de Patrick du 8 déc. 2026). Bas 2,3 : ratio IS net de l\'État / taux (PLF 2026, Voies et moyens, tome I, pp. 18–20 : 58,2 / 25 = 2,33), pour une année de bénéfices faibles ou la première année d\'une mesure (acomptes) ; haut 2,9 : ajoute la contribution sociale sur les bénéfices de 3,3 % (≈ +0,08) et l\'effet transitoire sur la CEBGE (≈ +0,3, 2026–2027 seulement ; calcul). Pas de sensibilité officielle publiée par la DG Trésor depuis 2022 ; repères historiques au même concept brut : PLF 2017, 1,3 Md€ par point à 33,3 %', 'sourcé (calcul)',
    'Rendement statique d\'un point de taux normal de l\'IS : 1 % des 257 Md€ de bénéfice imposable à 25 % (DGFiP 2025), soit ≈ 2,6 Md€ ; les crédits d\'impôt, forfaitaires, ne varient pas avec le taux. Fourchette 2,3 (IS net / 25) à 2,9 (avec contribution sociale et CEBGE transitoire). Les réactions comportementales sont appliquées ensuite.'),
  p('rend.age_legal.hausse', 4.95, 4.20, 6.10, 'Md€ 2025 par année (PIB 2025)',
    'Cour des comptes, « Situation financière et perspectives du système de retraites », 20 févr. 2025, PDF primaire 297428.pdf lu directement (Tableau n° 6 p. 72 et p. 73) : en 2035 (variante accélérée, bornes carrières longues translatées de +1 an), +6,0 Md€ constants 2024 de pensions évitées (+8,4 avec +2,4 de cotisations retraites) ; en 2045 (régime permanent), +8,4 Md€ (A+B) à PIB 2045 (3 628 Md€), dont 6,01 Md€ 2025 de pensions évitées seules (déflaté +0,9 % IPC 2025, docs/baseline-data.md), soit 0,166 % du PIB = 4,95 Md€ ramené au PIB 2025 (2 991 Md€). Décision du 23 nov. 2026 : les bornes carrières longues suivent l\'âge légal symétriquement. Bas 4,20 : érosion surcote / 172 trimestres plus forte ; haut 6,10 : pic avant érosion surcote / Agirc-Arrco. Détail : docs/review-age-legal.md',
    'sourcé (fourchette), centre choisi',
    'Économie statique brute de régime permanent (pensions évitées seules, hors cotisations retraites) d\'un relèvement d\'un an de l\'âge légal (64 → 65 ans, bornes carrières longues translatées de +1 an), ramenée au PIB 2025 (0,166 % PIB). Les cotisations retraites additionnelles (~2,0 Md€, soit ~20,5 % du retour fiscal) sont volontairement exclues de E2 car E7 (ε_offre = 43,6 % × yS) les compte déjà. Net de 20 % de reports sociaux (comp.offset.age_legal), l\'économie directe vaut +3,96 Md€ (+0,132 % PIB), portant le total APU de régime permanent avec offre (+0,50 % PIB, ε_offre = 43,6 %) à +0,350 % PIB (+10,5 Md€ au PIB 2025), dans la fourchette du COR juin 2026 (solde primaire APU +0,3 à +0,6 pt PIB à 10 ans, Tableau 2.10).'),
  p('rend.age_legal.baisse', 3.90, 2.60, 4.95, 'Md€ 2025 par année (PIB 2025)',
    'Cour des comptes, « Situation financière et perspectives du système de retraites », 20 févr. 2025, PDF primaire 297428.pdf lu directement (Tableau n° 6 et texte qui l\'accompagne, p. 71–73 ; annexe 2 p. 92) + décision de Patrick du 23 nov. 2026 (bornes carrières longues translatées symétriquement de −1 an avec l\'âge légal). La Cour attribue l\'écart d\'environ 50 % entre les économies d\'un relèvement de l\'âge et le coût d\'un arrêt à 63 ans au traitement des carrières longues (bornes relevées d\'un an dans le scénario AOD 65, inchangées dans le scénario AOD 63). Son chiffrage à bornes fixes (−4,3 Md€ A+B en 2045, dont 2,61 Md€ de pensions ramenés au PIB 2025) est donc multiplié par ≈ 1,5 lorsque les bornes bougent symétriquement : 2,61 × 1,5 ≈ 3,90 Md€ (0,130 % PIB). Bas 2,60 : chiffrage de la Cour à bornes carrières longues fixes ; haut 4,95 : symétrie complète avec la hausse. Remplace l\'hypothèse de +30 % retenue dans la PR #23 (3,40 Md€) ; le ratio résiduel hausse/baisse passe de 1,46 à ≈ 1,27. Détail : docs/review-age-legal.md',
    'sourcé (fourchette), centre choisi',
    'Surcoût statique brut de régime permanent (pensions supplémentaires seules, hors perte de cotisations retraites déjà comptée par E7) d\'un abaissement d\'un an de l\'âge légal (64 → 63 ans, bornes carrières longues translatées symétriquement de −1 an par décision du 23 nov. 2026), ramené au PIB 2025 (0,130 % PIB). Reste inférieur à une hausse symétrique (4,95 Md€, ratio ≈ 1,27) car la durée d\'assurance requise de 172 trimestres empêche une part croissante des générations nées après 1970 de liquider à taux plein dès 63 ans. Net de 20 % de moindres reports (comp.offset.age_legal), le coût direct avant offre vaut −3,12 Md€ (−0,104 % PIB).'),
  p('rend.sous_indexation_ciblee', 1.65, 1.30, 2.00, 'Md€ 2025 par point', 'Décision D-P6 (26 nov. 2026, remplace l\'activation d\'un plafonnement rétroactif) ; DREES, « Les retraités et les retraites » (distributions 2024–2025) et IPP Note n° 129 (sept. 2026) : les pensions supérieures à 2 000 € bruts/mois concentrent environ 39 % de la masse totale des pensions (14,1 % × 2 991 Md€ ≈ 421,7 Md€), soit ~1,65 Md€ brut par point de sous-indexation ciblée (fourchette 1,30 à 2,00 Md€/pt selon le seuil 2 000–2 500 € et le périmètre base/complémentaires). Corrigé du retour fiscal hautes pensions (comp.offset.pensions_hautes = 38 %)', 'sourcé (fourchette), centre choisi',
    'Rendement statique brut d\'un point de sous-indexation ciblée sur les pensions supérieures à 2 000 € bruts/mois (≈ 1,65 Md€/an brut ; ≈ 1,02 Md€/an net après 38 % de retour fiscal IR/CSG).'),
  // Mesures venues de france-2040-sim (déc. 2026) : montants en euros de 2026, ramenés à 2025 dans levers.js (euros2025).
  p('rend.pfu', 0.45, 0.35, 0.55, 'Md€ 2026 par point', 'DGFiP et PLF, assiette des revenus de capitaux mobiliers et des plus-values au taux forfaitaire ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'sourcé (calcul)',
    'Un point de prélèvement forfaitaire unique sur les revenus du capital, avant réaction des contribuables.'),
  p('comp.theta.pfu', 0.35, 0.20, 0.50, 'part', 'DG Trésor et Bach et al. (2019), évaluation du prélèvement forfaitaire unique ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'estimé (littérature)',
    'Part du rendement perdue lors d\'une hausse : dividendes et plus-values reportés ou déplacés.'),
  p('comp.pfu.asym_baisse', 0.5, 0, 1, 'part (sans unité)', 'Décision de Patrick du 25 déc. 2026 (0 auparavant, valeur reprise de france-2040-sim). Dividendes en France : élasticité de 4,2 à la hausse de 2013 et de 2,1 à la baisse de 2018 (Bach et al., « Follow the money! », oct. 2023, conference.nber.org/conf_papers/f191398/f191398.pdf), étendue ici à tous les revenus du capital. Bornes : 0 (aucun retour) à 1 (symétrie)', 'estimé (littérature)',
    'Part de la réaction conservée quand le prélèvement baisse (0 : aucune, 0,5 : la moitié de celle d\'une hausse, 1 : la même).'),
  p('comp.tau0.pfu', 31.4, null, null, '%', 'CGI, art. 200 A (12,8 %) ; LFSS 2026, art. 12 (prélèvements sociaux 18,6 %)', 'sourcé',
    'Taux du prélèvement forfaitaire unique avant réforme.'),
  p('rend.dmto', 0.138, null, null, 'Md€ 2026 par %', 'CGI, art. 1594 D ; produit d\'environ 13,8 Md€ ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'sourcé (calcul)',
    '1 % du produit des droits de mutation à titre onéreux (achats immobiliers), perçus surtout par les départements.'),
  p('rend.plafond_qf', 1.9, 1.6, 2.3, 'Md€ 2026 pour un doublement', 'PLF, Voies et moyens, tome II ; policyengine-fr (make_ir_plafond_qf_reform) ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'sourcé (calcul)',
    'Coût d\'un doublement du plafond de l\'avantage du quotient familial par demi-part.'),
  p('rend.abattement_pensions', 3.7, 3.2, 4.1, 'Md€ 2026', 'PLF, Voies et moyens, tome II (4,96 Md€ en 2025, environ 5,3 en 2026), moins 1,3 Md€ que la prévision de la Commission compte déjà (plafonnement du projet de budget 2027)', 'sourcé (calcul)',
    'Recette de la suppression de l\'abattement de 10 % sur les pensions, au-delà de ce que contient déjà la trajectoire sans réforme.'),
  p('rend.rgdu.25', -0.37, null, null, 'Md€ 2026', 'Calcul de france-2040-sim (macro/rgdu_cost.py) : formule légale (CSS, art. L241-13) sur les salaires du privé (Insee 2023), calée sur 75 Md€ d\'allègements ; Bozio et Wasmer (2024) pour le taux au SMIC', 'estimé (analyse interne)',
    'Coût de la refonte des allègements appliquée à 25 % (négatif : une économie, car la baisse du taux au SMIC l\'emporte).'),
  p('rend.rgdu.50', -0.20, null, null, 'Md€ 2026', 'Calcul de france-2040-sim (macro/rgdu_cost.py) : formule légale (CSS, art. L241-13) sur les salaires du privé (Insee 2023), calée sur 75 Md€ d\'allègements ; Bozio et Wasmer (2024) pour le taux au SMIC', 'estimé (analyse interne)',
    'Coût de la refonte des allègements appliquée à 50 %.'),
  p('rend.rgdu.75', 0.60, null, null, 'Md€ 2026', 'Calcul de france-2040-sim (macro/rgdu_cost.py) : formule légale (CSS, art. L241-13) sur les salaires du privé (Insee 2023), calée sur 75 Md€ d\'allègements ; Bozio et Wasmer (2024) pour le taux au SMIC', 'estimé (analyse interne)',
    'Coût de la refonte des allègements appliquée à 75 %.'),
  p('rend.rgdu.100', 2.14, 1.0, 3.2, 'Md€ 2026', 'Calcul de france-2040-sim (macro/rgdu_cost.py) : formule légale (CSS, art. L241-13) sur les salaires du privé (Insee 2023), calée sur 75 Md€ d\'allègements ; Bozio et Wasmer (2024) pour le taux au SMIC', 'estimé (analyse interne)',
    'Coût de la refonte complète des allègements de cotisations.'),
  p('offre.sigma.rgdu', 0.001, 0.0003, 0.002, '% du PIB (niveau) par % de la réforme', 'Bozio et Wasmer (2024), scénario central : environ 9 500 emplois et masse salariale +2,7 à 5,5 Md€ grâce à la productivité, d\'ampleur « incertaine ». Bas : emploi seul ; haut : productivité entièrement comptée', 'estimé (littérature)',
    'Effet de long terme de la refonte des allègements sur le PIB : +0,10 % pour la réforme complète.'),
  p('offre.lag.rgdu', 8, null, null, 'années', 'Même délai que dans france-2040-sim', 'estimé (analyse interne)',
    'Années avant le plein effet de la refonte des allègements sur le PIB.'),
  p('offre.t0.rgdu', 0, null, null, 'années', 'Même délai que dans france-2040-sim', 'estimé (analyse interne)',
    'Années avant le début de cet effet.'),
  p('rend.af_deplafonnement', 1.0, 0.8, 1.3, 'Md€ 2026', 'CNAF, Cour des comptes ; policyengine-fr (make_af_deplafonnement_reform) ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'sourcé (calcul)',
    'Coût de la fin de la modulation des allocations familiales selon le revenu (en vigueur depuis 2015).'),
  p('rend.af_premier_enfant', 0.2, 0.175, 0.2375, 'Md€ 2026 par % de la BMAF', 'CNAF, PLFSS : 3,2 Md€ (2,8 à 3,8) pour 16 % de la base mensuelle ; policyengine-fr ; valeur reprise de france-2040-sim (src/france_2040/parameters.py)', 'sourcé (calcul)',
    'Coût d\'une allocation dès le premier enfant, par % de la base mensuelle des allocations familiales.'),
  p('rend.equinoxe', 17.7, 16.6, 20.5, 'Md€ 2026', 'Taux de CapiModel appliqués aux pensions par tranche de la DREES (Les retraités et les retraites, édition 2026, graphique 4a) ; décision de Patrick du 24 déc. 2026', 'estimé (analyse interne)',
    'Économie brute annuelle d\'Équinoxe 2025 : baisse progressive des pensions, surtout au-dessus de 3 000 € par mois.'),
  p('comp.offset.equinoxe', 0.32, 0.23, 0.45, 'part', 'IPP, Note n° 129 (sept. 2026), figure 1 : 31,6 % au-dessus de 3 000 € par mois ; décision de Patrick du 24 déc. 2026', 'sourcé',
    'Part de l\'économie d\'Équinoxe 2025 qui repart en impôts perdus et en prestations.'),
  p('rend.dep_admin', 4.2, 2.0, 5.0, 'Md€ 2026 par %', 'Hypothèse de france-2040-sim : aucun modèle ne dit combien l\'État peut économiser', 'estimé (analyse interne)',
    'Économie supposée sur les dépenses de l\'État et de ses opérateurs, par % d\'effort.'),
  // Nouveaux impôts et niches (déc. 2026) : énergie, patrimoine, niches fiscales. Sources, calculs et limites : docs/nouveaux-impots.md.
  p('rend.carbone', 0.17, 0.14, 0.21, 'Md€ 2025 par €/tCO₂', 'Calcul : litres de carburant (SDES, 2025) et gaz de chauffage taxés, TVA comprise. Haut : 9,2 Md€ attendus en 2018 pour 44,6 €/t (CPO, 2019). Aucun chiffre officiel récent', 'sourcé (calcul)',
    'Un euro de plus par tonne de CO₂ dans les taxes sur les carburants et le gaz, avant réaction. Le taux suit les prix.'),
  p('comp.theta.carbone', 0.3, 0.2, 0.5, 'part', 'Baisse de la consommation quand le prix monte (Insee, Trésor, CAE), plus les achats à l\'étranger ; calcul dans docs/nouveaux-impots.md', 'estimé (analyse interne)',
    'Part du rendement perdue après dix ans, car les ménages et les entreprises consomment moins.'),
  p('rend.accise_electricite', 0.31, 0.27, 0.34, 'Md€ 2025 par €/MWh', 'Calcul : environ 280 TWh taxés, TVA des ménages comprise (docs/nouveaux-impots.md)', 'sourcé (calcul)',
    'Un euro de plus par mégawattheure sur l\'accise sur l\'électricité, avant réaction.'),
  p('comp.theta.accise_electricite', 0.15, 0.06, 0.24, 'part', 'Baisse de la consommation quand le prix monte ; la part de la taxe dans le prix, 0,3, est une hypothèse (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue après dix ans.'),
  p('rend.gazole_pro', 0.0287, 0.027, 0.0333, 'Md€ 2026 par %', 'PLF 2026, Voies et moyens, tome II : transport routier de marchandises 1 178 M€ et gazole agricole 1 693 M€ en 2026', 'sourcé (calcul)',
    '1 % des deux tarifs réduits sur le gazole professionnel.'),
  p('comp.theta.gazole_pro', 0.26, 0.07, 0.41, 'part', 'Jugement : les camions peuvent faire le plein à l\'étranger, les agriculteurs beaucoup moins (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue après dix ans.'),
  p('comp.energie.part_an1', 0.6, null, null, 'part', 'Rapport entre réaction de court et de long terme aux prix de l\'énergie (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part de la réaction de long terme présente dès la première année ; le reste vient en ligne droite.'),
  p('comp.energie.annees', 10, null, null, 'années', 'Même source que comp.energie.part_an1 (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant la réaction complète aux taxes sur l\'énergie.'),
  p('assiette.fossile', { 2025: 1, 2027: 0.96, 2031: 0.88, 2036: 0.81, 2040: 0.75, 2050: 0.62 }, { 2025: 1, 2027: 0.93, 2031: 0.77, 2036: 0.57, 2040: 0.41, 2050: 0.05 }, null, 'volume, 2025 = 1', 'Centre : politiques actuelles (CPO, juin 2026 : −7 et −15 Md€ de recettes fossiles en 2030 et 2050). Bas : objectifs climatiques officiels (DG Trésor : 33 Md€ en 2019, 22 en 2030, 0 en 2050). Années intermédiaires interpolées', 'estimé (littérature)',
    'Carburants et gaz fossiles taxés, par rapport à 2025. Plus la France sort des énergies fossiles, moins une taxe carbone rapporte. Le lecteur choisit entre les deux trajectoires.'),
  p('rend.droits_succession', 0.212, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : droits de mutation à titre gratuit, 21,2 Md€ en 2025', 'sourcé',
    '1 % de plus sur tous les droits de succession et de donation, avant réaction.'),
  p('comp.theta.droits_succession', 0.15, 0.05, 0.35, 'part', 'Goupille-Lebret et Infante (2018), Kopczuk et Slemrod (2001) ; transposition : docs/nouveaux-impots.md', 'estimé (analyse interne)',
    'Part du rendement perdue : donations avancées, départs, épargne moindre.'),
  p('rend.abattement_succession', 0.035, 0.02, 0.05, 'Md€ 2025 par millier d\'euros', 'Calcul : coût de la baisse de l\'abattement en 2012 (825 M€), actualisé, donations comprises (Institut Montaigne)', 'sourcé (calcul)',
    'Coût de 1 000 € d\'abattement de plus par enfant et par parent (100 000 € aujourd\'hui).'),
  p('comp.theta.abattement_succession', 0.05, 0, 0.15, 'part', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du coût qui revient, ou du gain perdue, par les réactions.'),
  p('rend.dutreil', 0.052, 0.03, 0.074, 'Md€ 2025 par point', 'Cour des comptes, La fiscalité du patrimoine des ménages (sept. 2026) : 1,3 Md€ en passant de 75 à 50 %, à comportements inchangés', 'sourcé (calcul)',
    'Un point de moins d\'exonération lors de la transmission d\'une entreprise familiale (75 % aujourd\'hui).'),
  p('comp.theta.dutreil', 0.3, 0.1, 0.6, 'part', 'Jugement : transmissions avancées ou réorganisées, quelques très gros patrimoines (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue.'),
  p('rend.assurance_vie', 1.25, null, null, 'Md€ 2025', 'Cour des comptes (sept. 2026) et CPO (déc. 2025) : barème des successions en ligne directe à partir de la tranche à 20 %', 'sourcé',
    'Recette de l\'alignement, avant réaction. Le chiffre officiel ne se retrouve pas à partir du nombre de contrats cité par le CPO.'),
  p('comp.theta.assurance_vie', 0.2, 0.1, 0.4, 'part', 'Goupille-Lebret et Infante (2018) : calcul à 0,16, relevé pour les transferts vers d\'autres placements (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue.'),
  p('assiette.dmtg.derive', 1.0, 0, 2.4, '% par an', 'Bas : Notaires de France. Haut : Fondation Jean-Jaurès. Centre : hausse du nombre de décès (Insee), +1,1 % par an (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'De combien les successions croissent plus vite que le PIB jusqu\'en 2040 ; deux fois moins vite de 2040 à 2050, puis comme le PIB.'),
  p('rend.ifi', 0.028, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : impôt sur la fortune immobilière, 2,8 Md€ en 2025', 'sourcé',
    '1 % de plus sur tous les taux de l\'IFI, avant réaction.'),
  p('comp.theta.ifi', 0.1, 0.05, 0.25, 'part', 'Jugement : l\'immobilier ne se déplace pas (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue.'),
  p('rend.isf_2017', 4.5, 4.0, 5.5, 'Md€ 2025, en plus de l\'IFI', 'Sénat (juin 2026), citant le comité d\'évaluation : 4,5 Md€ en 2022 ; CAE, Focus 118 : 3 à 4,5 ; CPO : plus de 4. Reporté tel quel en 2025', 'sourcé (fourchette), centre choisi',
    'Recette d\'un retour à l\'impôt sur la fortune de 2017, au-delà de l\'IFI qu\'il remplace.'),
  p('comp.theta.isf_2017', 0.25, 0.1, 0.45, 'part', 'Seim (2017), Advani et Tarrant (2021) ; haut : Espagne, Durán-Cabré et al. (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue : sous-déclaration, plafonnement, départs.'),
  p('rend.plancher_100m', 20, 15, 25, 'Md€ 2025', 'G. Zucman devant le Sénat : 20 Md€, à 5 Md€ près ; Assemblée nationale (févr. 2025) : 25,5 avant réaction. L\'impôt sur les sociétés déjà payé n\'est pas déduit', 'sourcé (fourchette), centre choisi',
    'Impôt minimal de 2 % sur les patrimoines de plus de 100 M€, entreprises comprises, avant réaction.'),
  p('comp.theta.plancher_100m', 0.6, 0.25, 0.8, 'part', 'Très contesté : 0,2 à 0,25 selon ses défenseurs, environ 0,75 à 0,8 selon la DG Trésor. Centre provisoire, à confirmer (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part du rendement perdue : départs, dettes, réorganisation des holdings. Le point le plus incertain de tout le simulateur.'),
  p('rend.plancher_2m', 2.1, null, null, 'Md€ 2025', 'Assemblée nationale, rapport n° 3056 (2026) : projet d\'étude d\'impact du ministère, 133 000 foyers', 'sourcé',
    'Impôt minimal de 0,5 % sur les patrimoines de plus de 2 M€, biens professionnels exclus, avant réaction.'),
  p('comp.theta.plancher_2m', 0.3, 0.15, 0.5, 'part', 'Assemblée nationale, rapport n° 3056 (2026) : 1,5 Md€ retenus par le ministère sur 2,1 (1 − 1,5 / 2,1 = 0,29)', 'sourcé (fourchette), centre choisi',
    'Part du rendement perdue.'),
  p('assiette.erosion.isf_2017', 0.2, 0, 0.5, '% par an', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Baisse annuelle de la fortune taxée par rapport au PIB, à cause de l\'impôt.'),
  p('assiette.erosion.plancher_100m', 1.0, 0, 1.7, '% par an', 'Institut de l\'entreprise (2026) : 30 % en 30 ans. Haut : l\'impôt est payé en entier sur la fortune (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Baisse annuelle de la fortune taxée par rapport au PIB, à cause de l\'impôt.'),
  p('assiette.erosion.plancher_2m', 0.3, 0, 0.5, '% par an', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Baisse annuelle de la fortune taxée par rapport au PIB, à cause de l\'impôt.'),
  p('rend.cir', 0.07273, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : crédit d\'impôt recherche, 7 273 M€ en 2025', 'sourcé',
    '1 % de crédit d\'impôt recherche en moins.'),
  p('comp.theta.cir', 0.05, 0, 0.15, 'part', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part de l\'économie perdue.'),
  p('rend.services_domicile', 0.06879, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : emploi d\'un salarié à domicile, 6 879 M€ en 2025', 'sourcé',
    '1 % de crédit d\'impôt pour services à domicile en moins.'),
  p('comp.theta.services_domicile', 0.2, 0, 0.5, 'part', 'Calcul à partir des coûts horaires de la Cour des comptes (mars 2024) : une heure sur dix disparaît ou n\'est plus déclarée (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Part de l\'économie perdue en cotisations et en allocations.'),
  p('rend.heures_sup', 0.02212, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : heures supplémentaires, 2 212 M€ en 2025 (ordre de grandeur)', 'sourcé',
    '1 % de l\'exonération d\'impôt sur le revenu des heures supplémentaires en moins.'),
  p('comp.theta.heures_sup', 0.05, 0, 0.15, 'part', 'Cahuc et Carcillo (2011) : pas d\'effet net sur les heures travaillées ; transposition par analogie', 'estimé (analyse interne)',
    'Part de l\'économie perdue.'),
  p('rend.dons', 0.02171, null, null, 'Md€ 2025 par %', 'Assemblée nationale, rapport général sur le PLF 2027, tome I : dons des particuliers, 2 171 M€ en 2025', 'sourcé',
    '1 % de réduction d\'impôt pour dons en moins.'),
  p('comp.theta.dons', 0, 0, 0.1, 'part', 'Fack et Landais (2010) : les dons réagissent peu. Haut : l\'État remplace une partie des dons perdus', 'estimé (analyse interne)',
    'Part de l\'économie perdue.'),
  p('incid.carbone.part_menages', 0.75, null, null, 'part', 'Hypothèse : part des carburants et du gaz achetée par les ménages ; répartition officielle non trouvée', 'estimé (analyse interne)',
    'Part de la taxe carbone payée d\'abord par les ménages.'),
  p('incid.electricite.part_menages', 0.54, null, null, 'part', 'Calcul : environ 150 TWh sur 280 taxés', 'estimé (analyse interne)',
    'Part de l\'accise sur l\'électricité payée d\'abord par les ménages.'),
  p('offre.sigma.carbone', -0.0038, -0.0075, -0.0023, '% du PIB (niveau) par €/tCO₂', 'OFCE (ThreeME, 2026) et CAE (Note 80, 2023) : sans redistribution, une taxe carbone d\'un point de PIB coûte 0,4 à 1,3 % de PIB, 0,7 au centre (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.accise_electricite', -0.007, -0.0099, -0.0042, '% du PIB (niveau) par €/MWh', 'Même rapport que pour la taxe carbone (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.gazole_pro', -0.00065, -0.0009, -0.0004, '% du PIB (niveau) par %', 'Même rapport que pour la taxe carbone (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.droits_succession', 0, -0.005, 0.002, '% du PIB (niveau) par %', 'Aucune estimation française ; signe incertain (OCDE, 2021 ; Kindermann et al.) (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.abattement_succession', 0, -0.0005, 0.001, '% du PIB (niveau) par millier d\'euros', 'Aucune estimation française ; signe incertain (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.dutreil', 0, -0.004, 0.002, '% du PIB (niveau) par point', 'Cour des comptes (nov. 2025) : pas d\'effet significatif sur l\'investissement ni sur l\'emploi. Bas : Tsoutsoura (2015) (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.assurance_vie', 0, -0.02, 0.01, '% du PIB (niveau) par réforme', 'Aucune estimation française ; signe incertain (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.ifi', 0, -0.001, 0, '% du PIB (niveau) par %', 'Aucune estimation (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.isf_2017', -0.05, -0.5, 0, '% du PIB (niveau) par réforme', 'Centre : CAE, Focus 118 (départs). Bas : Rexecode (janv. 2026). Haut : évaluations de la réforme de 2018, aucun effet trouvé (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.plancher_100m', -0.2, -1.0, 0, '% du PIB (niveau) par réforme', 'Jugement. Bas : plus prudent que l\'Institut de l\'entreprise (−1,3 à −1,8 %), qui suppose les liens au lieu de les mesurer (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.plancher_2m', -0.01, -0.05, 0, '% du PIB (niveau) par réforme', 'Jugement, à l\'échelle de l\'ISF (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.cir', -0.005, -0.019, 0, '% du PIB (niveau) par %', 'Bas : modèle NEMESIS (CNEPI, 2021), +1,4 % de PIB pour 0,18 point de PIB par an. Haut : CNEPI, aucun effet mesuré sur la valeur ajoutée. Centre choisi entre les deux (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.services_domicile', 0, -0.002, 0, '% du PIB (niveau) par %', 'Cour des comptes (mars 2024) : effet « quasi nul » sur l\'emploi. Bas : 25 000 emplois perdus pour 10 %, hypothèse (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.sigma.heures_sup', 0, -0.001, 0, '% du PIB (niveau) par %', 'Cahuc et Carcillo (2011), par analogie (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Effet de long terme sur le PIB. Un choix raisonné, pas une estimation publiée.'),
  p('offre.lag.energie', 5, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : la taxe carbone.'),
  p('offre.lag.energie_autres', 3, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : les taxes sur l\'électricité et le gazole professionnel.'),
  p('offre.lag.patrimoine', 10, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : les impôts sur les successions et la fortune.'),
  p('offre.lag.isf_2017', 15, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : l\'impôt sur la fortune de 2017.'),
  p('offre.lag.plancher_100m', 20, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : l\'impôt minimal de 2 %.'),
  p('offre.lag.cir', 15, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : le crédit d\'impôt recherche.'),
  p('offre.lag.niches', 2, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB : les services à domicile et les heures supplémentaires.'),
  p('offre.t0.nouveaux_impots', 0, null, null, 'années', 'Jugement (docs/nouveaux-impots.md)', 'estimé (analyse interne)',
    'Années avant le début de l\'effet sur le PIB des nouveaux impôts.'),
  // Énergie et permis industriels, gains de l'IA : repris de france-2040-sim (docs/gains-ia.md). L'IA n'est jamais comptée sans choix du lecteur.
  p('offre.sigma.energie_permis', 0.001, 0, 0.003, '% du PIB (niveau) par % de la réforme', 'Aucune étude ne chiffre cette réforme. Repères : La Fabrique de l\'industrie (2023), une électricité 10 % moins chère vaut environ 0,01 % du PIB pour l\'industrie ; FMI, WP/25/104. Valeur choisie le 24 déc. 2026, reprise de france-2040-sim', 'estimé (analyse interne)',
    'Réforme complète : +0,10 % de PIB (0 à 0,30), hors intelligence artificielle.'),
  p('offre.lag.energie_permis', 8, null, null, 'années', 'Hypothèse reprise de france-2040-sim', 'estimé (analyse interne)',
    'Années avant le plein effet sur le PIB.'),
  p('offre.t0.energie_permis', 0, null, null, 'années', 'Hypothèse reprise de france-2040-sim', 'estimé (analyse interne)',
    'Années avant le début de l\'effet sur le PIB.'),
  p('ia.actif', 0, 0, 1, '(1 = comptés)', 'Décision du 24 déc. 2026 : à notre connaissance, aucune projection officielle française ne compte ces gains', 'estimé (analyse interne)',
    'Gains de productivité de l\'intelligence artificielle : 0, non comptés (défaut) ; 1, comptés avec et sans mesures. Au choix du lecteur.'),
  p('ia.pointe', 0.30, 0.10, 0.65, 'point de croissance par an', 'Bas : Acemoglu (2024), relevé. Centre : OCDE, Bergeaud (2024) et FMI pour l\'Europe. Haut : OCDE, adoption rapide dans le G7', 'sourcé (fourchette), centre choisi',
    'Gain de productivité dans les pays les plus avancés, l\'année de pointe. Cumul : environ 1, 3 ou 6,5 % de PIB, puis plus rien.'),
  p('ia.annee_pointe', 2033, null, null, 'année', 'Hypothèse reprise de france-2040-sim : diffusion en une dizaine d\'années', 'estimé (analyse interne)',
    'Année où l\'IA ajoute le plus à la croissance.'),
  p('ia.largeur', 3.5, null, null, 'années', 'Hypothèse reprise de france-2040-sim', 'estimé (analyse interne)',
    'Étalement des gains autour de l\'année de pointe (écart-type d\'une courbe en cloche).'),
  p('ia.derniere_annee', 2044, null, null, 'année', 'Hypothèse reprise de france-2040-sim', 'estimé (analyse interne)',
    'Dernière année où l\'IA ajoute à la croissance. Le niveau de PIB gagné reste ensuite acquis.'),
  p('ia.captation', 0.72, 0.62, 0.82, 'part', 'Décision de Patrick du 25 déc. 2026 (0,62 auparavant, sans source). Gains annuels de productivité dus à l\'IA, France rapportés aux États-Unis : 0,717 / 0,993 point si l\'adoption est moyenne, 0,253 / 0,410 si elle est lente, 1,051 / 1,282 si elle est rapide (dans les cas moyen et rapide, l\'IA progresse aussi). OCDE (Filippucci, Gal, Laengle et Schief, 2025), valeurs mesurées sur la figure 2 de leur note SUERF n° 1283 (oct. 2025), le texte ne les donnant pas', 'estimé (littérature)',
    'Part de ces gains que la France obtient sans réforme : rapport entre les gains attendus en France et aux États-Unis.'),
  p('ia.captation.plafond', 0.85, 0.83, 0.95, 'part', 'Convention. Repère : FMI, WP/25/67, la réglementation pourrait réduire de plus de 30 % les gains de l\'IA en Europe', 'estimé (analyse interne)',
    'Part la plus élevée que la France puisse obtenir avec des réformes.'),
  p('ia.poids.energie_permis', 0.50, 0, 0.65, 'part', 'Appui partiel : Cette, Lopez et Mairesse (NBER, 19488). Aucune étude trouvée ne relie prix de l\'énergie ou permis à l\'adoption de l\'IA', 'estimé (analyse interne)',
    'Part de l\'écart entre la captation actuelle et le plafond que comble la réforme de l\'énergie et des permis.'),
  // Retraites par capitalisation : flux repris de CapiModel (docs/capitalisation-retraites.md)
  p('capi.cotisations', 356.4, null, null, 'Md€ 2026', 'CapiModel, réforme « chili_finance » (b4ca178), écart à sa trajectoire sans réforme ; ajustement de france-2040-sim (docs/PENSION_TRANSITION_CALIBRATION.md) : 367 Md€ en 2027', 'estimé (analyse interne)',
    'Cotisations retraite versées sur des comptes individuels au lieu du régime actuel.'),
  p('capi.croissance_relative', -0.388, null, null, '% par an', 'CapiModel, réforme « chili_finance » (b4ca178), écart à sa trajectoire sans réforme ; ajustement de france-2040-sim (docs/PENSION_TRANSITION_CALIBRATION.md) : salaires +2,7 % par an, PIB +3,1 %', 'estimé (analyse interne)',
    'De combien ces cotisations croissent moins vite que le PIB.'),
  p('capi.cout', { 2027: 0.966, 2029: 0.971, 2032: 0.962, 2035: 0.952, 2038: 0.946, 2041: 0.940, 2043: 0.934, 2045: 0.916, 2047: 0.884, 2050: 0.810, 2053: 0.701, 2056: 0.565 }, null, null, 'part des cotisations détournées', 'CapiModel, réforme « chili_finance » (b4ca178), écart à sa trajectoire sans réforme ; ajustement de france-2040-sim (docs/PENSION_TRANSITION_CALIBRATION.md)', 'estimé (analyse interne)',
    'Coût de la bascule : cotisations perdues et droits acquis à racheter, moins les pensions que le régime actuel n\'a plus à verser.'),
  p('capi.prelevements', { 2027: 0.025, 2028: 0.228, 2029: 0.530, 2030: 0.716, 2031: 0.808, 2032: 0.854, 2034: 0.888, 2038: 0.906, 2042: 0.900, 2043: 0.922, 2046: 0.911, 2048: 0.887, 2051: 0.819, 2056: 0.693 }, null, null, 'part des cotisations détournées', 'CapiModel, réforme « chili_finance » (b4ca178), écart à sa trajectoire sans réforme ; ajustement de france-2040-sim (docs/PENSION_TRANSITION_CALIBRATION.md)', 'estimé (analyse interne)',
    'Prélèvements sur les comptes individuels (30 % des versements, 2,5 % du capital par an, et une part des gains) qui remboursent la bascule.'),
  p('dem.m.hors_demande', 0, null, null, 'multiplicateur', 'Convention : versements obligatoires vers un compte d\'épargne', 'estimé (analyse interne)',
    'Les flux entre l\'État et les comptes de retraite ne changent pas la consommation : aucun effet de demande.'),
  // Taux avant réforme, pour évaluer θ au taux après réforme (3.2).
  p('comp.tau0.tva', 20, null, null, '%', 'Code général des impôts, art. 278 (Légifrance) : « Le taux normal de la taxe sur la valeur ajoutée est fixé à 20 % »', 'sourcé', 'Taux normal légal de TVA avant réforme, pour évaluer θ au taux après réforme.'),
  p('comp.tau0.ir', 21, 18, 23, '%', 'Calcul docs/sigma-fiscal.md §7 (18 nov. 2026) : taux marginal moyen de l\'impôt sur le revenu pondéré par les revenus, à partir des statistiques DGFiP de l\'impôt 2025 sur les revenus 2024 (foyers et impôt moyen par taux marginal 0 / 11 / 30 / 41 / 45 % ; la note de calcul les datait à tort des revenus 2025) ; revenu par tranche estimé avec des nombres de parts supposés (1,7 à 2,5), soit ≈ 1 290 Md€ au total ; 20 % au barème, 21–22 % avec la décote (FIPECO). Point faible : les nombres de parts. À ne pas confondre avec le taux marginal IR + cotisations salariales de l\'OCDE (43,0 %, Taxing Wages 2026, tableau 3.7). Contrôle (25 nov. 2026) : le barème par tranche (offre.ir.*, revenus DGFiP 2024) donne un taux moyen implicite de 20,6 %. L\'effet d\'offre de l\'IR est calculé tranche par tranche depuis le 25 nov. 2026 et l\'évitement (comp.theta.ir) est une part fixe depuis le 24 déc. 2026 : ce taux n\'est plus qu\'un repère', 'estimé (analyse interne)',
    'Taux marginal moyen de l\'impôt sur le revenu, pondéré par les revenus, en % du revenu imposable (≈ 16 % du salaire brut après l\'abattement de 10 % et la CSG déductible). Calcul : docs/sigma-fiscal.md, section 7. Repère affiché, sans effet sur les résultats : l\'effet d\'offre de l\'IR est calculé tranche par tranche (taux moyen implicite 20,6 %).'),
  p('comp.tau0.csg', 9.2, null, null, '%', 'Code de la sécurité sociale, art. L. 136-8 (Légifrance) : taux de CSG de 9,2 % sur les revenus d\'activité', 'sourcé', 'Taux légal de CSG sur les revenus d\'activité avant réforme, pour évaluer θ au taux après réforme.'),
  p('comp.tau0.cotis', 36.4, 20, 45, '%', 'OCDE, Taxing Wages 2026 (lien du tableau 3.7), célibataire sans enfant au salaire moyen, 2025 : coin fiscal marginal 58,2 % du coût du travail (tableau 3.6) ; taux marginal IR + cotisations salariales 43,0 % du salaire brut (tableau 3.7). Calcul : e = (0,582 − 0,430) / (1 − 0,582) = 36,4 % du salaire brut. Taux marginal au salaire moyen (après allègements), non un taux moyen sur l\'ensemble des salaires ; aucun taux patronal publié séparément dans le texte lu', 'sourcé (calcul)',
    'Taux de cotisations patronales marginal au salaire moyen, déduit de deux tableaux de l\'OCDE par le calcul 1 + e = (1 − 0,430) / (1 − 0,582), soit e = 36,4 % du salaire brut ; il varie fortement selon le niveau de salaire à cause des allègements.'),
  p('comp.tau0.is', 25, null, null, '%', 'PLF 2026, Voies et moyens, tome I, p. 18', 'sourcé', 'Taux normal de l\'impôt sur les sociétés avant réforme.'),
]

// ---------- 4quater. Barème de l'IR par tranche (docs/review-day0-parameters.md §9) ----------
// Données communes au θ de l'IR (dérivation documentée, fonction thetaIrTranches) et à son effet d'offre σ (supply.js) :
// foyers et impôt net par taux marginal (DGFiP, revenus 2024, lus directement), barème (lu), parts par foyer (hypothèse),
// élasticités du revenu imposable par tranche (littérature). Les revenus par tranche ne sont pas publiés : ils sont ESTIMÉS
// par inversion du barème (src/engine/ir-tranches.js).
const DGFIP_TMI = 'DGFiP, « Impôt sur le revenu : nombre de foyers et montant de l\'impôt net par taux marginal de taxation du barème », tableur nid_25519_ir_taux_marginal.xlsx, feuille 2024 (revenus 2024, foyers imposés au barème), lu directement le 24 nov. 2026'
const TR = 'docs/review-day0-parameters.md §9'
const irTranches = [
  ...[[1, 11497], [2, 29315], [3, 83823], [4, 180294]].map(([n, v]) => obs(`offre.ir.bareme.seuil${n}`, v, '€ par part', `${DGFIP_TMI} (bornes du quotient familial) ; barème 2025 sur les revenus 2024`,
    `Borne inférieure de la ${['', 'tranche à 11 %', 'tranche à 30 %', 'tranche à 41 %', 'tranche à 45 %'][n]} du barème (revenu imposable par part).`)),
  ...[[11, 20930797, 12.657756], [30, 6868031, 48.857866], [41, 434112, 17.791423], [45, 61476, 12.541043]].flatMap(([t, n, imp]) => [
    obs(`offre.ir.tranche.${t}.foyers`, n, 'foyers', DGFIP_TMI, `Nombre de foyers dont le taux marginal est ${t} % (revenus 2024).`),
    obs(`offre.ir.tranche.${t}.impot`, imp, 'Md€', `${DGFIP_TMI} (impôt net après crédits d'impôt)`, `Impôt net acquitté par les foyers au taux marginal de ${t} % (revenus 2024).`),
  ]),
  p('offre.ir.tranche.11.parts', 1.5, 1.3, 1.8, 'parts par foyer', `Hypothèse (non publiée par la DGFiP), contrôlée par le quotient moyen obtenu (≈ 15 200 €, dans la tranche) ; ${TR}`, 'estimé (analyse interne)',
    'Nombre moyen de parts des foyers à 11 % : hypothèse qui sert à estimer leur revenu imposable à partir de leur impôt.'),
  p('offre.ir.tranche.30.parts', 2.0, 1.7, 2.4, 'parts par foyer', `Hypothèse (non publiée par la DGFiP), quotient moyen obtenu ≈ 34 600 € ; ${TR}`, 'estimé (analyse interne)',
    'Nombre moyen de parts des foyers à 30 % (hypothèse servant à estimer leur revenu).'),
  p('offre.ir.tranche.41.parts', 1.8, 1.5, 2.2, 'parts par foyer', `Hypothèse (non publiée ; plafonnement du quotient familial), quotient moyen obtenu ≈ 94 700 € ; ${TR}`, 'estimé (analyse interne)',
    'Nombre moyen de parts des foyers à 41 % (hypothèse servant à estimer leur revenu).'),
  p('offre.ir.tranche.45.parts', 1.8, 1.5, 2.2, 'parts par foyer', `Hypothèse (non publiée ; plafonnement du quotient familial), quotient moyen obtenu ≈ 203 000 € ; ${TR}`, 'estimé (analyse interne)',
    'Nombre moyen de parts des foyers à 45 % (hypothèse servant à estimer leur revenu).'),
  p('offre.ir.tranche.45.hors_bareme', 5.0, 0, 6.5, 'Md€', `DGFiP Statistiques n° 53 (nov. 2026, PDF lu directement), Tableau 2 : le millième supérieur acquitte 3,73 Md€ d'impôt hors barème et 1,32 Md€ de CEHR (5,05 Md€) ; part attribuée aux foyers à 45 % (≈ 0,15 % des foyers) : estimation ; ${TR}`, 'estimé (analyse interne)',
    'Impôt hors barème et CEHR retirés de l\'impôt des foyers à 45 % avant d\'estimer leur revenu au barème (sinon les dividendes au prélèvement forfaitaire gonfleraient ce revenu).'),
  p('offre.ir.tranche.0.revenu', 96, 69, 138, 'Md€', `DGFiP Statistiques n° 53, Tableau 2 (lu directement) : RFR moyen par part des trois premiers dixièmes 202 / 4 963 / 9 596 € ; foyers à 0 % = 31,7 % des foyers (13,13 M, ${DGFIP_TMI}) ; ≈ 5 250 € par part × 1,4 part (hypothèse ; 1,0 à 2,0) : estimation ; ${TR}`, 'estimé (analyse interne)',
    'Revenu imposable des foyers non imposés au barème (taux marginal 0 %) : estimation ; il compte dans la moyenne de l\'effet d\'offre mais ne réagit pas à une hausse proportionnelle du barème.'),
  p('offre.ir.tranche.11.eti', 0.20, 0.01, 0.39, 'élasticité (sans unité)', `Centre : Lehmann, Marical et Rioux (2013, JPubE 99, résumé lu) ≈ 0,2 ; bas : Cabannes, Houdré et Landais (2014, Économie et Statistique n° 467-468, PDF lu, Tableau 4 p. 156) P10–60 = 0,01 (non significatif) ; haut : Neisser (2021, Tableau 8, lu) après déductions, moyenne 0,390 ; ${TR}`, 'sourcé (fourchette), centre choisi',
    'Élasticité du revenu imposable au taux net des foyers à 11 % (sert au θ de l\'IR par tranche).'),
  p('offre.ir.tranche.30.eti', 0.20, 0.08, 0.39, 'élasticité (sans unité)', `Centre : Lehmann et al. (2013) ≈ 0,2 (Cabannes et al. pondéré ≈ 0,17 : 0,00 pour P60–90, 0,31 au-delà de P90) ; bas : Cabannes et al. pondéré avec la variante 0,15 ; haut : Neisser (2021) 0,390 ; ${TR}`, 'sourcé (fourchette), centre choisi',
    'Élasticité du revenu imposable des foyers à 30 % (θ de l\'IR par tranche).'),
  p('offre.ir.tranche.41.eti', 0.31, 0.15, 0.45, 'élasticité (sans unité)', `Cabannes, Houdré et Landais (2014, PDF lu) : 0,31 pour le dernier décile (Tableau 4 p. 156), variantes 0,15 et 0,45 (p. 157) ; ${TR}`, 'sourcé (fourchette), centre choisi',
    'Élasticité du revenu imposable des foyers à 41 % (θ de l\'IR par tranche).'),
  p('offre.ir.tranche.45.eti', 0.31, 0.15, 0.50, 'élasticité (sans unité)', `Cabannes et al. (2014) : 0,31 (variante basse 0,15) ; haut : Piketty, Saez et Stantcheva (2014, AEJ: Economic Policy 6(1), pp. 232–233, lu) : ≈ 0,5 pour le centile supérieur, dont au plus 0,2 d'offre réelle ; ${TR}`, 'sourcé (fourchette), centre choisi',
    'Élasticité du revenu imposable des foyers à 45 % (θ de l\'IR par tranche).'),
  obs('offre.ir.coin.crds', 0.5, '%', 'service-public.gouv.fr, fiche F2971 (lue le 24 nov. 2026) : CRDS 0,5 % sur les revenus d\'activité (CSG 9,2 %, dont 6,8 points déductibles)',
    'CRDS sur les revenus d\'activité : entre dans le coin marginal complet de chaque tranche d\'IR avec la CSG (9,2 %). Simplification propre à θ (σ part du salaire brut depuis le 23 déc. 2026) : le revenu imposable est traité comme le salaire brut (facteur 1 − 6,8 % = 0,932 sur le taux d\'IR), sans l\'abattement de 10 % ni les cotisations salariales (l\'ancien σ utilisait × 0,76).'),
  obs('offre.ir.abattement', 10, '%', 'Code général des impôts, art. 83, 3° (déduction forfaitaire de 10 % pour frais professionnels, plafonnée)', 'Abattement sur les salaires : seuls 90 % du salaire net imposable supportent l\'IR (plafond ignoré).'),
  p('offre.ir.tranche.45.plafond_reel', 0.20, 0.15, 0.20, 'élasticité (sans unité)', 'Piketty, Saez et Stantcheva (2014, AEJ: Economic Policy 6(1), pp. 232–233, lu) : au plus 0,2 d\'offre réelle dans la réponse du centile supérieur ; bas 0,15 : valeur centrale de policyengine-fr (top_1pct)', 'sourcé (fourchette), centre choisi',
    'Réponse réelle maximale du travail dans la tranche à 45 % : le reste de la réponse du revenu imposable vient de l\'optimisation fiscale, pas de l\'activité.'),
  p('offre.ir.coin.cehr', 3, 3, 4, '%', 'service-public.gouv.fr, fiche F31130 (lue le 24 nov. 2026) : CEHR 3 % (célibataire 250 000–500 000 € de RFR ; couple 500 000 € – 1 M€), 4 % au-delà ; appliquée à la seule tranche à 45 %', 'sourcé (fourchette), centre choisi',
    'Contribution exceptionnelle sur les hauts revenus, ajoutée au coin marginal de la tranche à 45 % (3 % au centre, 4 % au haut).'),
]

// ---------- 4quinquies. Incidence statutaire de 1er tour & repères démographiques (Vue « Qui paie ? », Stage A) ----------
const incidenceParams = [
  obs('incid.ir.part_pensions', 414 / 1475, 'part',
    'DGFiP Statistiques n° 53 (nov. 2026, « L\'impôt sur le revenu 2025 », PDF primaire lu directement, Tableau 1 p. 3) : pensions et rentes (414 Md€) rapportées au revenu imposable au barème hors RCM et PV/divers (1 553 − 61 − 17 = 1 475 Md€) = 28,07 %.',
    'Part des pensions de retraite dans l\'assiette du barème progressif de l\'IR (complète offre.ir.part_actifs = 68,95 %).', 'sourcé (calcul)'),
  obs('incid.ir.part_patrimoine', 44 / 1475, 'part',
    'DGFiP Statistiques n° 53 (nov. 2026, Tableau 1 p. 3) : revenus fonciers (26 Md€) + BIC/BNC non professionnels (12 + 6 = 18 Md€) = 44 Md€ sur 1 475 Md€ au barème = 2,98 %.',
    'Part des revenus fonciers et non professionnels du patrimoine dans l\'assiette du barème progressif de l\'IR (complète à 100 % avec activité et pensions).', 'sourcé (calcul)'),
  obs('incid.csg.part_remplacement', 28259 / 157207, 'part',
    'CCSS, « Les Comptes de la Sécurité Sociale — octobre 2026 » (PDF primaire lu directement, §1.3 Tableau 1 p. 55) : CSG sur revenus de remplacement constatée 2025 (28 259 M€, dont retraites 25 439 M€) / CSG brute totale (157 207 M€) = 17,98 %.',
    'Part des revenus de remplacement (pensions, chômage, IJ) dans le rendement constaté de la CSG toutes assiettes.', 'sourcé (calcul)'),
  obs('incid.csg.part_capital_jeux', (157207 - 110670 - 28259) / 157207, 'part',
    'CCSS oct. 2026 (§1.3 Tableau 1 p. 55, constaté 2025) : CSG revenus du patrimoine/placement (17 590 M€) + jeux (687 M€) (+ 1 M€ d\'écart d\'arrondi sur la somme des assiettes = 18 278 M€) / 157 207 M€ = 11,63 % (somme exacte à 100 % avec activité et remplacement).',
    'Part des revenus du capital et des jeux dans le rendement constaté de la CSG toutes assiettes.', 'sourcé (calcul)'),
  obs('demog.menages.2025', 31.7, 'millions de ménages',
    'Insee / SDES, « Le parc de logements en France au 1er janvier 2025 » (résidences principales, France hors Mayotte : 31,7 millions de ménages).',
    'Dénominateur macroéconomique des ordres de grandeur moyens par ménage (Vue A3).'),
  obs('demog.foyers_fiscaux.2025', 42.1, 'millions de foyers fiscaux',
    'DGFiP Statistiques n° 53 (nov. 2026, pp. 1–2, revenus 2025) : 42,1 millions de foyers fiscaux déclarés.',
    'Nombre total de foyers fiscaux (tous régimes, dont 52,3 % non imposés au barème).'),
  obs('demog.foyers_imposes_ir.2025', 20.1, 'millions de foyers imposés',
    'DGFiP Statistiques n° 53 (nov. 2026, pp. 1–2, revenus 2025) : 20,1 millions de foyers imposés à l\'impôt sur le revenu (47,7 % des foyers).',
    'Nombre de foyers fiscaux acquittant effectivement l\'impôt sur le revenu (base de calcul des ordres de grandeur IR).'),
  obs('demog.emploi.2025', 30.5, 'millions d\'emplois',
    'Insee, Estimations trimestrielles d\'emploi fin 2025 (France entière hors Mayotte : 30,5 millions de personnes en emploi total, dont 27,0 millions de salariés).',
    'Dénominateur macroéconomique des montants moyens d\'activité et de cotisations patronales par emploi.'),
  obs('demog.retraites_droit_direct.2023', 17.2, 'millions de retraités',
    'DREES, « Les retraités et les retraites », édition 2025 (données arrêtées fin 2023) : 17,2 millions de retraités de droit direct tous régimes.',
    'Effectif de référence des retraités de droit direct pour les repères d\'échelle des mesures retraites.'),
]

export const PARAMS = [...baseMacro, ...baseBlocs, ...partsBlocs, ...COFOG, ...unedic, ...table, ...offre, ...offreFiscal, ...irTranches, ...lvt, ...incidenceParams, ...rend, ...comparators]

export const PARAM_BY_ID = Object.fromEntries(PARAMS.map((q) => [q.id, q]))
if (Object.keys(PARAM_BY_ID).length !== PARAMS.length) throw new Error('params: identifiants dupliqués')

/**
 * Les deux statuts d'estimation (décision de Patrick du 20 déc. 2026, qui remplace D2) : un effet estimé est
 * utilisé dans le calcul, et son statut dit d'où vient l'estimation.
 * - « estimé (littérature) » : la valeur est reprise d'une étude publiée (citée dans `source`).
 * - « estimé (analyse interne) » : la valeur est calculée ou choisie par nous (méthode décrite dans `source`).
 */
export const ESTIMATED_STATUSES = Object.freeze(['estimé (littérature)', 'estimé (analyse interne)'])
export const isEstimated = (status) => ESTIMATED_STATUSES.includes(status)

export const STATUSES = [...ESTIMATED_STATUSES, 'sourcé', 'sourcé (calcul)', 'sourcé (secondaire)', 'sourcé (fourchette), centre choisi', 'de mémoire', 'à collecter', 'à valider']

function isValidSeries(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const entries = Object.entries(v)
  return entries.length > 0 && entries.every(([k, val]) => {
    const n = Number(k)
    return Number.isFinite(n) && String(n) === k && typeof val === 'number' && Number.isFinite(val)
  })
}

/** Valeurs centrales, avec remplacements éventuels { id: valeur }. Rejette les ids inconnus et les valeurs non finies. */
export function resolveParams(overrides = {}) {
  const out = Object.fromEntries(PARAMS.map((q) => [q.id, q.value !== null && typeof q.value === 'object' ? { ...q.value } : q.value]))
  for (const [id, v] of Object.entries(overrides ?? {})) {
    if (!Object.hasOwn(out, id)) throw new Error(`params: identifiant inconnu « ${id} »`)
    const isSeries = out[id] !== null && typeof out[id] === 'object'
    if (isSeries ? !isValidSeries(v) : !Number.isFinite(v)) throw new Error(`params: valeur invalide pour « ${id} »`)
    out[id] = isSeries ? { ...v } : v
  }
  return out
}

/** Interpolation linéaire d'une série {année: valeur}, plate hors bornes. */
export function interpolateSeries(series, year) {
  if (!Number.isFinite(year) || !isValidSeries(series)) throw new Error('params: série ou année invalide')
  const pts = Object.entries(series).map(([k, val]) => [Number(k), val]).sort((a, b) => a[0] - b[0])
  if (year <= pts[0][0]) return pts[0][1]
  if (year >= pts[pts.length - 1][0]) return pts[pts.length - 1][1]
  for (let i = 1; i < pts.length; i++) {
    if (year <= pts[i][0]) {
      const span = pts[i][0] - pts[i - 1][0]
      if (!(span > 0)) return pts[i][1]
      const w = (year - pts[i - 1][0]) / span
      return pts[i - 1][1] * (1 - w) + pts[i][1] * w
    }
  }
  return pts[pts.length - 1][1]
}

/**
 * Description courte de la croissance 2026–2027 de référence, lue dans macro.g.2026 / macro.g.2027 :
 * nombre de prévisions (tiré de la source, « Médiane de N … ») et statut.
 */
export function macroGrowthSourceLabel() {
  const qs = [PARAM_BY_ID['macro.g.2026'], PARAM_BY_ID['macro.g.2027']]
  const counts = [...new Set(qs.map((q) => Number(/Médiane de (\d+)/.exec(q.source ?? '')?.[1])).filter(Number.isFinite))]
  const statuses = [...new Set(qs.map((q) => q.status))].join(' / ')
  const what = counts.length === 1 ? `médiane de ${counts[0]} prévisions` : 'médiane de quelques prévisions'
  return `${what} (${statuses})`
}
