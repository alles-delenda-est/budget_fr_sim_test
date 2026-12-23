# THEORY.MD — Simulateur Budget France

*Living document: rewritten as understanding changes, not appended. Last rewrite: 21 Dec 2026.*

## Problem thesis

French public-finance debate mixes static costings ("this measure yields X Md€") with growth claims that are
asserted but rarely quantified on the same footing. The simulator exists to put both on one ledger:
every lever has a static yield, a behavioural leak (θ), a demand effect that fades (E4) and, where the evidence
supports it, a permanent supply effect on the level of GDP (σ, E5). The value of the tool comes from being
honest about which of those numbers are read from official sources and which are estimates.

## Operating theory

**Estimates are used, and labelled by origin (since 20 Dec 2026).** The earlier rule (D2) set σ = 0 unless the
evidence was conclusive. In practice that made the model silently assume that structural reforms, public order
or land taxation have *no* growth effect, which is itself a strong and unsourced claim. The owner's decision
replaces it: each effect is estimated, either from the literature or by our own analysis, is used in the
calculation, and carries one of two statuses:
- « estimé (littérature) »: the value comes from a published study, cited in `source`;
- « estimé (analyse interne) »: we computed or chose the value, and the method is written in `source`.

A lever with no estimate yet in use is « à valider », never « estimé ». The status always describes what the
engine actually does with the number.

**Unemployment should respond by channel, not by one Okun line.** Today E12 lets every GDP effect, supply
included, lower unemployment through Okun's law. That overstates the employment effect of supply reforms that
work through participation (retirement age, migration) or productivity (education, corporate tax, land tax).
The working theory: u(t) = u*(t) − κ·yD(t), with Okun applied to the demand gap only, u* converging from the
observed 8.2 % towards a structural rate (COR long-run assumption 7 %), and shifted only by labour-market
levers (unemployment insurance, Hartz-type packages). Participation levers move employment and the labour
force together, leaving u roughly unchanged.

**Demand effects of transfers are asymmetric.** A pension cut reaches households with a higher propensity to
spend than a pension rise does (liquidity-constrained retirees), so a single multiplier for both directions is
an approximation to revisit.

**Land value tax works as cumulative tiers.** Each tier folds more distorting taxes into the land tax
(core → standard → augmenté), so the growth effect should rise with the tier, and double counting with taxes
already removed must be netted.

## Strategy

Change the meaning of the labels first, then switch the numbers on, one concern at a time, because each σ or
u* change moves headline results and needs the owner's review of the economics, not only the code. The
unemployment model comes before the levers that route through it. Each calculation change ships with a worked
example table (inputs → σ or u → GDP, unemployment, balance in 2030 and 2040) that an economist can check by
hand, and with tests that pin the central values.

## Key discoveries

- `offre.sigma.defaut` was never read by the engine: D2 lived only in documentation and in individual
  zeros. It was retired with the label change.
- `offre.sigma.lvt` exists in the catalogue but the LVT module does not read it; its yS is 0 at the centre.
- The IR supply effect is the only computed σ that carried an « estimé » flag; the other fiscal σ are computed
  from the same labour-supply elasticity and are labelled through their parameters.

## Open questions

- How large is the tax clawback on high pensions (38 % in the catalogue, 32 % in our review, 22–25 % at IPP)?
  A `policyengine-fr` run should settle it before the pension cap is re-enabled.
- Retirement age and unemployment: the transitional "waiting room" effect on seniors is plausible but
  its size (≈ +0.15 pt per year of age, fading) is not yet sourced.
- Education reforms act with very long lags (primary reforms reach the labour market after ~17 years);
  most of their effect falls beyond 2060, so their budget relevance inside the horizon is small even when
  the effect is large.
- Where an estimate is weak (vouchers, tracking, school autonomy), is a lever with a zero centre and a visible
  range more honest than leaving it out?
