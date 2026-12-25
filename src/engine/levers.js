// Leviers du Day 0 (note D5), étalons statiques (§3.1) et correction comportementale θ (§3.2).
// Un levier est exprimé par son effet ex ante sur le solde, en fraction du PIB (E2) :
//   a(j,t) = signe × rendement(j) × x(j) × rampe(j,t) / Y(base)
// x est la variation signée de l'instrument (+1 pt de TVA, −10 % d'une ligne de dépense...).
// signe = +1 quand une hausse de x améliore le solde (recettes, âge légal de retraite), −1 quand elle le dégrade (dépenses).
// Convention : a > 0 améliore le solde. Les blocs sont : centrales, securiteSociale, locales.

import { supplyForCase, supplyPhase, partReelle, thetaNonReel } from './supply.js'
import { PARAM_BY_ID, resolveParams } from './params.js'
import { microBehavioralForLever } from './microsim-snapshot.js'

// Textes d'aide calculés depuis le catalogue (aucun chiffre saisi en dur).
const fr = (v, d = 1) => (d === 1 && Number.isInteger(v) ? String(v) : v.toFixed(d).replace('.', ','))
const P0 = resolveParams()
const COTIS = PARAM_BY_ID['rend.cotis']
const IS = PARAM_BY_ID['rend.is']
const THETA_IR = PARAM_BY_ID['comp.theta.ir']
const pct0 = (v) => fr(v * 100, 0)
const AIDE_IS = `Rendement par point estimé à ${fr(IS.value)} Md€ (1 % des 257 Md€ de bénéfice imposable à 25 %, DGFiP 2025 ; les crédits d'impôt, forfaitaires, ne varient pas avec le taux ; fourchette ${fr(IS.low)}–${fr(IS.high)} Md€, le bas correspondant au ratio IS net 58,2 Md€ / 25 % ; sans étalon officiel DG Trésor).`
const AIDE_COTIS = `Un point de cotisations employeurs : environ ${fr(COTIS.value)} Md€ (fourchette ${fr(COTIS.low)}–${fr(COTIS.high)} Md€ ; valeur 2025 du point de cotisation, secteur privé).`
const AIDE_IR = `Variation proportionnelle du barème : 1 % du produit vaut environ 1 Md€ (FIPECO). Évitement de l'impôt : ${pct0(THETA_IR.value)} % du rendement (fourchette ${pct0(THETA_IR.low)}–${pct0(THETA_IR.high)} %), ce qui revient par d'autres impôts étant déduit ; la baisse du travail est comptée à part, dans le PIB. Ce taux vaut pour une variation de tous les taux ensemble, pas pour la seule tranche à 45 %, où l'évitement serait bien plus fort (environ 35 %).`

export const BLOCKS = ['centrales', 'securiteSociale', 'locales']
export const ZERO_BLOCKS = () => ({ centrales: 0, securiteSociale: 0, locales: 0 })
/** Âge légal de droit en vigueur (reprise progressive vers 64 ans après le gel LFSS 2026 jusqu'en janv. 2028). */
export const LEGAL_AGE_BASE = 64

/** θ = e·τ/(1−τ) : élasticité e de l'assiette au taux net, au taux τ (§3.2). */
export const thetaElasticity = (e, tau) => (e * tau) / (1 - tau)
/** θ = η·τ pour l'IS : semi-élasticité η de l'assiette au taux (§3.2). */
export const thetaIS = (eta, tau) => eta * tau

const TAU_MAX = 0.95
const clampTau = (t) => Math.min(TAU_MAX, Math.max(0, t))

/**
 * θ évalué au taux APRÈS réforme τ1 (symétrique en paramètres). Le θ central de la table (4) est lu au taux
 * avant réforme τ0 ; on en déduit e (ou η pour l'IS) puis on réévalue à τ1.
 * @param {'elasticite'|'is'|'constante'} form
 */
export function thetaAtRate(theta0, tau0, tau1, form = 'elasticite') {
  if (form === 'constante') return theta0 // même part pour une hausse et une baisse, quels que soient leur taille et le taux de départ
  const t0 = clampTau(tau0)
  const t1 = clampTau(tau1)
  if (!(t0 > 0)) return 0
  if (form === 'is') return thetaIS(theta0 / t0, t1)
  return thetaElasticity((theta0 * (1 - t0)) / t0, t1)
}

