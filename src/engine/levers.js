// Leviers du Day 0 (note D5), étalons statiques (§3.1) et correction comportementale θ (§3.2).
// Un levier est exprimé par son effet ex ante sur le solde, en fraction du PIB (E2) :
//   a(j,t) = signe × rendement(j) × x(j) × rampe(j,t) / Y(base)
// x est la variation signée de l'instrument (+1 pt de TVA, −10 % d'une ligne de dépense...).
// signe = +1 quand une hausse de x améliore le solde (recettes, âge légal de retraite), −1 quand elle le dégrade (dépenses).
// Convention : a > 0 améliore le solde. Les blocs sont : centrales, securiteSociale, locales.

import { supplyForCase, supplyPhase, partReelle, thetaNonReel } from './supply.js'
import { PARAM_BY_ID, interpolateSeries, resolveParams } from './params.js'
import { microBehavioralForLever } from './microsim-snapshot.js'
import { LVT_SCENARIO_BY_CODE } from './lvt-snapshot.js'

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

// ---------- Assiettes qui ne suivent pas le PIB ----------
// Le moteur exprime une mesure en part du PIB. Une assiette qui croît moins (énergies fossiles) ou plus vite (successions) que le PIB
// multiplie cette part par un facteur, égal à 1 en 2025. t = 0 pour 2026.
const ANNEE_T0 = 2026
/** PIB en volume, 2025 = 1. */
const pibVolume = (P, t) => {
  let y = 1 + P['macro.g.2026'] / 100
  if (t >= 1) y *= 1 + P['macro.g.2027'] / 100
  return y * (1 + P['macro.g.potentielle'] / 100) ** Math.max(0, t - 1)
}
/** Volumes fossiles taxés, rapportés au PIB en volume (le taux de la taxe suit les prix). */
export const assietteFossile = (P, t) => interpolateSeries(P['assiette.fossile'], ANNEE_T0 + t) / pibVolume(P, t)
/** Successions : croissance de d % par an de plus que le PIB jusqu'en 2040, moitié moins jusqu'en 2050, puis comme le PIB. */
const assietteDmtg = (P, t) => {
  const d = P['assiette.dmtg.derive'] / 100
  const annee = ANNEE_T0 + t
  return (1 + d) ** (Math.min(annee, 2040) - 2025) * (1 + d / 2) ** Math.min(10, Math.max(0, annee - 2040))
}
/** Fortune taxée : baisse de x % par an sous l'effet de l'impôt, dès sa première année. */
const erosion = (id) => (P, t) => (1 - P[`assiette.erosion.${id}`] / 100) ** Math.max(0, t)

/** Bascule vers la capitalisation : part des cotisations détournées, année par année (CapiModel). t = 0 pour 2026. */
const profilCapi = (id) => (P, t) => (1 + P['capi.croissance_relative'] / 100) ** t * interpolateSeries(P[id], ANNEE_T0 + t)

