import { memo } from 'react'
import { fmt } from './helpers'
import { InfoPopover } from './InfoPopover'

const pctShare = (v) => (typeof v === 'number' && Number.isFinite(v) ? `${fmt(v, 1)} %` : '—')

function DistBarsTable({ rows, caption, ariaLabel }) {
  return (
    <table className="sb-table sb-stageb-table" aria-label={ariaLabel}>
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className="sb-stageb-col-id">Tranche</th>
          <th scope="col" className="sb-stageb-col-bar">Effet (% NDV)</th>
          <th scope="col" className="sb-num sb-stageb-col-val">€/mén./an</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const halfPct = `${Math.round(r.barPct / 2)}%`
          const cls = r.sign === 'gain' ? 'sb-stageb-gain' : r.sign === 'loss' ? 'sb-stageb-loss' : 'sb-stageb-zero'
          return (
            <tr key={r.id}>
              <th scope="row" className="sb-stageb-col-id">{r.id}</th>
              <td className="sb-stageb-col-bar">
                <div className="sb-stageb-bar-wrap" aria-hidden="true">
                  <div className="sb-stageb-half sb-stageb-half-left">
                    {r.sign === 'loss' && <div className={`sb-stageb-bar ${cls}`} style={{ width: `${Math.round(r.barPct)}%` }} />}
                  </div>
                  <div className="sb-stageb-axis" />
                  <div className="sb-stageb-half sb-stageb-half-right">
                    {r.sign === 'gain' && <div className={`sb-stageb-bar ${cls}`} style={{ width: `${Math.round(r.barPct)}%` }} />}
                  </div>
                </div>
                <span className={`sb-stageb-pct ${cls}`} data-bar-width={halfPct}>
                  {fmt(r.pct_ndv, 2, { signed: true })} %
                </span>
              </td>
              <td className={`sb-num sb-stageb-col-val ${cls}`}>
                {fmt(r.eur_yr, 0, { signed: true })} €
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export const IncidencePanel = memo(function IncidencePanel({ incidence, year }) {
  if (!incidence) return null
  const { hasActivity, isMixedSign, grossPos, grossNeg, totalExAnte, totalExPost, totalGdpPct, pillars, payers, lvtShift, capiNote, benchmarks, stageB } = incidence
  const yr = incidence.year ?? year

  return (
    <section className="sb-section sb-incidence" aria-labelledby="sb-incidence-title">
      <h2 id="sb-incidence-title">
        Composition et incidence statutaire (« Qui paie ? ») <span className="sb-muted">({yr})</span>
      </h2>
      <p className="sb-help">
        Ventilation comptable de premier tour des mesures actives l&apos;année sélectionnée : 100 % du solde ex ante
        (et net APU après θ / reports sociaux) est affecté aux grandes masses budgétaires et aux payeurs statutaires initiaux.{' '}
        <strong>Signe positif (+)</strong> = ponction ou économie qui améliore le solde ;{' '}
        <strong>signe négatif (−)</strong> = baisse de prélèvement ou dépense nouvelle.
      </p>

      {!hasActivity ? (
        <p className="sb-empty">
          Aucune mesure active en {yr} (ou mesure pas encore entrée en vigueur) : l&apos;ajustement vs référence est nul.
        </p>
      ) : (
        <>
          {/* Vue A1 : Macro-composition en 3 piliers */}
          <div className="sb-incid-pillars" role="group" aria-label="Grandes masses de l'ajustement">
            {pillars.map((p) => {
              const toneClass = p.exAnte > 0.05 ? 'sb-incid-pos' : p.exAnte < -0.05 ? 'sb-incid-neg' : 'sb-incid-zero'
              const pre = p.id === 'prestations_sante'
              return (
                <div key={p.id} className="sb-incid-pillar">
                  <div className="sb-incid-pillar-head">
                    <span className="sb-incid-pillar-title">{p.titre}</span>
                    <InfoPopover label={p.titre}>
                      <span className="sb-info-line">{p.description}</span>
                    </InfoPopover>
                  </div>
                  <div className={`sb-incid-pillar-val ${toneClass}`}>
                    {fmt(p.exAnte, 1, { signed: true })} Md€
                    {p.sharePct !== null && <span className="sb-incid-share"> ({pctShare(p.sharePct)})</span>}
                  </div>
                  <div className="sb-incid-bar-track" aria-hidden="true">
                    <div className={`sb-incid-bar-fill ${toneClass}`} style={{ width: `${Math.round(p.barPct)}%` }} />
                  </div>
                  <div className="sb-incid-pillar-sub">
                    Net APU : {fmt(p.exPost, 1, { signed: true })} Md€ · {fmt(p.gdpPct, 2, { signed: true })} % PIB
                    {pre && (Math.abs(p.especesExAnte) > 0.05 || Math.abs(p.santeExAnte) > 0.05) && (
                      <span className="sb-incid-subsplit">
                        dont espèces : {fmt(p.especesExAnte, 1, { signed: true })} Md€ · ONDAM : {fmt(p.santeExAnte, 1, { signed: true })} Md€
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {capiNote && <p className="sb-incid-mixed-note" role="note">{capiNote}</p>}

          {isMixedSign && (
            <p className="sb-incid-mixed-note" role="note">
              <strong>Paquet mixte / bascule fiscale :</strong> mesures de redressement (<strong>{fmt(grossPos, 1, { signed: true })} Md€</strong>)
              et allègements ou moyens nouveaux (<strong>{fmt(grossNeg, 1, { signed: true })} Md€</strong>), soit un effet direct net de{' '}
              <strong>{fmt(totalExAnte, 1, { signed: true })} Md€</strong> ({fmt(totalGdpPct, 2, { signed: true })} % du PIB). Les parts en % sont omises pour éviter toute division par un solde net proche de zéro.
            </p>
          )}

          {/* Vue A2 : Répartition par payeur statutaire initial G1–G5 */}
          <h3 className="sb-incid-subhead">Payeur statutaire initial vs incidence économique (1er tour)</h3>
          <p className="sb-help">
            Distinction entre <em>effort brut ex ante</em> (ponction ou économie légale) et <em>effet net APU</em> (après θ ou reports).
            Les impôts réagissent par érosion d&apos;assiette (qui ne rend pas de pouvoir d&apos;achat au contribuable), alors que les retours sur pensions amortissent partiellement la baisse pour les retraités.
            Exception : une hausse de TVA relève les pensions et prestations indexées. Ce montant va aux retraités et aux allocataires, mais il est retiré ici de la ligne de la TVA (G3), sauf avec l&apos;option d&apos;inflation endogène, qui le compte à part.
          </p>

          <table className="sb-table sb-incid-table">
            <caption className="visually-hidden">Répartition par groupe payeur statutaire en {yr}</caption>
            <thead>
              <tr>
                <th scope="col">Groupe statutaire</th>
                <th scope="col" className="sb-num">Ex ante (Md€)</th>
                <th scope="col" className="sb-num">Net APU (Md€)</th>
              </tr>
            </thead>
            <tbody>
              {payers.map((g) => {
                const zero = Math.abs(g.exAnte) < 0.05 && Math.abs(g.exPost) < 0.05
                const toneClass = g.exAnte > 0.05 ? 'sb-incid-pos' : g.exAnte < -0.05 ? 'sb-incid-neg' : 'sb-incid-zero'
                return (
                  <tr key={g.id} className={zero ? 'sb-incid-row-muted' : undefined}>
                    <th scope="row">
                      <div className="sb-incid-row-title">
                        <span><strong>{g.id}</strong> — {g.titre}</span>
                        <InfoPopover label={`${g.id} — ${g.titre}`}>
                          <span className="sb-info-line">{g.sousTitre}</span>
                          <span className="sb-info-line">{g.note}</span>
                        </InfoPopover>
                      </div>
                      <div className="sb-incid-row-sub">{g.sousTitre}</div>
                      {!zero && (
                        <div className="sb-incid-bar-track sb-incid-bar-inline" aria-hidden="true">
                          <div className={`sb-incid-bar-fill ${toneClass}`} style={{ width: `${Math.round(g.barPct)}%` }} />
                        </div>
                      )}
                    </th>
                    <td className="sb-num">{fmt(g.exAnte, 1, { signed: true })}</td>
                    <td className="sb-num">{fmt(g.exPost, 1, { signed: true })}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total des mesures actives ({fmt(totalGdpPct, 2, { signed: true })} % PIB ex ante)</th>
                <td className="sb-num">{fmt(totalExAnte, 1, { signed: true })}</td>
                <td className="sb-num">{fmt(totalExPost, 1, { signed: true })}</td>
              </tr>
            </tfoot>
          </table>

          {lvtShift && (
            <div className="sb-incid-lvt-box" role="note">
              <strong>Module foncier ({lvtShift.scenarioLabel}) — bascule sectorielle brute :</strong>{' '}
              assiette foncière répartie à {fmt(lvtShift.householdsSharePct, 1)} % ménages /{' '}
              <strong>{fmt(lvtShift.companiesSharePct, 1)} % sociétés</strong> (Insee 2025).
              {Math.abs(lvtShift.companyShiftMd) > 0.05
                ? ` Déplacement brut de prélèvement des ménages (G3) vers le foncier des sociétés (G4) : +${fmt(lvtShift.companyShiftMd, 2)} Md€ 2025/an (en plus de la perte nette de capitalisation foncière en ${yr} de ${fmt(lvtShift.netCapiLossMd, 1, { signed: true })} Md€).`
                : ' En S1, échange interne aux impôts fonciers et DMTO (bascule brute ménages ↔ sociétés nulle au total).'}
            </div>
          )}

          {/* Vue B : Microsimulation ménages par déciles & Pareto (Stage B, policyengine-fr) */}
          {stageB?.hasHouseholdMeasures && stageB.deciles?.length === 10 && (
            <div className="sb-stageb-box">
              <h3 className="sb-incid-subhead">
                Incidence microsimulée sur les ménages (<code>policyengine-fr</code>)
              </h3>
              <p className="sb-stageb-banner" role="note">
                <strong>Périmètre couvert par la microsimulation ménages : {fmt(stageB.coveragePct, 0)} %</strong> de l&apos;ajustement actif
                {stageB.uncoveredLevers?.length > 0 && (
                  <> (mesures hors champ ménages direct — {stageB.uncoveredLevers.join(', ')} — restant en ventilation statutaire A ci-dessus)</>
                )}
                . Modèle calibré 2025 (1 180 tranches Pareto),{' '}
                {stageB.unmodeledClawbacks?.length > 0
                  ? `hors amortisseur ${stageB.unmodeledClawbacks.join(', ').toUpperCase()} (non statutaire).`
                  : 'noyau statutaire complet incluant ASPA et APL.'}
              </p>

              {stageB.nonAdditivityWarning && (
                <p className="sb-stageb-warn" role="note">{stageB.nonAdditivityWarning}</p>
              )}

              <div className="sb-stageb-grid">
                <div>
                  <h4 className="sb-stageb-sub">Déciles de niveau de vie (D1–D10)</h4>
                  <DistBarsTable
                    rows={stageB.deciles}
                    caption="Effet microsimulé sur le revenu disponible après TVA par décile de niveau de vie"
                    ariaLabel="Effet par décile D1 à D10"
                  />
                </div>
                {stageB.paretoTail?.length > 0 && (
                  <div>
                    <h4 className="sb-stageb-sub">Haut de distribution (sous-tranches Pareto emboîtées)</h4>
                    <DistBarsTable
                      rows={stageB.paretoTail}
                      caption="Effet microsimulé sur le haut de distribution Pareto (Top 1% à Top 0,001%)"
                      ariaLabel="Effet sur le haut de distribution Pareto"
                    />
                  </div>
                )}
              </div>

              {(stageB.inequalityDelta || stageB.behavioral) && (
                <div className="sb-stageb-metrics">
                  {stageB.inequalityDelta && (
                    <span>
                      <strong>Inégalités (2025) :</strong> Δ Gini {fmt(stageB.inequalityDelta.gini_delta, 4, { signed: true })} · Δ Pauvreté 60 %{' '}
                      {fmt(stageB.inequalityDelta.poverty_pp_delta, 2, { signed: true })} pt · Δ D9/D1 {fmt(stageB.inequalityDelta.d9_d1_delta, 3, { signed: true })}
                    </span>
                  )}
                  {stageB.behavioral && (
                    <span>
                      <strong>Paramètres comportementaux (central) :</strong> MPC effective m = {fmt(stageB.behavioral.mEffective, 3)} · θ_ETI ={' '}
                      {fmt(stageB.behavioral.thetaEti, 3)} · θ_émigration = {fmt(stageB.behavioral.thetaEmig, 4)}
                      {stageB.coveredLevers?.some((l) => l.id === 'ir') &&
                        ' (pour l\'impôt sur le revenu, le budget n\'utilise pas ces deux valeurs : il retient la part d\'évitement des hypothèses)'}
                    </span>
                  )}
                </div>
              )}

              {stageB.casTypes?.length > 0 && (
                <details className="sb-module-details">
                  <summary>Cas-types représentatifs (8 profils <code>policyengine-fr</code>, €/ménage/an)</summary>
                  <div className="sb-table-wrap">
                    <table className="sb-table sb-stageb-castypes">
                      <caption className="visually-hidden">Impact annuel en euros sur 8 cas-types</caption>
                      <thead>
                        <tr>
                          <th scope="col">Profil</th>
                          <th scope="col" className="sb-num">NDV base</th>
                          <th scope="col" className="sb-num">IR +10 %</th>
                          <th scope="col" className="sb-num">CSG +1 pt</th>
                          <th scope="col" className="sb-num">Pensions −1 %</th>
                          <th scope="col" className="sb-num">ARE −10 %</th>
                          <th scope="col" className="sb-num">LVT S3+IFI</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stageB.casTypes.map((c) => (
                          <tr key={c.id}>
                            <th scope="row">
                              <span>{c.label}</span>
                              <span className="sb-incid-row-sub">{c.subtitle}</span>
                            </th>
                            <td className="sb-num">{fmt(c.baseline_ndv_eur, 0)} €</td>
                            <td className="sb-num">{fmt(c.reform_deltas_eur.ir_plus_10pct, 0, { signed: true })}</td>
                            <td className="sb-num">{fmt(c.reform_deltas_eur.csg_plus_1pp, 0, { signed: true })}</td>
                            <td className="sb-num">{fmt(c.reform_deltas_eur.pension_minus_1pct, 0, { signed: true })}</td>
                            <td className="sb-num">{fmt(c.reform_deltas_eur.are_minus_10pct, 0, { signed: true })}</td>
                            <td className="sb-num">{fmt(c.reform_deltas_eur.lvt_s3_ifi, 0, { signed: true })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Vue A3 : Ordres de grandeur moyens & métadonnées */}
          <details className="sb-module-details">
            <summary>Ordres de grandeur moyens (dénominateurs sourcés) et traçabilité microsimulation</summary>
            {benchmarks.length > 0 && (
              <ul className="sb-incid-bench-list">
                {benchmarks.map((b) => (
                  <li key={b.id}>
                    <strong>{b.label} :</strong> {fmt(b.valueEur, 0, { signed: true })} {b.unit}
                    {Number.isFinite(b.secondaryEur) && ` (${fmt(b.secondaryEur, 0, { signed: true })} €/foyer déclaré/an)`}
                    <span className="sb-incid-bench-caveat"> — {b.caveat}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="sb-help">
              {stageB?.provenance
                ? `Instantané statique vendu policyengine-fr (${stageB.provenance.commitShort}, au ${stageB.provenance.asOf}, SHA-256 ${stageB.provenance.sha256Short}).`
                : 'Instantané de microsimulation ménages (policyengine-fr) chargé.'}
            </p>
          </details>
        </>
      )}
    </section>
  )
})

export default IncidencePanel