const ALL_CENTRAL = { centrales: 1, securiteSociale: 0, locales: 0 }
const ALL_SECU = { centrales: 0, securiteSociale: 1, locales: 0 }
const ALL_LOCAL = { centrales: 0, securiteSociale: 0, locales: 1 }

/** Montant en euros de 2026 ramené à 2025, l'année de base des rendements : même part du PIB qu'en 2026. */
const euros2025 = (id, P) => P[id] / (1 + (P['macro.g.2026'] + P['macro.pi.2026']) / 100)

/** Refonte des allègements : coût par % de réforme, en ligne droite entre les cinq points calculés (0, 25, 50, 75 et 100 %). */
function rendementRgdu(P, x = 100) {
  if (!(x > 0)) return 0
  const i = Math.min(3, Math.floor(x / 25))
  const at = (k) => (k === 0 ? 0 : euros2025(`rend.rgdu.${25 * k}`, P))
  return (at(i) + (at(i + 1) - at(i)) * (x / 25 - i)) / x
}

// Répartition de fonctions de dépense entre État/ODAC (S1311) et collectivités locales (S1313) : Eurostat COFOG 2024 (gov_10a_exp).
const cofogBlocks = (slug) => (P) => ({
  centrales: P[`bloc.cofog.${slug}.centrales`], securiteSociale: 0, locales: P[`bloc.cofog.${slug}.locales`],
})

/**
 * Catalogue. `rendement(P)` = Md€ par unité de x. `tauMode` : 'point' (τ1 = τ0 + x/100) ou 'proportionnel'
 * (τ1 = τ0·(1 + x/100), pour l'IR en % du produit).
 */