/** Identifiant fictif : un scénario de taxe sur la valeur du sol qui remplace aussi l'IFI est choisi. */
export const LVT_REMPLACE_IFI = 'taxe_valeur_sol:ifi'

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
    rendement: (P) => P['rend.tva_normal'], categorie: 'tva', prix: true, theta: { id: 'comp.theta.tva', tau0: 'comp.tau0.tva', mode: 'point', form: 'elasticite', nonReel: true },
    blocs: () => ALL_CENTRAL, statut: 'sourcé (secondaire)', aide: 'Un point de TVA au taux normal : environ 7,5 Md€ (DG Trésor, chiffre relayé par Vie-publique).' },
  { id: 'tva_tous_taux', titre: 'TVA, tous les taux', unite: 'points de taux', min: -5, max: 5, type: 'recette', signe: 1,
    rendement: (P) => P['rend.tva_tous_taux'], categorie: 'tva', prix: true, theta: { id: 'comp.theta.tva', tau0: 'comp.tau0.tva', mode: 'point', form: 'elasticite', nonReel: true },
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
    blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)', aide: `Dividendes, intérêts et plus-values taxés à 31,4 %. Un point : environ 0,45 Md€. ${pct0(P0['comp.theta.pfu'])} % d'une hausse sont perdus, car les ménages reportent ou déplacent ces revenus. Une baisse déclenche une réaction plus faible : ${fr(P0['comp.theta.pfu'] * P0['comp.pfu.asym_baisse'] * 100)} % de son coût revient. Aucun effet sur la croissance n'est compté. Montants en euros de 2026 ; l'étalon affiché est en euros de 2025.` },
  { id: 'dmto', titre: 'Droits de mutation sur les achats immobiliers', unite: '% du produit', min: -100, max: 20, step: 5, type: 'recette', signe: 1,
    rendement: (P) => euros2025('rend.dmto', P), categorie: 'ir_csg', blocs: () => ALL_LOCAL, remplacePar: 'taxe_valeur_sol', statut: 'sourcé (calcul)',
    aide: 'Environ 13,8 Md€ par an, surtout pour les départements. Sans effet quand la taxe sur la valeur du sol est active : elle remplace déjà ces droits. L\'effet sur les déménagements n\'est pas compté. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'plafond_qf', titre: 'Plafond du quotient familial', unite: '% de hausse du plafond', min: 0, max: 200, step: 25, type: 'recette', signe: -1,
    rendement: (P) => euros2025('rend.plafond_qf', P) / 100, categorie: 'ir_csg', blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)',
    aide: 'Relève l\'avantage fiscal maximal par demi-part (1 807 €). Un doublement coûte environ 1,9 Md€ et profite aux familles aisées avec enfants. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'abattement_pensions', titre: 'Fin de l\'abattement de 10 % sur les pensions', unite: '% supprimé', min: 0, max: 100, step: 25, type: 'recette', signe: 1,
    rendement: (P) => euros2025('rend.abattement_pensions', P) / 100, categorie: 'ir_csg', blocs: () => ALL_CENTRAL, statut: 'sourcé (calcul)',
    aide: 'La loi de finances pour 2027 plafonne déjà cet abattement à 1 000 € par foyer. Le supprimer rapporterait environ 1,9 Md€ de plus. Payé par les retraités imposables. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  { id: 'rgdu', titre: 'Refonte des allègements de cotisations', unite: '% de la réforme', min: 0, max: 100, step: 25, type: 'recette', signe: -1,
    rendement: rendementRgdu, categorie: 'cotisations', blocs: () => ALL_SECU, rendParams: ['rend.rgdu.25', 'rend.rgdu.50', 'rend.rgdu.75', 'rend.rgdu.100'], nonLineaire: true, statut: 'estimé (analyse interne)',
    aide: 'Des allègements qui baissent régulièrement jusqu\'à 2,5 SMIC, pour qu\'une hausse de salaire coûte moins à l\'employeur. Le coût ne suit pas une ligne droite : une petite économie jusqu\'à la moitié de la réforme, 2,1 Md€ de coût à 100 %. Montants en euros de 2026 ; l\'étalon affiché est en euros de 2025.' },
  // Énergie
  { id: 'carbone', titre: 'Taxe carbone sur les carburants et le gaz', unite: '€ par tonne de CO₂', min: -40, max: 100, step: 10, type: 'recette', signe: 1, groupe: 'energie',
    rendement: (P) => P['rend.carbone'], categorie: 'tva', theta: { id: 'comp.theta.carbone', form: 'constante', progressif: true }, blocs: () => ALL_CENTRAL, prix: 'incid.carbone.part_menages', assiette: assietteFossile, assietteSurPib: true, statut: 'sourcé (calcul)',
    aide: '44,6 € par tonne aujourd\'hui. Dix euros de plus : environ 3,2 centimes par litre de gazole, TVA comprise, et 1,7 Md€. Le rendement baisse avec la sortie des énergies fossiles : choisissez la trajectoire dans les options. À partir de 2028, le marché européen du carbone (ETS2) s\'y ajoutera ; il n\'est pas compté ici. Rien n\'est rendu aux ménages. Une part repart en pensions et prestations, qui suivent les prix : si les objectifs climatiques sont tenus, ce coût finit par dépasser la recette, vers 2045.' },
  { id: 'accise_electricite', titre: 'Accise sur l\'électricité', unite: '€ par MWh', min: -20, max: 20, step: 1, type: 'recette', signe: 1, groupe: 'energie',
    rendement: (P) => P['rend.accise_electricite'], categorie: 'tva', theta: { id: 'comp.theta.accise_electricite', form: 'constante', progressif: true }, blocs: () => ALL_CENTRAL, prix: 'incid.electricite.part_menages', statut: 'sourcé (calcul)',
    aide: 'Environ 30 € par MWh pour les ménages. Un euro de plus : 0,31 Md€. Une hausse freine le passage du pétrole et du gaz à l\'électricité, ce qui n\'est pas compté.' },
  { id: 'gazole_pro', titre: 'Fin des tarifs réduits sur le gazole professionnel', unite: '% supprimé', min: 0, max: 100, step: 10, type: 'recette', signe: 1, groupe: 'energie',
    rendement: (P) => euros2025('rend.gazole_pro', P), categorie: 'tva', theta: { id: 'comp.theta.gazole_pro', form: 'constante', progressif: true }, blocs: () => ALL_CENTRAL, assiette: assietteFossile, assietteSurPib: true, statut: 'sourcé (calcul)',
    aide: 'Transport routier et agriculture : 2,9 Md€ d\'avantage en 2026, soit 2,8 en euros de 2025. Les camions peuvent faire le plein à l\'étranger. La hausse des prix alimentaires et du transport qui suivrait n\'est pas comptée.' },
  { id: 'energie_permis', titre: 'Nucléaire, raccordements et permis industriels', unite: '% de la réforme', min: 0, max: 100, step: 25, type: 'recette', signe: 1, groupe: 'energie',
    sansMontant: true, rendement: () => 0, rendParams: [], categorie: 'achats_invest', blocs: () => ALL_CENTRAL, statut: 'estimé (analyse interne)',
    aide: 'Réforme supposée : raccordements et permis plus rapides, nucléaire. Aucun coût pour l\'État n\'est compté. Effet choisi, faute d\'étude : +0,1 % de PIB. Si les gains de l\'IA sont comptés (options), la France en obtient aussi une part plus grande.' },
  // Patrimoine
  { id: 'droits_succession', titre: 'Droits de succession et de donation', unite: '% du produit', min: -50, max: 30, step: 5, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.droits_succession'], categorie: 'ir_csg', theta: { id: 'comp.theta.droits_succession', form: 'constante' }, blocs: () => ALL_CENTRAL, assiette: assietteDmtg, defaultRamp: { start: 1, years: 2, profile: [0.4, 1] }, statut: 'sourcé',
    aide: 'Environ 21 Md€ par an. Tous les taux changent dans la même proportion. Première année à 40 %, le temps que les successions soient déclarées. Les successions devraient augmenter plus vite que le PIB jusqu\'en 2050. Au-delà de +10 %, le risque de censure constitutionnelle n\'est pas évalué.' },
  { id: 'abattement_succession', titre: 'Abattement par enfant sur les successions', unite: 'milliers d\'euros', min: -50, max: 50, step: 10, type: 'recette', signe: -1, groupe: 'patrimoine',
    rendement: (P) => P['rend.abattement_succession'], categorie: 'ir_csg', theta: { id: 'comp.theta.abattement_succession', form: 'constante' }, blocs: () => ALL_CENTRAL, assiette: assietteDmtg, defaultRamp: { start: 1, years: 2, profile: [0.4, 1] }, statut: 'sourcé (calcul)',
    aide: '100 000 € par enfant et par parent aujourd\'hui. Dix mille euros de plus coûtent environ 0,35 Md€ et ne profitent qu\'aux enfants qui reçoivent davantage. Approximation : le coût baisse un peu à chaque tranche.' },
  { id: 'dutreil', titre: 'Pacte Dutreil : baisse de l\'exonération', unite: 'points (de 75 %)', min: 0, max: 25, step: 5, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.dutreil'], categorie: 'ir_csg', theta: { id: 'comp.theta.dutreil', form: 'constante' }, blocs: () => ALL_CENTRAL, assiette: assietteDmtg, defaultRamp: { start: 1, years: 2, profile: [0.4, 1] }, statut: 'sourcé (calcul)',
    aide: 'Les entreprises familiales sont transmises avec 75 % d\'exonération. La ramener à 50 % rapporterait 1,3 Md€ avant réaction. Très variable d\'une année à l\'autre : quelques transmissions pèsent des milliards.' },
  { id: 'assurance_vie', titre: 'Assurance-vie transmise : barème des successions', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.assurance_vie'], categorie: 'ir_csg', theta: { id: 'comp.theta.assurance_vie', form: 'constante' }, blocs: () => ALL_CENTRAL, interrupteur: true, assiette: assietteDmtg, defaultRamp: { start: 1, years: 2, profile: [0.4, 1] }, statut: 'sourcé',
    aide: 'Applique le barème des successions aux gros contrats, à partir de la tranche à 20 %. Environ 1,25 Md€. L\'assurance-vie finance une part de la dette publique : l\'effet d\'un recul des placements n\'est pas compté.' },
  { id: 'ifi', titre: 'Impôt sur la fortune immobilière (IFI)', unite: '% du produit', min: -100, max: 50, step: 10, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.ifi'], categorie: 'ir_csg', theta: { id: 'comp.theta.ifi', form: 'constante' }, blocs: () => ALL_CENTRAL, remplacePar: ['isf_2017', LVT_REMPLACE_IFI], statut: 'sourcé',
    aide: '2,8 Md€ en 2025, payés par environ 190 000 foyers. À −100 %, l\'impôt disparaît.' },
  { id: 'isf_2017', titre: 'Retour de l\'impôt sur la fortune de 2017 (ISF)', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.isf_2017'], categorie: 'ir_csg', theta: { id: 'comp.theta.isf_2017', form: 'constante' }, blocs: () => ALL_CENTRAL, interrupteur: true, assiette: erosion('isf_2017'), statut: 'sourcé (fourchette), centre choisi',
    aide: 'Remplace l\'IFI par l\'impôt en vigueur en 2017, avec son plafonnement : environ 4,5 Md€ de plus avant réaction. Si une taxe sur le sol supprime déjà l\'IFI, seul ce supplément est compté. Les études divergent fortement sur les départs et sur l\'activité.' },
  { id: 'plancher_100m', titre: 'Impôt minimal de 2 % sur les patrimoines de plus de 100 M€', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.plancher_100m'], categorie: 'ir_csg', theta: { id: 'comp.theta.plancher_100m', form: 'constante' }, blocs: () => ALL_CENTRAL, interrupteur: true, remplacePar: ['isf_2017'], assiette: erosion('plancher_100m'), statut: 'sourcé (fourchette), centre choisi',
    aide: 'Environ 1 800 foyers. Les évaluations vont de 4 à 20 Md€ par an, selon la réaction supposée et selon que l\'on déduit ou non l\'impôt déjà payé par leurs entreprises. Voyez aussi les réactions faibles et fortes dans les options. Aucun pays n\'a appliqué un tel impôt, et le risque de censure constitutionnelle est élevé.' },
  { id: 'plancher_2m', titre: 'Impôt minimal de 0,5 % sur les patrimoines de plus de 2 M€', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: 1, groupe: 'patrimoine',
    rendement: (P) => P['rend.plancher_2m'], categorie: 'ir_csg', theta: { id: 'comp.theta.plancher_2m', form: 'constante' }, blocs: () => ALL_CENTRAL, interrupteur: true, remplacePar: ['isf_2017', 'plancher_100m'], assiette: erosion('plancher_2m'), statut: 'sourcé',
    aide: 'Projet du gouvernement en 2025, non retenu : biens professionnels exclus, 133 000 foyers. 2,1 Md€ avant réaction, 1,5 après selon le ministère.' },
  // Niches fiscales
  { id: 'cir', titre: 'Crédit d\'impôt recherche', unite: '% supprimé', min: 0, max: 50, step: 5, type: 'recette', signe: 1, groupe: 'niches',
    rendement: (P) => P['rend.cir'], categorie: 'is', theta: { id: 'comp.theta.cir', form: 'constante' }, blocs: () => ALL_CENTRAL, statut: 'sourcé',
    aide: '7,3 Md€ en 2025. Dix pour cent de moins : 0,73 Md€. L\'effet sur le PIB va de nul à fort selon les études : comparez les cas bas et haut.' },
  { id: 'services_domicile', titre: 'Crédit d\'impôt pour les services à domicile', unite: '% supprimé', min: 0, max: 50, step: 5, type: 'recette', signe: 1, groupe: 'niches',
    rendement: (P) => P['rend.services_domicile'], categorie: 'ir_csg', theta: { id: 'comp.theta.services_domicile', form: 'constante' }, blocs: () => ALL_CENTRAL, statut: 'sourcé',
    aide: '6,9 Md€ en 2025. À 10 %, le taux passe de 50 à 45 % des dépenses. Une partie des heures ne serait plus déclarée.' },
  { id: 'heures_sup', titre: 'Exonération d\'impôt des heures supplémentaires', unite: '% supprimé', min: 0, max: 100, step: 10, type: 'recette', signe: 1, groupe: 'niches',
    rendement: (P) => P['rend.heures_sup'], categorie: 'ir_csg', theta: { id: 'comp.theta.heures_sup', form: 'constante' }, blocs: () => ALL_CENTRAL, statut: 'sourcé',
    aide: '2,2 Md€ d\'impôt sur le revenu en 2025, un ordre de grandeur. L\'exonération de cotisations n\'est pas comprise.' },
  { id: 'dons', titre: 'Réduction d\'impôt pour les dons des particuliers', unite: '% supprimé', min: 0, max: 50, step: 10, type: 'recette', signe: 1, groupe: 'niches',
    rendement: (P) => P['rend.dons'], categorie: 'ir_csg', theta: { id: 'comp.theta.dons', form: 'constante' }, blocs: () => ALL_CENTRAL, statut: 'sourcé',
    aide: '2,2 Md€ en 2025. La perte des associations n\'est pas comptée dans le solde public.' },
  // Dépenses et prestations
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
  { id: 'capitalisation', titre: 'Retraites par capitalisation (variante chilienne)', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: -1, groupe: 'prestations',
    rendement: (P) => euros2025('capi.cotisations', P), rendParams: ['capi.cotisations', 'capi.croissance_relative', 'capi.cout'], categorie: 'hors_demande', blocs: () => ALL_SECU,
    interrupteur: true, noteAnnuelle: true, defaultRamp: { start: 1, years: 1 }, assiette: profilCapi('capi.cout'), statut: 'estimé (analyse interne)',
    aide: 'Dès 2027, les cotisations retraite vont sur des comptes individuels. L\'État continue de payer les pensions déjà acquises : c\'est le coût de la bascule, tiré de CapiModel. Une partie des sommes versées sur les comptes est prélevée pour le rembourser : c\'est l\'option suivante, à cocher aussi. Coût net avec elle : environ 11 % du PIB en 2027, 1 % en 2032, à peu près nul de 2043 à 2050, puis un gain. La baisse des cotisations n\'est pas un gain de pouvoir d\'achat : elles vont sur un compte bloqué.' },
  { id: 'capi_prelevements', titre: 'Prélèvements sur les comptes de capitalisation', unite: 'réforme', min: 0, max: 1, step: 1, type: 'recette', signe: 1, groupe: 'prestations',
    rendement: (P) => euros2025('capi.cotisations', P), rendParams: ['capi.cotisations', 'capi.croissance_relative', 'capi.prelevements'], categorie: 'hors_demande', blocs: () => ALL_SECU,
    interrupteur: true, noteAnnuelle: true, defaultRamp: { start: 1, years: 1 }, assiette: profilCapi('capi.prelevements'), exige: 'capitalisation', statut: 'estimé (analyse interne)',
    aide: '30 % des versements, 2,5 % du capital par an, et une part des gains : ils remboursent le coût de la bascule. Sans eux, l\'État porte seul le coût de la bascule. Sans effet si la capitalisation n\'est pas choisie.' },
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
    if (!t.tau0) return P[t.id] // part fixe, sans taux de départ
    const tau0 = clampTau(P[t.tau0] / 100)
    const tau1 = postReformRate(lever, x, P)
    const theta = thetaAtRate(P[t.id], tau0, tau1, t.form)
    // Réaction asymétrique (IS, prélèvement forfaitaire) : une baisse de taux ne fait revenir qu'une fraction `asymBaisse` des bénéfices qu'une
    // hausse équivalente ferait partir (décisions de Patrick des 7 et 25 déc. 2026, voir comp.is.asym_baisse et comp.pfu.asym_baisse).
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

/** Ce que remplace la taxe sur la valeur du sol dans un scénario donné (code 0 : module inactif). */
export const lvtActifs = (code) => (code > 0 ? ['taxe_valeur_sol', ...(LVT_SCENARIO_BY_CODE[code]?.ifi ? [LVT_REMPLACE_IFI] : [])] : [])

/** Vrai si le levier a un réglage valide non nul (mêmes bornes que le moteur : une valeur aberrante ne remplace rien). */
const isActive = (lever, values) => Boolean(lever) && sane(values?.[lever.id], lever.min, lever.max) !== 0

/** Module ou autre levier actif qui remplace déjà l'impôt que règle ce levier (celui-ci est alors sans effet), ou null. */
export const replacedBy = (lever, modulesActifs, values) =>
  [lever.remplacePar ?? []].flat().find((id) => modulesActifs?.includes(id) || isActive(LEVER_BY_ID[id], values)) ?? null
export const isReplaced = (lever, modulesActifs, values) => replacedBy(lever, modulesActifs, values) !== null

/** Réaction progressive (énergie) : une part dès la première année, le reste en ligne droite. */
const partReaction = (P, annees) => {
  const p1 = P['comp.energie.part_an1']
  return Math.min(1, p1 + (1 - p1) * Math.max(0, annees) / Math.max(1, P['comp.energie.annees'] - 1))
}

/**
 * Convertit des valeurs de leviers { id: x } en instruments du moteur.
 * Instrument : { id, source, categorie, aBlocks: {bloc: number[]}, theta: number[] } sur t = 0..nYears (fractions du PIB).
 */
export function leversToInstruments(values, P, nYears, rampOpts, supply = {}) {
  const out = []
  for (const lever of LEVERS) {
    if (isReplaced(lever, supply.modulesActifs, values)) continue // l'impôt n'existe plus
    if (lever.exige && !isActive(LEVER_BY_ID[lever.exige], values)) continue // mesure qui complète une autre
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
    if (lever.theta?.progressif) for (let t = 0; t <= nYears; t++) thetaByYear[t] *= partReaction(P, t - start)
    const assiette = (t) => (lever.assiette ? lever.assiette(P, t) : 1)
    // Part du rendement qui passe dans les prix à la consommation. La hausse de prix est durable : elle ne recule pas avec l'assiette.
    const partPrix = lever.prix === true ? 1 : lever.prix ? P[lever.prix] : 0
    const prix = Array.from({ length: nYears + 1 }, (_, t) => partPrix * total * ramp(t, leverRamp))
    const aBlocks = { centrales: [], securiteSociale: [], locales: [] }
    for (let t = 0; t <= nYears; t++) for (const b of BLOCKS) aBlocks[b].push(total * shares[b] * ramp(t, leverRamp) * assiette(t))
    // x : valeur signée du levier ; start : année (t) d'entrée en vigueur ; sizeByYear : taille de la mesure
    // dans l'unité du levier (sert à l'effet d'offre E5, voir supply.js). Quand `rampInSupplyLag` est vrai et qu'aucun
    // `rampOpts` explicite ne remplace `defaultRamp`, offre.lag.* porte déjà la montée en charge des cohortes :
    // sizeByYear passe à x dès `start` pour ne pas compter la rampe deux fois. Un `rampOpts` explicite reste honoré.
    const useSupplyLagOnly = Boolean(lever.rampInSupplyLag && !rampOpts)
    const sizeByYear = Array.from({ length: nYears + 1 }, (_, t) => (useSupplyLagOnly ? (t >= start ? x : 0) : x * ramp(t, leverRamp) * (lever.assietteSurPib ? assiette(t) : 1)))
    const inst = { id: lever.id, source: 'levier', categorie: lever.categorie, aBlocks, theta: thetaByYear,
      x, start, sizeByYear, ...(partPrix ? { prix } : {}) }
    if (microAtFull) inst.mMicro = microAtFull.mEffective
    out.push(inst)
  }
  return out
}
