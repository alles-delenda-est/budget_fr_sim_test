// Configuration de la version 0.9.

/** Lien vers le canal de commentaires des relecteurs (formulaire, courriel « mailto: », etc.). Vide : le lien est masqué. */
export const COMMENT_URL = ''

/** Seuil d'avertissement sur la dette. Les seuils de restructuration forcée sont des paramètres du moteur (dette.restructuration.*). */
export const WARNING_THRESHOLDS = {
  /**
   * Indicateur hors échantillon de la prime de risque β (décision D-P4) : les études empiriques zone euro/OCDE
   * (Pamies, Carnot et Pătărău 2021 EC DP 141 ; Kirpson et Staehr 2025) estiment β entre ~40 et 180 % du PIB.
   * Au-delà de 180 %, le prolongement linéaire de β relève d'une convention arithmétique, non d'une prévision de marché.
   */
  betaOutOfSampleDebtPct: 180,
}