export const LEVERS = [
  { id: 'tva_normal', titre: 'TVA, taux normal', unite: 'points de taux', min: -5, max: 5, type: 'recette', signe: 1,
    rendement: (P) => P['rend.tva_normal'], categorie: 'tva', theta: { id: 'comp.theta.tva', tau0: 'comp.tau0.tva', mode: 'point', form: 'elasticite', nonReel: true },
    blocs: () => ALL_CENTRAL, statut: 'sourcé (secondaire)', aide: 'Un point de TVA au taux normal : environ 7,5 Md€ (DG Trésor, chiffre relayé par Vie-publique).' },
  { id: 'tva_tous_taux', titre: 'TVA, tous les taux', unite: 'points de taux', min: -5, max: 5, type: 'recette', signe: 1,
    rendement: (P) => P['rend.tva_tous_taux'], categorie: 'tva', theta: { id: 'comp.theta.tva', tau0: 'comp.tau0.tva', mode: 'point', form: 'elasticite', nonReel: true },
    blocs: () => ALL_CENTRAL, statut: 'sourcé (secondaire)', aide: 'Un point sur tous les taux : environ 11,4 Md€ nets (DG Trésor, chiffre relayé). Ne pas cumuler avec le levier « taux normal ».' },
  { id: 'csg', titre: 'CSG, toutes assiettes', unite: 'points de taux', min: -3, max: 3, type: 'recette', signe: 1,
    rendement: (P) => P['rend.csg'], categorie: 'ir_csg', theta: { id: 'comp.theta.csg', tau0: 'comp.tau0.csg', mode: 'point', form: 'elasticite' },
    blocs: () => ALL_SECU, statut: 'sourcé', aide: 'Un point de CSG : environ 17 Md€ (FIPECO, 2024).' },
  { id: 'ir', titre: 'Impôt sur le revenu', unite: '% du produit', min: -30, max: 30, type: 'recette', signe: 1,
    rendement: (P) => P['rend.ir'], categorie: 'ir_csg', theta: { id: 'comp.theta.ir', tau0: 'comp.tau0.ir', mode: 'proportionnel', form: 'constante', evitement: true },
    blocs: () => ALL_CENTRAL, statut: 'sourcé', aide: AIDE_IR },
  { id: 'is', titre: 'Impôt sur les sociétés', unite: 'points de taux', min: -10, max: 10, type: 'recette', signe: 1,
    rendement: (P) => P['rend.is'], categorie: 'is', theta: { id: 'comp.theta.is', tau0: 'comp.tau0.is', mode: 'point', form: 'is', nonReel: true, asymBaisse: 'comp.is.asym_baisse' },
    blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)', aide: AIDE_IS },
  { id: 'cotis_patronales', titre: 'Cotisations patronales', unite: 'points de taux', min: -5, max: 5, type: 'recette', signe: 1,
    rendement: (P) => P['rend.cotis'], categorie: 'cotisations', theta: { id: 'comp.theta.cotis', tau0: 'comp.tau0.cotis', mode: 'point', form: 'elasticite' },
    blocs: () => ALL_SECU, statut: 'sourcé (fourchette), centre choisi', aide: AIDE_COTIS },
  { id: 'pfu', titre: 'Prélèvement forfaitaire unique sur le capital', unite: 'points de taux', min: -10, max: 10, type: 'recette', signe: 1,
    rendement: (P) => euros2025('rend.pfu', P), categorie: 'ir_csg', theta: { id: 'comp.theta.pfu', tau0: 'comp.tau0.pfu', mode: 'point', form: 'constante', asymBaisse: 'comp.pfu.asym_baisse' },
    blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)', aide: `Dividendes, intérêts et plus-values taxés à 31,4 %. Un point : environ 0,45 Md€. ${pct0(P0['comp.theta.pfu'])} % d'une hausse sont perdus, car les ménages reportent ou déplacent ces revenus. Aucun effet sur la croissance n'est compté. Montants en euros de 2026 ; l'étalon affiché est en euros de 2025.` },
  { id: 'dmto', titre: 'Droits de mutation sur les achats immobiliers', unite: '% du produit', min: -100, max: 20, step: 5, type: 'recette', signe: 1,
    rendement: (P) => euros2025('rend.dmto', P), categorie: 'ir_csg', blocs: () => ALL_LOCAL, remplacePar: 'taxe_valeur_sol', statut: 'sourcé (calcul)',
    aide: 'Environ 13,8 Md€ par an, surtout pour les départements. Sans effet quand la taxe sur la valeur du sol est active : elle remplace déjà ces droits. L\'effet sur les déménagements n\'est pas compté. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'plafond_qf', titre: 'Plafond du quotient familial', unite: '% de hausse du plafond', min: 0, max: 200, step: 25, type: 'recette', signe: -1,
    rendement: (P) => euros2025('rend.plafond_qf', P) / 100, categorie: 'ir_csg', blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)',
    aide: 'Relève l\'avantage fiscal maximal par demi-part (1 807 €). Un doublement coûte environ 1,9 Md€ et profite aux familles aisées avec enfants. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'abattement_pensions', titre: 'Fin de l\'abattement de 10 % sur les pensions', unite: '% supprimé', min: 0, max: 100, step: 25, type: 'recette', signe: 1,
    rendement: (P) => euros2025('rend.abattement_pensions', P) / 100, categorie: 'ir_csg', blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)',
    aide: 'Environ 5 Md€, dont 1,3 déjà compté dans la trajectoire sans réforme : 3,7 Md€ de plus. Payé par les retraités imposables. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'rgdu', titre: 'Refonte des allègements de cotisations', unite: '% de la réforme', min: 0, max: 100, step: 25, type: 'recette', signe: -1,
    rendement: rendementRgdu, categorie: 'cotisations', blocs: () => ALL_SECU, rendParams: ['rend.rgdu.25', 'rend.rgdu.50', 'rend.rgdu.75', 'rend.rgdu.100'], nonLineaire: true, statut: 'estimé (analyse interne)',
    aide: 'Des allègements qui baissent régulièrement jusqu\'à 2,5 SMIC, pour qu\'une hausse de salaire coûte moins à l\'employeur. Le coût ne suit pas une ligne droite : une petite économie jusqu\'à la moitié de la réforme, 2,1 Md€ de coût à 100 %. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'dep_enseignement', titre: 'Dépenses d\'enseignement', unite: '% de la ligne', min: -30, max: 30, type: 'depense', signe: -1,
    rendement: (P) => P['base.cofog.enseignement'] / 100, categorie: 'remunerations', blocs: cofogBlocks('enseignement'),
    statut: 'sourcé', aide: '1 % de la fonction « enseignement » (COFOG 2025) : environ 1,5 Md€ (69,8 % État / 30,2 % collectivités, Eurostat 2024).' },
  { id: 'dep_defense', titre: 'Dépenses de défense', unite: '% de la ligne', min: -30, max: 30, type: 'depense', signe: -1,
    rendement: (P) => P['base.cofog.defense'] / 100, categorie: 'achats_invest', blocs: () => ALL_CENTRAL,
    statut: 'sourcé', aide: '1 % de la fonction « défense » (COFOG 2025).' },
  { id: 'dep_ordre_securite', titre: 'Ordre et sécurité publics', unite: '% de la ligne', min: -30, max: 30, type: 'depense', signe: -1,
    rendement: (P) => P['base.cofog.ordre_securite'] / 100, categorie: 'remunerations', blocs: cofogBlocks('ordre_securite'),
    statut: 'sourcé', aide: '1 % de la fonction « ordre et sécurité publics » (COFOG 2025 : 80,3 % État / 19,7 % collectivités, Eurostat 2024).' },
  { id: 'dep_affaires_eco', titre: 'Affaires économiques', unite: '% de la ligne', min: -30, max: 30, type: 'depense', signe: -1,
    rendement: (P) => P['base.cofog.affaires_economiques'] / 100, categorie: 'achats_invest', blocs: cofogBlocks('affaires_economiques'),
    statut: 'sourcé', aide: '1 % de la fonction « affaires économiques » (COFOG 2025 : 68,7 % État / 31,3 % collectivités, Eurostat 2024).' },
  { id: 'ondam', titre: 'ONDAM (dépenses de santé)', unite: '% de la ligne', min: -10, max: 10, type: 'depense', signe: -1,
    rendement: (P) => P['base.cofog.sante'] / 100, categorie: 'prestations', blocs: () => ALL_SECU,
    statut: 'sourcé', aide: '1 % de la fonction « santé » (COFOG 2025, proxy de l\'ONDAM).' },
  { id: 'travail_assurance_chomage', titre: 'Assurance chômage (allocations)', unite: '% de la ligne', min: -30, max: 30, type: 'depense', signe: -1,
    rendement: (P) => P['base.unedic.allocations'] / 100, categorie: 'prestations', blocs: () => ALL_SECU,
    offsetGroup: 'prestations', statut: 'sourcé',
    aide: '1 % des allocations de l\'Unédic (37,2 Md€ en 2025) : environ 0,37 Md€ brut, dont une part revient par la CSG/CRDS et l\'IR perdus et la hausse du RSA, de la prime d\'activité et des APL (décalage comp.offset.prestations, 20 % par défaut ; policyengine-fr mesure ≈ 35 %). Positif = plus généreux (plus de dépense) ; négatif = resserrement. L\'Unédic est classée en sécurité sociale (ASSO).' },
  { id: 'indexation_pensions', titre: 'Indexation des pensions', unite: 'points par rapport à l\'inflation', min: -3, max: 3, type: 'depense', signe: -1,
    rendement: (P) => (P['ref.derive.a_retraites'][2025] / 100) * P['base.pib.2025'] / 100, categorie: 'prestations', blocs: () => ALL_SECU,
    offsetGroup: 'prestations', statut: 'sourcé',
    aide: '−1 = 1 point sous l\'inflation (+4,2 Md€/an sur le solde) ; +1 = 1 point au-dessus (−4,2 Md€). Effet de niveau permanent (1 % des dépenses de retraites du COR, 14,1 % du PIB 2025).' },
  { id: 'sous_indexation_ciblee', titre: 'Sous-indexation ciblée des pensions (> 2 000 €/mois)', unite: 'points sous l\'inflation', min: -3, max: 0, type: 'depense', signe: -1,
    rendement: (P) => P['rend.sous_indexation_ciblee'], categorie: 'prestations', blocs: () => ALL_SECU,
    offsetParam: 'comp.offset.pensions_hautes', statut: 'sourcé (fourchette), centre choisi',
    aide: 'Décision D-P6 (alternative légalement standard au plafonnement rétroactif) : −1 = 1 point sous l\'inflation sur les pensions > 2 000 € bruts/mois (+1,65 Md€/an brut ; ≈ +1,02 Md€/an net après 38 % de retour fiscal IR/CSG sur hautes pensions). Ne pas cumuler mécaniquement sur la même assiette avec une sous-indexation générale.' },
  { id: 'age_legal', titre: 'Âge légal de départ en retraite', unite: 'années par rapport au droit en vigueur', min: -2, max: 3, type: 'depense', signe: 1,
    asymmetric: true, rendParams: ['rend.age_legal.hausse', 'rend.age_legal.baisse'],
    rendement: (P, x = 1) => (x < 0 ? P['rend.age_legal.baisse'] : P['rend.age_legal.hausse']),
    categorie: 'prestations', blocs: () => ALL_SECU,
    offsetParam: 'comp.offset.age_legal',
    // Profils mensuels de chevauchement de cohortes sous calendrier LFSS 2026 (docs/review-age-legal.md) :
    // - Hausse (+6 mois/gén. accéléré dès janv. 2028, gén. 1965 T2–1969) : 2028–2034 (7 ans, plein effet en 2034).
    // - Baisse (plafond 63 ans dès gén. 1966, car gén. 1965 T2–T4 est déjà à 63 ans 0 mois) : 2029–2033 (5 ans, plein effet en 2033).
    defaultRamp: { start: 2, years: 7, profile: [0.156, 0.281, 0.375, 0.625, 0.719, 0.781, 1] },
    defaultRampDown: { start: 3, years: 5, profile: [0.219, 0.406, 0.594, 0.781, 1] },
    rampInSupplyLag: true,
    statut: 'sourcé (fourchette), centre choisi',
    aide: 'Variation par rapport au droit en vigueur (64 ans, atteint pour la gén. 1969 en 2033 après gel LFSS 2026), avec translation symétrique des bornes carrières longues. Pensions brutes seules (hors cotisations retraites déjà comptées dans E7) : +4,95 Md€/an en hausse (dès 2028 accéléré, plein effet 2034) et −3,90 Md€/an en baisse (dès 2029, plein effet 2033), corrigées de 20 % d\'effets de report sociaux (Unédic, IJ maladie, minima — DREES/DARES) et couplées à l\'effet d\'offre emploi seniors (+0,50 % PIB par année d\'âge, L = 6 ans).' },
  { id: 'dep_admin', titre: 'Économies sur l\'État et ses opérateurs (hypothèse)', unite: '% d\'effort', min: 0, max: 15, step: 1, type: 'depense', signe: 1,
    rendement: (P) => euros2025('rend.dep_admin', P), categorie: 'remunerations', blocs: () => ALL_CENTRAL, defaultRamp: { start: 1, years: 6 },
    statut: 'estimé (analyse interne)', aide: 'Une hypothèse, pas une estimation : 4,2 Md€ par % d\'effort, atteints en six ans. Aucune étude ne dit si ces économies sont possibles. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'af_deplafonnement', titre: 'Allocations familiales sans condition de revenu', unite: '% de la réforme', min: 0, max: 100, step: 25, type: 'depense', signe: -1,
    rendement: (P) => euros2025('rend.af_deplafonnement', P) / 100, categorie: 'prestations', blocs: () => ALL_SECU, statut: 'sourcé (calcul)',
    aide: 'Taux plein pour toutes les familles, comme avant 2015 : environ 1 Md€. Aucun effet sur la natalité n\'est compté. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'af_premier_enfant', titre: 'Allocations familiales dès le premier enfant', unite: '% de la base mensuelle', min: 0, max: 32, step: 4, type: 'depense', signe: -1,
    rendement: (P) => euros2025('rend.af_premier_enfant', P), categorie: 'prestations', blocs: () => ALL_SECU, statut: 'sourcé (calcul)',
    aide: '16 % de la base mensuelle des allocations familiales : environ 3,2 Md€. Aucun effet sur la natalité n\'est compté. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'equinoxe', titre: 'Équinoxe 2025 : baisse progressive des pensions élevées', unite: '% de la réforme', min: 0, max: 100, step: 25, type: 'depense', signe: 1,
    rendement: (P) => euros2025('rend.equinoxe', P) / 100, categorie: 'prestations', blocs: () => ALL_SECU, offsetParam: 'comp.offset.equinoxe', defaultRamp: { start: 1, years: 10 },
    statut: 'estimé (analyse interne)', aide: `Des pensions réduites selon leur montant, surtout au-dessus de 3 000 € par mois : 17,7 Md€ brut, en dix ans. ${pct0(P0['comp.offset.equinoxe'])} % repartent en impôts perdus. Ne pas cumuler avec la sous-indexation ciblée : elles touchent les mêmes pensions. Montants en euros de 2026 ; l'étalon affiché est en euros de 2025.` },
]

