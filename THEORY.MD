# THEORY.MD — Simulateur Budget France

*Living document: rewritten as understanding changes, not appended. Last rewrite: 22 Dec 2026, updated 24 Dec 2026 (no-reform path, debt crisis).*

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

**Unemployment responds by channel, not by one Okun line (since 22 Dec 2026).** u = u* + c + Σ Δu* − κ·yD.
The structural rate u* drifts from 7.8 % to 7.0 % by 2040. A transitory gap c follows the Banque de France
forecast and closes by 2032; it is not called "cyclical", because weak policy expectations may explain it as
much as weak demand. Okun applies to demand only. Reforms move u* through named channels: labour-tax wedge,
unemployment insurance, and a temporary waiting effect of the retirement age. Letting every supply effect lower
unemployment was wrong for reforms that work through participation or productivity. Where a lever's GDP and
unemployment effects describe the same people returning to work, both must come from one employment change, or the
two numbers contradict each other (they did, by a factor of about 2.7, for unemployment insurance). Labour taxes and
the retirement age are different: supply and wage bargaining, or work and waiting, are separate channels. The jobs a
labour-tax cut creates through wage bargaining therefore add their own output and benefit savings to the ledger.
With them, our employer-contribution effect matches the Insee/Treasury Mésange model, and so does the CSG effect (0.49 % of GDP
against 0.45 to 0.50 %). The share of the CSG paid by workers belongs where a yield is split, not where one worker's pay is the base.

**Three models, one "France without reform" (since 24 Dec 2026).** A reform is judged against the no-reform path, so
two sites with different paths give different verdicts on the same reform. Until 2028 the reference takes the European
Commission's deficits (5.5, 5.4, 5.7 % of GDP); the 2027 figure already counts draft-budget measures worth about 0.8 % of
GDP, so it is not pure "unchanged policy". After 2028 three things move the balance: ageing, a small drift in other spending, and fuel and gas
taxes that fade as fossil use falls (half a point of GDP by 2050; nearly one if climate targets are met). New debt
costs 4.0 % before the risk margin, not the 4.39 % of the October 2026 market: one month of markets is not a 30-year assumption.
This is the only place where an official forecast is an input and not a comparison.

**Debt does not grow for ever: it ends in a restructuring (since 24 Dec 2026).** Showing 370 % of GDP in 2056 described a world
that cannot exist, because no one would lend. The model now stops at the year when debt passes 250 % of GDP or new debt costs
14.5 %: around 2049 without reform, 2043 if markets panic. What a reform changes is then the date of the crisis, or whether
there is one. The thresholds are chosen, shared with CapiModel, and not estimated; only the slope of 3 basis points comes from studies.

**Demand effects of transfers are asymmetric.** A pension cut reaches households with a higher propensity to
spend than a pension rise does (liquidity-constrained retirees), so a single multiplier for both directions is
an approximation to revisit.

**Land value tax works as cumulative tiers.** Each tier folds more distorting taxes into the land tax
(core → standard → augmenté), so the growth effect should rise with the tier, and double counting with taxes
already removed must be netted.

## Strategy

Change the meaning of the labels first, then switch the numbers on, one concern at a time, because each σ or
u* change moves headline results and needs the owner's review of the economics, not only the code. The
unemployment model came first, because later levers route through it. Each calculation change ships with a worked
example table (inputs → σ or u → GDP, unemployment, balance in 2030 and 2040) that an economist can check by
hand, and with tests that pin the central values.

## Key discoveries

- `offre.sigma.defaut` was never read by the engine: D2 lived only in documentation and in individual
  zeros. It was retired with the label change.
- `offre.sigma.lvt` exists in the catalogue but the LVT module does not read it; its yS is 0 at the centre.
- The IR supply effect is the only computed σ that carried an « estimé » flag; the other fiscal σ are computed
  from the same labour-supply elasticity and are labelled through their parameters.

- Tax clawback on pension cuts: IPP note 129 (administrative pension records) gives 21 % for all pensions, 26 % for
  pensioners above 2 000 €/month and 32 % above 3 000 €. Our own microsimulation runs 10 points higher because its
  synthetic population puts too many high pensions in rich couples. Use IPP until that is recalibrated.

- Income-tax σ was about 28 % too strong: taxable income was treated as gross pay, and a total labour response (0.25)
  was applied where hours matter most. Comparing with an official model exposed it; do so for every fiscal σ.
- No cap on the total unemployment effect (owner's decision): scenarios go beyond past practice, so results outside
  the historical range are expected and should be read as such.

- Two engines that copy each other's numbers by hand drift apart silently. On 24 Dec 2026, `france-2040-sim` agreed with this
  engine on three growth effects out of seven: the job effect of labour taxes had been added here only, and the corporate-tax
  review applied there only. It had also copied this repo's catalogue values for tax avoidance (income tax 11 %) while this
  site used the household simulation (24 %). One shared value, 10 %, replaces both. This repo becomes the source: it exports one generated file
  (`public/data/economic-assumptions.json`) for the others to read, with standard results to compare against.

- One engine rather than two that agree: `france-2040-sim`'s own budget measures are now levers here (25 Dec 2026). What it
  still holds alone: housing, dismissal rules and immigration (energy, AI gains and the switch to funded pensions moved the same day). Once those
  have moved, its packages can be links into this simulator.

- Tax bases do not all follow GDP (25 Dec 2026). Energy, inheritance, wealth and tax-break levers needed bases that shrink
  (fossil fuels) or grow faster (inheritances). For these taxes the evidence is good on revenue before reactions and weak on
  everything after, so the reader picks the strength of reactions rather than being handed one number.

## Open questions

- Fading fuel taxes assume rates follow prices. Frozen in euros, as fuel rates have been, the loss by 2050 is nearer 0.7 than 0.5 point.
  `france-2040-sim` does not count this loss yet, so the two no-reform paths differ by 2.5 points of debt in 2040 until it does.
- The 2 % minimum tax on very large fortunes: 60 % lost to reactions is a placeholder between two camps, not a finding.

- Income tax sits near break-even: a cut recovers about 80 % of its cost, and the sign flips within the range. The
  effect stays above Mésange's because our lever raises marginal rates, not one flat average rate.
- The retirement-age effect on unemployment (+0.15 pt per year of age, peaking after 5 years) has no published
  source for its size or its fading.
- In the reference path, falling unemployment saves no benefits and adds no GDP (growth is exogenous). Only the
  effects of reforms reach the budget.
- Education reforms act with very long lags (primary reforms reach the labour market after ~17 years);
  most of their effect falls beyond 2060, so their budget relevance inside the horizon is small even when
  the effect is large.
- Where an estimate is weak (vouchers, tracking, school autonomy), is a lever with a zero centre and a visible
  range more honest than leaving it out?