// Leviers de réforme du logement et du marché du travail (D5 / D-P5) : visibles, désactivés, sans effet budgétaire (σ = 0).
// L'encadrement des loyers a été reclassé en note qualitative (IPP Note n° 125, mai 2026 : effet macro-budgétaire négligeable).
export const STRUCTURAL_LEVERS = [
  { id: 'logement_offre', titre: 'Offre de logement (urbanisme / foncier)', unite: 'intensité (0 à 1)', min: 0, max: 1, defaut: 0, actif: false, statut: 'à valider',
    aide: 'À valider (D-P5) : aucune estimation n\'est encore utilisée. σ = 0 : Chapelle, Eyméoud et Wolf (2023) documentent la forte rigidité d\'offre (élasticité ~0,5 en moyenne, 0,45 à Paris) sans estimer un σ macroéconomique directement calibrable.' },
  { id: 'travail_licenciement', titre: 'Règles de licenciement', unite: 'intensité (0 à 1)', min: 0, max: 1, defaut: 0, actif: false, statut: 'à valider',
    aide: 'À valider (D-P5) : aucune estimation n\'est encore utilisée. σ = 0 au centre : les évaluations françaises (France Stratégie 2021 ; Cahuc et al. févr. 2024) montrent un doublement des demandes de nullité (10–15 % → 20–25 %) et un effet net sur l\'emploi CDI non démontré.' },
]

/** Notes qualitatives sur des réformes reclassées hors leviers budgétaires (D-P5). */
export const QUALITATIVE_NOTES = [
  { id: 'logement_loyers', titre: 'Encadrement des loyers (reclassé en note qualitative, D-P5)',
    detail: 'IPP Note n° 125 (mai 2026) : modération des loyers de −2 à −5 %, coût fiscal ~200 M€/an, aucune contraction causale avérée de l\'offre locative ; périmètre limité à ~4–5 % du parc national → effet macro-budgétaire négligeable (σ = 0).' },
]

export const LEVER_BY_ID = Object.fromEntries(LEVERS.map((l) => [l.id, l]))

const sane = (x, lo, hi) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0)

/** Rampe par défaut d'un levier selon le signe de `x` (supporte `defaultRampDown` si asymétrique en calendrier). */
export function defaultRampFor(lever, x = 1) {
  if (x < 0 && lever?.defaultRampDown) return lever.defaultRampDown
  return lever?.defaultRamp
}

/**
 * Rampe effective d'un levier lorsque l'utilisateur choisit un étalement pluriannuel (`phasingYears` = 1, 3 ou 5 ans) :
 * s'applique uniquement aux leviers dépourvus de calendrier légal explicite (`defaultRamp` / `defaultRampDown`), afin de
 * préserver les profils de cohortes LFSS 2026 du levier `age_legal`.
 */
export function effectiveRampFor(lever, x = 1, phasingYears = 1) {
  const def = defaultRampFor(lever, x)
  if (def) return def
  if (Number.isInteger(phasingYears) && phasingYears > 1) return { start: 1, years: phasingYears }
  return null
}

/**
 * Rampe : part de l'effet en vigueur l'année t (t = 0 pour 2026). Défaut : plein effet dès t = 1 (2027).
 * Accepte soit une rampe linéaire `{ start, years }`, soit un profil annuel explicite `{ start, profile }`
 * (ex. chevauchement mensuel de cohortes pour l'âge légal ; plateau sur la dernière valeur au-delà).
 */
export function ramp(t, opts) {
  const { start = 1, years = 1, profile = null } = opts ?? {}
  if (!Number.isFinite(t) || t < start) return 0
  if (Array.isArray(profile) && profile.length > 0) {
    const idx = t - start
    return idx < profile.length ? profile[idx] : profile[profile.length - 1]
  }
  return Math.min(1, (t - start + 1) / Math.max(1, years))
}

/** Taux après réforme τ1 (décimal) pour un levier de recette. */
export function postReformRate(lever, x, P) {
  const tau0 = P[lever.theta.tau0] / 100
  return clampTau(lever.theta.mode === 'proportionnel' ? tau0 * (1 + x / 100) : tau0 + x / 100)
}

/** θ d'un levier au taux après réforme (recettes), ou décalage / reports sociaux o (prestations) ; 0 sinon. */
export function leverTheta(lever, x, P) {
  if (lever.type === 'recette') {
    const t = lever.theta
    if (!t) return 0 // aucune réaction estimée
    const tau0 = clampTau(P[t.tau0] / 100)
    const tau1 = postReformRate(lever, x, P)
    const theta = thetaAtRate(P[t.id], tau0, tau1, t.form)
    // Réaction asymétrique (IS) : une baisse de taux ne fait revenir qu'une fraction `asymBaisse` des bénéfices qu'une
    // hausse équivalente ferait partir (décision de Patrick du 7 déc. 2026, voir comp.is.asym_baisse).
    if (t.asymBaisse && tau1 < tau0) {
      const a = P[t.asymBaisse]
      return Number.isFinite(a) ? theta * Math.min(1, Math.max(0, a)) : theta
    }
    return theta
  }
  if (lever.offsetParam) return P[lever.offsetParam]
  return lever.offsetGroup === 'prestations' ? P['comp.offset.prestations'] : 0
}

/**
 * Part de θ que la microsimulation policyengine-fr ne couvre pas, à conserver en mode `micro` / `micro_emigration` :
 * - prestations (offsetParam / offsetGroup) : décalage mécanique. Le moteur part du rendement BRUT ; le θ microsimulé
 *   des leviers de prestations vaut 0 parce que policyengine-fr déduit déjà ce retour de son propre r_stat (net).
 *   Le remplacer par 0 effaçait donc le décalage (audit inter-dépôts du 4 déc. 2026, §2.1).
 * - TVA : écart de conformité comp.theta.tva ; policyengine-fr ne modélise pas cet écart (seulement marge extensive et émigration sur la TVA).
 * - IR : évitement comp.theta.ir (décision de Patrick du 24 déc. 2026) ; l'instantané ne fournit que la vraie baisse du travail.
 * CSG : le θ microsimulé remplace entièrement le θ du catalogue (même mécanisme, mesuré par ménage).
 */
export function microResidualTheta(lever, x, P) {
  // Même critère que le mode Day 1 : un θ non réel (écart de conformité TVA ; IS, sans entrée microsimulée) n'est jamais remplacé ni diminué.
  if (lever.type === 'depense' || lever.theta?.nonReel || lever.theta?.evitement) return leverTheta(lever, x, P)
  return 0
}

/** Composition de deux fuites indépendantes appliquées successivement : 1 − (1 − a)(1 − b), chaque θ borné à [0, 1]. */
const clampUnit = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
export const composeTheta = (a, b) => 1 - (1 - clampUnit(a)) * (1 - clampUnit(b))

/** Étalon statique en Md€ (ex ante) pour x unités : signe × rendement(P, x) × x. */
export const staticYield = (lever, x, P) => lever.signe * lever.rendement(P, x) * x

/** Vrai si un module actif remplace déjà l'impôt que règle ce levier : le levier est alors sans effet. */
export const isReplaced = (lever, modulesActifs) => Boolean(lever.remplacePar && modulesActifs?.includes(lever.remplacePar))

/**
 * Convertit des valeurs de leviers { id: x } en instruments du moteur.
 * Instrument : { id, source, categorie, aBlocks: {bloc: number[]}, theta: number[] } sur t = 0..nYears (fractions du PIB).
 */
export function leversToInstruments(values, P, nYears, rampOpts, supply = {}) {
  const out = []
  for (const lever of LEVERS) {
    if (isReplaced(lever, supply.modulesActifs)) continue // l'impôt n'existe plus
    const x = sane(values?.[lever.id], lever.min, lever.max)
    if (x === 0) continue
    const shares = lever.blocs(P)
    const total = staticYield(lever, x, P) / P['base.pib.2025']
    const thetaFull = leverTheta(lever, x, P)
    // θ ne garde que sa part non réelle quand le levier porte un effet d'offre σ ≠ 0 (pas de double compte avec E5 + E7), au rythme
    // de montée en charge de l'effet d'offre : θ_non_réel(t) = max(0, θ(t) − θ_réel × phase(t)). Sans σ, θ est inchangé.
    const sup = lever.type === 'recette' ? supplyForCase(lever.id, x, P, supply.sigma, supply.ysCase) : null
    const thReel = sup ? partReelle(lever.id, sup.sigma, lever.rendement(P, x), P) : 0
    const leverRamp = rampOpts ?? effectiveRampFor(lever, x, supply.phasingYears)
    const start = leverRamp?.start ?? 1
    const microMode = supply.microCalibration ?? 'off'
    const useMicro = microMode !== 'off'
    const microAtFull = useMicro ? microBehavioralForLever(lever.id, x, { mode: microMode, ysCase: supply.ysCase }) : null
    // θ « non réel » par nature (écart de conformité TVA : fraude, achats transfrontaliers ; IS : bénéfices déplacés à
    // l'étranger) : la part réelle n'en est jamais retirée — elle est comptée par E5 + E7 et ne fait pas partie de cette
    // fuite (décisions de Patrick du 7 déc. 2026).
    const stripReal = thReel > 0 && !lever.theta?.nonReel
    // IR : θ du catalogue est l'évitement seul. La vraie baisse du travail s'y ajoute tant qu'elle n'est pas encore passée dans le
    // PIB (phase < 1), puis disparaît de θ : elle est alors comptée par E5 + E7.
    const evitement = Boolean(lever.theta?.evitement)
    const thetaByYear = Array.from({ length: nYears + 1 }, (_, t) => {
      const r = ramp(t, leverRamp)
      if (microAtFull) {
        if (r === 0) return 0
        const mb = r === 1 ? microAtFull : microBehavioralForLever(lever.id, x * r, { mode: microMode, ysCase: supply.ysCase })
        const tot = evitement ? mb.thetaReal : microMode === 'micro_emigration' ? mb.thetaTotal : mb.thetaEti
        const phase = sup ? supplyPhase(t - start, sup.L, sup.t0) : 0
        const micro = sup ? thetaNonReel(tot, mb.thetaReal * phase) : tot
        // Le résidu (écart de conformité TVA, décalage prestations) est une fuite NON réelle : la part réelle a déjà été retirée
        // une fois, de `tot` (mb.thetaReal × phase). Lui retirer aussi thReel la comptait deux fois et effaçait l'écart de
        // conformité TVA à pleine montée en charge (porte Gemini 4 Neon du 7 déc. 2026).
        const residual = microResidualTheta(lever, x * r, P)
        return composeTheta(micro, residual)
      }
      const theta = r === 1 ? thetaFull : (r === 0 ? 0 : leverTheta(lever, x * r, P))
      if (!stripReal) return theta
      const phase = supplyPhase(t - start, sup.L, sup.t0)
      return evitement ? (r === 0 ? 0 : composeTheta(thReel * (1 - phase), theta)) : thetaNonReel(theta, thReel * phase)
    })
    const aBlocks = { centrales: [], securiteSociale: [], locales: [] }
    for (let t = 0; t <= nYears; t++) for (const b of BLOCKS) aBlocks[b].push(total * shares[b] * ramp(t, leverRamp))
    // x : valeur signée du levier ; start : année (t) d'entrée en vigueur ; sizeByYear : taille de la mesure
    // dans l'unité du levier (sert à l'effet d'offre E5, voir supply.js). Quand `rampInSupplyLag` est vrai et qu'aucun
    // `rampOpts` explicite ne remplace `defaultRamp`, offre.lag.* porte déjà la montée en charge des cohortes :
    // sizeByYear passe à x dès `start` pour ne pas compter la rampe deux fois. Un `rampOpts` explicite reste honoré.
    const useSupplyLagOnly = Boolean(lever.rampInSupplyLag && !rampOpts)
    const sizeByYear = Array.from({ length: nYears + 1 }, (_, t) => (useSupplyLagOnly ? (t >= start ? x : 0) : x * ramp(t, leverRamp)))
    const inst = { id: lever.id, source: 'levier', categorie: lever.categorie, aBlocks, theta: thetaByYear,
      x, start, sizeByYear }
    if (microAtFull) inst.mMicro = microAtFull.mEffective
    out.push(inst)
  }
  return out
}
