# Revue des sources : chômage structurel et effets des réformes (déc. 2026)

> Rapport de recherche (en anglais) rédigé par un agent Claude le 20 déc. 2026, reproduit tel quel ci-dessous. Les valeurs **retenues par Patrick** les 21 et 22 déc. 2026 figurent dans `docs/model-note.md` (E12) et priment sur les propositions du rapport : départ à 7,8 % en 2025 (et non 8,2 %), écart transitoire refermé en 2032, assurance chômage exprimée en % de la dépense. Le §4, point 1, dit les emplois des cotisations « already inside σ » : ce n'est pas le cas de notre σ, tiré d'une élasticité d'offre de travail (recoupement Mésange dans E12).

---

# R6 — Reference and structural unemployment for France, and how reforms shift it

*Research date: 20 Dec 2026. Language: English, with verbatim French quotes. All rates are ILO unemployment rates (% of labour force) unless stated.*

**Verification legend**
- **[V]** = number/quote read in the text of the primary document, downloaded and text-extracted in this session.
- **[V-sec]** = seen only through a search-engine summary, a fetch-tool summary, or a document quoting another source. Treat as unverified.
- **NON TROUVÉ / non vérifié** = could not be retrieved or confirmed (reason given).
- **estimé (littérature)** = taken directly from a published estimate. **estimé (analyse interne)** = our own calculation from published inputs (arithmetic shown).

---

## 1. Summary

1. **Current rate:** 8.2 % in Q3 2026 (Insee, 10 Nov 2026) [V], +0.4 pt on a year, ±0.3 pt sampling precision. Forecasts for the cyclical hump disagree strongly: Banque de France (18 Dec 2026) peak 8.4 % in 2027 then 8.0 % in 2029 [V]; European Commission (17 Nov 2026) 9.2 % in 2027 and 9.8 % in 2028 [V]. The gap is mostly the labour-force channel (pension reform) plus a weaker EC employment path.
2. **Structural rate:** estimates cluster at ~7–7.8 %. COR June 2026: 7.0 % from 2040 (a convention; 5 % and 10 % variants) [V]. Banque de France: ≈ 7.8 % in 2025 and falling ≈ 0.13 pt/yr over 2015–25 (level read from chart labels, not from the text) [V + inference]. European Commission NAWRU "around 7 %" and IMF "below 7 %" [V-sec: via Trésor-Éco n° 404, which I could not open]. OECD NAIRU and DG Trésor own estimate: NON TROUVÉ.
3. **Proposal (estimé, analyse interne):** structural rate **low 6.0 % / central 7.0 % / high 7.8 %**; central path = linear convergence from 8.2 % (2026) to 7.0 % in **2040** (−0.086 pt/yr), which reproduces the BdF figure of ≈ 8.0 % in 2029 and the COR 2040 target. Fast 2034, slow 2046.
4. **Reform effects on the structural rate (pts of unemployment):** UI tightening ≈ **−0.10 pt per month of maximum benefit duration cut** (BdF: 2023 reform −0.4 pt for −4 months; 2021 reform −0.2 pt); Hartz-type activation −0.1 to −1.2 pt (model-based, weak transfer to France); employment protection: no significant effect found (central 0); employer social-contribution cut ≈ **−0.6 pt per 1 % of GDP** (range −0.3 to −1.2) after ~10 years.
5. **Retirement age works mainly through participation, and *raises* measured unemployment**, at least temporarily: +1 year of legal age ≈ +160–250 k employment at 10 years (COR) but also more unemployed seniors. My conversion: **+0.15 pt of the unemployment rate per year of legal age (range +0.06 to +0.27)**, low confidence. Okun applied to the resulting GDP gain would give the *wrong sign*.
6. **Okun:** French estimates cluster at −0.31 to −0.37 (Creel & Kaiser −0.31; Insee −0.34; Ball–Leigh–Loungani −0.367 [V]); meta-analysis 95 % interval −0.40 to −0.12 [V]. The model's central 0.4 is at the upper edge: propose **0.30 / 0.35 / 0.45**.
7. **Okun should apply only to demand-driven gaps** (yD). Supply effects need an explicit u-channel (Δu per lever), with a very different implied ratio (≈ 1–1.5 pt per 1 % GDP for labour-cost shocks; ≈ 0 for productivity; negative sign for retirement age).
8. **Not verified:** IMF WEO Oct 2026, OECD EO 120, OFCE autumn 2026, DG Trésor/PLF 2027 unemployment path, HCFP opinion 2026-7, AMECO NAWRU series, Trésor-Éco n° 404, BdF Eco Notepad 455 chart, Krause–Uhlig numeric result (details in §5).

---

## 2. Proposed parameters

### 2.1 Reference and structural unemployment (replaces constant u_ref = 8.2 %)

| Parameter | Low | Central | High | Unit | Label | Confidence |
|---|---|---|---|---|---|---|
| Structural rate u_S (before new reforms) | **6.0** | **7.0** | **7.8** | % of labour force | estimé (analyse interne) | medium (central); low (tails) |
| Year u_S is reached (full convergence) | 2034 | **2040** | 2046 | calendar year | estimé (analyse interne) | low |
| Implied speed from 8.2 % to the **central** u_S = 7.0 % | −0.15 (1.2 ÷ 8 yrs) | **−0.086** (1.2 ÷ 14 yrs) | −0.06 (1.2 ÷ 20 yrs) | pt/yr, linear | arithmetic below | — |

**Arithmetic and reasoning**
- *Central 7.0 %.* (i) COR June 2026 reference: 7.0 % reached in 2040 [V]. (ii) EC NAWRU "around 7 %" [V-sec]. (iii) IMF "below 7 %" [V-sec]. (iv) BdF: ≈ 7.8 % in 2025 (see below) with a decline of ≈ 0.13 pt/yr (1.3 ÷ 10) that "pourrait se prolonger" [V]; 7.8 − 0.13 × 6 ≈ 7.0 in ~2031–32, so 7.0 by 2040 is not aggressive. Using the COR value also keeps the simulator's pension drift (COR June 2026) and its unemployment assumption mutually consistent.
- *High 7.8 %.* No further structural decline: the BdF 2025 level (inferred). Consistent with hysteresis after a 2026–29 weak patch and with the participation-raising effect of the full-employment law (see §4).
- *Low 6.0 %.* Continue the 2015–25 structural pace (−0.13 pt/yr) from 7.8 % for ~14 more years: 7.8 − 0.13 × 14 ≈ 6.0. It is also between the COR 5 % variant (aspirational; I could not verify the official full-employment target value) and 7 %.
- *Convergence speed (central).* Linear 8.2 % (Q3 2026) → 7.0 % over 14 years (2026→2040): 1.2 ÷ 14 = −0.086 pt/yr. **Check vs BdF Dec 2026:** 8.2 − 3 × 0.086 = 7.94 ≈ 8.0 % in 2029 ✔. **Check vs COR:** 7.0 % in 2040 ✔ (the 2025 COR report reached it in 2032, the 2026 report delays it to 2040 [V]). Exponential alternative: u(t) = u_S + (8.2 − u_S) e^(−t/τ) with τ ≈ 9 yr gives 7.3 % at t = 14, so linear fits the two anchors better.
- ***Do not fold the 2027 hump into u_ref.*** 8.4 % (BdF) or 9.2–9.8 % (EC) is demand/transition-driven. Treat it as a cyclical (baseline) component or let Okun act on the demand gap; the structural path should be smooth.
- *BdF level inference.* The BdF Bulletin 264 chart carries two end labels at 2025, "7,8" and "7,7"; the text says observed 2025 = 7.7 %, so I read the structural rate as 7.8 %. **This is inferred from chart labels — please check the chart.**

### 2.2 Reform effects on the structural rate (Δu in points; negative = lower unemployment)

| # | Lever / unit | Low | Central | High | L (yrs) | t0 (yrs) | Label | Confidence |
|---|---|---|---|---|---|---|---|---|
| R1 | **UI tightening**: per **−1 month** of maximum potential benefit duration | −0.05 | **−0.10** | −0.15 | 4 | 1 | estimé (littérature) for central (BdF); low/high analyse interne | low–medium |
| R2 | **Activation / benefit cut of Hartz-IV scale** (package, incremental to 2021/2023 reforms) | −0.1 | **−0.5** (judgement) | −1.2 | 5 | 1 | littérature for ends (Launov–Wälde; Krebs–Scheffel); central = judgement | low |
| R3 | **Employment protection** (EPL) | 0 | **0** | 0 | — | — | littérature (no significant effect) | medium for "no aggregate effect" |
| R4 | **Employer social-contribution cut**: per **1 % of GDP** | −0.3 | **−0.6** | −1.2 | 10 | 0 | estimé (analyse interne) from Mésange/COR/Bassanini–Duval | medium–low |
| R5 | **Legal retirement age**: per **+1 year** (see 2.3) | +0.06 | **+0.15** | +0.27 | build-up ~5; fade NON TROUVÉ | 0 | estimé (analyse interne) | low |

**R1 derivation.** BdF Bulletin 264/1 (May–June 2026): the 2023 UI reform lowered the maximum compensation duration by ≈ 25 %, "la durée maximale moyenne d'indemnisation a reculé de 4 mois (passant d'environ 20 à 16 mois)" (Unédic 2025b); BdF, using Le Barbanchon (2016), puts the structural effect at "−0,4 point, correspondant à une hausse de 0,3 point du taux d'emploi" [V]. So −0.4 ÷ 4 months = **−0.10 pt per month**. Low −0.05 = half (BdF says estimates are *ex ante*, based on "hypothèses plausibles" with "incertitude"; the Dares committee and Unédic provide **no** macro estimate). High −0.15 = the BdF total for both reforms (−0.6 pt) attributed to the 4-month cut. The 2021 reform (SJR formula, stricter eligibility) is a separate −0.2 pt (BdF, assumption: short-contract share converges to the European average) [V]. L = 4–5 years: Krause–Uhlig find the transition "concluding after about three years" [V abstract]; t0 = 1 for implementation.
*Do not re-apply the 2021/2023 reforms*: they are already inside the baseline u_S (BdF table: UI 2021/2023 −0.6 pt of the −1.3 pt fall to 2025).

**R2 derivation.** Published model-based effects of Hartz IV on the *German long-run unemployment rate*: Krebs & Scheffel −1.2 pt [V]; Launov & Wälde "less than 0.1 percentage points" [V]; Krause & Uhlig "a large reduction in unemployment and its duration" but **no number in the abstract (NON TROUVÉ)**. Cross-check: Bassanini & Duval, 10-pp cut in benefit generosity → −1.2 pt [V]. Central −0.5 is *judgement*, not literature: ≈ 40 % of the Krebs–Scheffel value because France has already tightened (2019–23) and because the 0.1 vs 1.2 spread shows model dependence. German transfers poorly: unemployment was ≈ 11 % in 2005 and Hartz IV cut benefits for long-term unemployed specifically.

**R3.** Bassanini & Duval: "no significant impact of employment protection legislation (EPL) on aggregate unemployment is found" [V]; EPL "negative effects on youth entry" is a composition/turnover effect, not an aggregate-rate effect. The BdF 2017–18 "pro-emploi" package (−0.4 pt) bundles the 2017 ordonnances (decentralised bargaining, via bargaining power), reinforced job-search checks and vocational-training reform; the EPL component cannot be isolated (NON TROUVÉ).

**R4 derivation (conversion to "per 1 % of GDP").** Inputs (all [V], from Cour des comptes April 2025 §Mésange, and COR June 2026):
- Mésange (DG Trésor/Insee): +1 pt of employer contributions = €7 bn = 0.23 % of GDP → employment −57 000 after 2 years and **−87 000 after 10 years, unemployment +0.3 pt, GDP −0.3 %**. Per 1 % GDP: 0.3 ÷ 0.23 = **1.3 pt**.
- OFCE e-mod.fr (same source): 1 pt → GDP −0.15 %, employment −30 000 after 10 yrs. Scaling Mésange's 0.3 pt by 30 ÷ 87 ≈ 0.10 pt per 0.23 % GDP → **0.45 pt per 1 % GDP**.
- COR June 2026 (DG Trésor/I-MIP/OFCE): €6 bn employer contribution → employment −20 to −75 k at 10 yrs. €6 bn ≈ 0.2 % GDP; −20…−75 k ÷ labour force 32.1 M = 0.06–0.23 pt → per 1 % GDP: **0.3–1.15 pt**.
- Bassanini–Duval: 2.8 pt per 10 pp of the tax wedge [V]. If compensation of employees ≈ 55 % of GDP (**assumption, not verified**), 1 % of GDP = 1.8 pp of labour cost → 1.8 × 0.28 ≈ **0.5 pt**.
- Hence low 0.3, central 0.6 (centre of 0.45–1.3 and the BD cross-check), high 1.2. Signs are symmetric for cuts (−). L = 10 (Mésange: ≈ 65 % of the 10-year employment effect is already there after 2 years: 57 ÷ 87).

**Consistency link with σ (avoid double counting).** A change Δu with fixed labour force implies employment ΔE/E ≈ −Δu ÷ (1 − u) (u = 0.07 → ×1.075). With a labour share ≈ 0.6–0.67 the GDP gain through this channel is ≈ 0.65–0.7 × ΔE/E in the short run (capital fixed) and up to ≈ 1.0 × ΔE/E in the long run (capital adjusts). E.g. R4 central −0.6 pt ⇒ ΔE/E ≈ +0.65 % ⇒ GDP +0.4–0.65 %. The simulator's σ for cotisations should be of that order; if it is, **u must not additionally be moved by Okun on yS**.

### 2.3 Retirement age: participation vs unemployment (R5)

**Qualitative finding [V]:** every study finds employment rises; most find unemployment/benefit take-up of seniors also rises; "salle d'attente" effect is real but fades. Cour des comptes (Apr. 2025): « Hormis pour les réformes autrichiennes des pré-retraites […], la probabilité d'être en emploi est davantage augmentée que celle d'être au chômage » but reforms « peuvent entraîner une augmentation sensible de la probabilité d'être en invalidité ou en inactivité ». COR June 2026: « Le relèvement d'un an de l'âge d'ouverture des droits induirait temporairement une augmentation du chômage – d'ampleur variable selon les modèles […]. Ces effets s'estompent toutefois à plus long terme ».

**Micro estimates (probability of being in each state around the new age, pts) — France, 60→62 [V, Cour des comptes Table 6 citing Rabaté & Rochut 2020]:** retirement −48; employment +21; unemployment +13; other (sick/disability/inactive) +14. IPP Rapport 61 (Nov 2025): employment +20–25 pts and indemnified unemployment +12–15 pts between 60 and 62 [V]. Insee DT 2026-19 (age of full-rate 65→66): employment ≈ +1, unemployment +3, inactivity +4 pts [V]. Rabaté–Rochut: ≈ one fifth of the spending cut is offset by other schemes [V abstract].

**Conversion to aggregate unemployment rate (estimé, analyse interne).**
- Population per single age 55–64: 8.5 M ÷ 10 ≈ 0.85 M (Cour des comptes, 2023) [V]. Labour force = 2.63 M ÷ 0.082 = 32.1 M.
- A 2-year rise (60→62) acts on two cohorts (ages 60, 61): 1.7 M people. ΔU = 0.13 × 1.7 M = 0.22 M; ΔE = 0.21 × 1.7 M = 0.36 M; ΔLF = ΔU + ΔE = 0.58 M.
- New rate = (2.63 + 0.22) ÷ (32.07 + 0.58) = 8.73 % vs 8.20 % ⇒ **+0.53 pt per +2 years, i.e. +0.27 pt per +1 year** (upper bound: it treats administrative "unemployed" as ILO unemployed).
- Cross-check on employment: 0.21 × 1.7 M ÷ 2 = +0.18 M per year, consistent with COR 2026: "+1 an de l'AOD ⇒ emploi +160 à +250 milliers" at 10 years [V].
- ILO adjustment: the administrative (benefit-based) unemployed overstate ILO unemployed (search and availability criteria). Total ILO unemployed aged 55–64 are only ≈ 300 000 (Cour des comptes) [V], so +0.22 M cannot all be ILO unemployed. I assume 50 % (**no source; owner to challenge**) ⇒ central ≈ +0.15 pt. Low +0.06 (≈ 20–25 % ILO share), high +0.27 (100 %).
- Denominator effect alone: ΔLF ≈ +1.8 % of the labour force, with ΔU/ΔLF = 38 % (> 8.2 %), so u rises even under a very low share.
- Duration: COR and the Cour des comptes (entry into unemployment shifts later, "effet horizon") say it fades; **no published fade rate (NON TROUVÉ)**. BdF Bulletin 264 fn. 7: « Ce mécanisme accroît mécaniquement le nombre de chômeurs seniors, en prolongeant les situations de chômage jusqu'à la nouvelle date de départ à la retraite » [V].
- Consistency: the Dec 2026 forecasts embed this: Insee Sept 2026: « la population active freinerait […] à la suspension de la réforme des retraites de 2023 » [V]; BdF Dec 2026 revises up the labour force for reform effects "plus importants qu'estimé précédemment" [V]; EC raises u in 2028 on "the assumed reinstatement of the 2023 pension reform" [V].

### 2.4 Okun coefficient κ (points of unemployment per 1 % of output gap)

| | Low | Central | High | Label | Confidence |
|---|---|---|---|---|---|
| κ | **0.30** | **0.35** | **0.45** | estimé (littérature) low/central; high = judgement | medium |

Literature range for France [V]: Creel & Kaiser (OFCE WP 27/2025): −0.31 (sum of lags, OLS on Δu); Insee Références (2025), 1998–2019, Δu = 0.362 − 0.340 g: slope −0.340 (R² 41.9 %); Ball–Leigh–Loungani (IMF WP 13/10), gap/levels equation, 1980–2011: −0.367 (s.e. 0.044); Tavera–Perman–Stephan meta-analysis (522 estimates, all countries): "vrai" coefficient 95 % interval −0.40 to −0.12. The current high of 0.5 has no verified French support: the only lead is quarterly −0.53 in a 2011 DG Trésor working paper [V-sec, not opened]. Verne (2025, Review of Economic Analysis, 1975–2024): a threshold unemployment rate of 7.93 % below which an "inverted Okun's law" emerges — single paper, [V abstract only], so flag but do not use. Note Insee's intercept 0.362 / 0.340 ≈ 1.06 % growth is the break-even growth with no change in unemployment (labour-force growth + productivity), which is a baseline concept, not a κ concern.

---

## 3. Evidence table

### 3.A Current rate and projections (Part 1)

| Source | Finding | Verbatim quote | URL | Relevance to France |
|---|---|---|---|---|
| Insee, *Informations Rapides* n° 270, 10 Nov 2026 [V] | Q3 2026 ILO rate 8.2 % (Q2 8.3 %; +0.4 pt y/y); 2.63 M unemployed; long-term 2.1 %; halo 4.3 %; ±0.3 pt | « Le taux de chômage est quasi stable (-0,1 point) au troisième trimestre 2026, à 8,2 %. » | https://www.insee.fr/fr/statistiques/9118603 | Official current rate; precision band ±0.3. |
| Same, §loi pour le plein emploi [V] | RSA beneficiaries contribute +0.29 pt of the +0.84 pt cumulative rise in u since Q4 2024; activity rate of 15–64 +0.75 pt | « Les bénéficiaires du RSA contribuent pour +0,3 point à la hausse cumulée sur sept trimestres du taux de chômage (+0,8 point) » | same PDF | Part of the 2025–26 rise is participation/measurement, not job loss. |
| IMF, 2026 Art. IV staff report [V-sec] | Full Employment Act raised u by ≈ 0.2 pt; u 8.2/8.0/7.8 % for 2026–28 | « unemployment by about 0.2 percentage points since implementation » (fetch-tool excerpt) | https://www.imf.org/-/media/files/publications/cr/2026/english/1fraea2026001.pdf.md | Corroborates law effect; older vintage. |
| Banque de France, *Projections macroéconomiques*, Dec 2026 (18 Dec) [V] | Peak 8.4 % in 2027; 8.0 % in 2029; 2027 revised +0.1, 2028 +0.3 vs Sept; GDP 0.2/0.5/1.0/1.2 % (2026–29) | « Le taux de chômage atteindrait un pic à 8,4 % en 2027, avant de diminuer progressivement à 8,0 % en 2029 » | https://www.banque-france.fr/system/files/2026-12/Projections-macroeconomiques_Decembre-2026.pdf (needs a browser User-Agent) | Central independent path 2026–29; labour force revised up. |
| European Commission, Autumn 2026 forecast, France (17 Nov 2026) [V] | u 8.4 % (2026), 9.2 % (2027), 9.8 % (2028); GDP 0.4/0.6/1.4 % | « The unemployment rate is set to increase from 8.4% in 2026 to 9.2% in 2027 and 9.8% in 2028. » ; labour force "following the assumed reinstatement of the 2023 pension reform" | https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages/france/economic-forecast-france_en | High outlier; pension-reform assumption differs. |
| Insee, *Note de conjoncture*, Sept 2026 [V] | End-2026 u 8.6 % (now above outturn); pension-reform suspension lowers labour force | « le taux de chômage continuerait d'augmenter, à 8,6 % de la population active en fin d'année » | https://www.insee.fr/fr/statistiques/fichier/9050745/ndc-sept-2026-corpsdetexte.pdf | Shows forecast error ±0.4 within a quarter. |
| Senate, rapport n° 156 (2026-27) on PLF 2027 [V] | France–euro-area gap "quasiment deux points"; 2023 reform restores duration if u > 9 % | « l'écart entre notre taux de chômage et celui de la zone euro n'a jamais été aussi élevé » (Rexecode, quoted) | https://www.senat.fr/rap/l26-156-1/l26-156-1_mono.html | Context; the 9 % trigger of the contracyclical UI rule matters for u-paths > 9 % (EC). |
| HCFP avis n° 2026-5 (1 Oct 2026) [V: downloaded; no unemployment path found in the text] | Government growth 1.0 % for 2027 | — | https://www.hcfp.fr/sites/default/files/2026-10/Avis%20HCFP%202026-5%20-%20PLF-PLFSS%202027.pdf | Government path not usable; opinion 2026-7 (17 Dec) not opened. |
| IMF WEO Oct 2026; OECD EO 120; OFCE autumn 2026; DG Trésor; PLF/RESF 2027 u-path; HCFP 2026-7 | **NON TROUVÉ / non vérifié** (IMF/OECD servers returned 429/403; Trésor site unreachable; OFCE autumn vintage not located; search summaries only) | — | — | — |

### 3.B Structural unemployment (Part 2)

| Source | Finding | Verbatim quote | URL | Relevance |
|---|---|---|---|---|
| Devulder & Palladino, *Bulletin de la Banque de France* 264/1, May–June 2026 [V] | Structural u −1.3 pt 2015–25; > 80 % (1.1 pt) from reforms; structural ≈ 7.8 % in 2025 [chart labels, inferred] | « le taux de chômage structurel aurait, d'après nos estimations, baissé d'environ 1,3 point de pourcentage, dont plus de 80 % seraient attribuables aux réformes structurelles » | https://www.banque-france.fr/system/files/2026-05/BDF264-1_Ch%C3%B4mage-structurel_web.pdf | Best French structural estimate and reform decomposition. |
| Same: caveat [V] | Additivity not guaranteed | « l'additivité des effets trouvés doit donc être considérée avec précaution » | same | Use effects as a menu, not a sum. |
| COR, *Rapport annuel* June 2026 [V] | Reference u 7.0 % from 2040 (2032 in 2025 report); variants 5 % and 10 % | « Le COR a décidé de conserver une cible de taux de chômage de 7 % à partir de 2040 pour le scénario de référence. Le taux de chômage n'est pas passé en dessous de 7 % depuis 1982 en France. » | https://www.cor-retraites.fr/sites/default/files/2026-07/RA_2026_def.pdf ; https://www.cor-retraites.fr/sites/default/files/2026-06/RA_Part2_Chap5.pdf | Convention aligned with the simulator's pension drift. |
| Same, sensitivity [V] | u 10 %: pension spending/GDP +0.4 pt; u 5 %: −0.3 pt | « avec un taux de chômage à 5 %, cette part serait plus faible de - 0,3 point » | RA_Part2_Chap5.pdf | Stakes of u_S for pension-related balances. |
| Trésor-Éco n° 404 (24 Sep 2026), as seen via search summary [V-sec] | EC NAWRU "around 7 %"; IMF: reforms "could bring structural unemployment below 7 %" | (not read; site unreachable) | https://www.tresor.economie.gouv.fr/Articles/2026/09/24/marche-du-travail-quelles-marges-pour-retrouver-le-chemin-du-plein-emploi | Unverified; confirm in the PDF. |
| BdF Eco Notepad 455 (8 Jul 2026) [V text; chart not read] | Chart 3 compares structural-rate estimates (Insee, EC AMECO May 2026, BdF) | « The decrease in the structural unemployment rate, which began as early as 2015 […] is deemed insufficient to offset this effect of the ageing » | https://www.banque-france.fr/system/files/2026-07/Billet_455_VE.pdf | Chart values are an image; check them directly. |

### 3.C Reform effects (Part 3)

| Source | Finding | Verbatim quote | URL | Relevance |
|---|---|---|---|---|
| BdF 264/1 [V] | 2021 UI reform −0.2 pt (+0.1 employment rate); 2023 reform −0.4 pt (+0.3); package 2017–18 −0.4; apprenticeship −0.1 | « l'effet de la réforme de 2023 sur le taux de chômage structurel est estimé à – 0,4 point, correspondant à une hausse de 0,3 point du taux d'emploi » | BdF URL above | Core French quantification (ex ante, model-based). |
| Dares, *Rapport du comité d'évaluation de la réforme de l'assurance chômage 2019-2021*, Apr 2025 [V] | SJR reform raises return-to-work rate by 12 %; **no macro estimate** | « ce rapport ne renseigne pas sur les effets macroéconomiques de la réforme […] il ne fournit pas d'estimation sur l'impact de la réforme sur le niveau total d'emploi et de chômage » | https://www.vie-publique.fr/files/rapport/pdf/298088.pdf | Micro evidence real; macro Δu not measured. |
| Unédic, *Principaux enseignements*, Mar 2025 [V] | Same caveat | « Des travaux supplémentaires seront utiles pour mesurer l'impact de ces deux mesures sur le volume total d'emploi dans l'économie. » | https://unedic.org/storage/uploads/2025/04/03/Synthese-Principaux-enseignements-de-l-evaluation_uid_67ee965e4dfb9.pdf | Same. |
| Le Barbanchon, *Labour Economics* 42 (2016) [V abstract] | France: benefit duration 7→15 months raises unemployment duration "large" | « evaluate the impact of a large increase in potential benefit duration from 7 to 15months » / « large positive effects on unemployment and non-employment duration » | https://econpapers.repec.org/RePEc:eee:labeco:v:42:y:2016:i:c:p:16-29 | French causal elasticity behind BdF's 2023 number. The "−28 % exit rate" figure is [V-sec]. |
| Bassanini & Duval, OECD (2006), "Employment patterns in OECD countries" [V] | 10-pp tax-wedge cut −2.8 pt u; 10-pp lower benefits −1.2 pt; no significant EPL effect | « a 10 percentage point reduction in the tax wedge, a 10 percentage point reduction of unemployment benefits […] would be associated with a drop in the unemployment rate by about 2.8, 1.2 and 0.7 percentage points » | https://www.bankofcanada.ca/wp-content/uploads/2010/08/bassanini.pdf (Bank of Canada copy of OECD WP 486) | Cross-country; contested coefficient size (G. Cette comment, not read). The 2009 follow-up (Oxford Rev. Econ. Policy) not retrieved. |
| Krebs & Scheffel (2012 conference version, IMF Polak conf.) [V] | Hartz IV cut long-run German u by 1.2 pt | « we find that the reform has reduced the German long-run unemployment rate by 1.2 percentage points » | https://IMF.org/external/np/res/seminars/2012/arc/pdf/krebs.pdf | Upper end; another version reported ≈ 1.4 [V-sec]. |
| Launov & Wälde, *Int. Economic Review* 54(4), 2013 [V abstract] | Hartz IV effect < 0.1 pt | « The reform reduced unemployment by less than 0.1 percentage points. » | https://ideas.repec.org/a/wly/iecrev/v54y2013i4p1159-1198.html | Lower end. |
| Krause & Uhlig, *J. Monetary Economics* 59 (2012) [V abstract] | "Large reduction", transition ≈ 3 years; **no number in abstract** | « we find a large reduction in unemployment and its duration, with the transition concluding after about three years » | https://econpapers.repec.org/RePEc:eee:moneco:v:59:y:2012:i:1:p:64-79 | Timing (L), not size. |
| Cour des comptes, *Impacts du système de retraites sur la compétitivité et l'emploi*, Apr 2025 [V] | Mésange: +1 pt employer contributions (€7 bn): −87 000 jobs, u +0.3 pt, GDP −0.3 % at 10 yrs; OFCE: −30 000 jobs | « l'emploi salarié serait inférieur de 87 000 postes (hausse du taux de chômage de 0,3 point) » | https://cfdt-ufetam.org/wp-content/uploads/2025/04/cc_10-04-25_impacts_systeme_retraites_sur_competitivite_et_emploi.pdf (copy of the Court's report; official: ccomptes.fr) | French wedge evidence. |
| COR, June 2026, "effets de différentes mesures" [V] | €6 bn employer contribution: employment −20 to −75 k (10 yrs), GDP −0.1 to −0.3 % | table "Hausse des cotisations sociales retraite employeurs de 6 milliards d'euros" | RA_2026_def.pdf | Second French source, three models. |

### 3.D Retirement age (Part 4)

| Source | Finding | Verbatim quote | URL | Relevance |
|---|---|---|---|---|
| Rabaté & Rochut, *J. Pension Economics & Finance* 19(3), 2020 [V abstract] | 2010 reform: sizeable employment effect, strong rise in unemployment and disability | « despite a sizable effect on the employment rate, the reform also strongly increased unemployment and disability rates » | https://ideas.repec.org/a/cup/jpenef/v19y2020i3p293-308_1.html | Core French causal study. |
| Rabaté & Rochut, HAL WP 2017 [V abstract] | ≈ one fifth of the spending cut offset | « around one fifth in the decrease in public spending is offset by increasing expenses in other public insurance schemes » | https://ideas.repec.org/p/hal/wpaper/halshs-01622346.html | Fiscal offset (also relevant to comp.offset.age_legal). |
| Cour des comptes, Apr 2025, Table 6 [V] | France 60→62: retirement −48, employment +21, unemployment +13, other +14 (pts) | « Hormis pour les réformes autrichiennes des pré-retraites […], la probabilité d'être en emploi est davantage augmentée que celle d'être au chômage » | CFDT copy URL above | Gives the four-state decomposition. |
| Same [V] | 1.6 M of 8.5 M aged 55–64 neither employed nor retired; ≈ 300 000 unemployed | « 1,6 million ne sont ni en emploi ni en retraite […] les chômeurs (environ 300 000) » | same | ILO cap and cohort size for the conversion. |
| IPP, Rapport n° 61, Nov 2025 [V] | 2010 reform: employment +20–25 pts, indemnified unemployment +12–15 pts (age 60–62) | « une augmentation de l'emploi de 20 à 25 points de pourcentage entre 60 et 62 ans, et une hausse de 12 à 15 points de la probabilité d'être au chômage indemnisé » | https://www.ipp.eu/wp-content/uploads/2025/11/Synthese_rapport61.pdf | Independent confirmation of Rabaté–Rochut. |
| Belin, Chabaud, Rubin, Wilner, Insee DT 2026-19 (24 Nov 2026) [V abstract] | Age of full rate 65→66: employment +1 pp, unemployment +3 pp, inactivity +4 pp; ≥ 1/3 of savings offset | « L'impact de la réforme sur l'emploi est faible, de l'ordre de +1 pp. En revanche, la probabilité d'être au chômage (resp. inactif) augmente de +3 pp (resp. +4 pp). » | https://www.insee.fr/fr/statistiques/9158612 | Most recent; shows heterogeneity (employment effect small for low earners/minimum-pension). |
| COR, June 2026, "Augmentation d'1 an de l'AOD" [V] | GDP +0.5 to +0.7 % and employment +160 to +250 k at 10 yrs; unemployment up temporarily | « Le relèvement d'un an de l'âge d'ouverture des droits induirait temporairement une augmentation du chômage – d'ampleur variable selon les modèles » | RA_2026_def.pdf (Synthèse, p. 20) | Macro-model confirmation; no u number. |
| BdF 264/1, fn. 7 [V] | Past rises "tendent à figer les situations" | « Ce mécanisme accroît mécaniquement le nombre de chômeurs seniors » | BdF URL above | Structural-rate decompositions do not treat age as lowering u. |
| Cour des comptes, Feb 2025, *Situation financière et perspectives du système de retraites* | cited by BdF for the same claim | **non vérifié** (not opened) | — | — |
| DREES / DARES specific note on 60–62 "sas" | **NON TROUVÉ** | — | — | — |

### 3.E Okun (Part 5)

| Source | Finding | Verbatim quote | URL | Relevance |
|---|---|---|---|---|
| Creel & Kaiser, OFCE WP 27/2025 [V] | France −0.31 (sum of lags) | « In France, the Okun coefficient is found to be -0.31. » | https://www.ofce.sciences-po.fr/pdf/dtravail/OFCEWP2025-27.pdf | Latest OFCE estimate; used to build output gaps. |
| Insee Références, *Emploi, chômage, revenus du travail* (2025) [V] | 1998–2019: Δu = 0.362 − 0.340 g, R² 41.9 % | « La droite […] est estimée pour chaque zone sur la période 1998‑2019 » (table: France β = −0,340) | https://www.insee.fr/fr/statistiques/fichier/8376894/ECRT2025-VE.pdf | Official French slope. |
| Ball, Leigh & Loungani, IMF WP 13/10 [V] | Gap equation Ut−Ut* = β(Yt−Yt*): France −0.367 (s.e. 0.044), 1980–2011 | table row "France −0.367*** (0.0441) 32 0.681" | https://www.imf.org/external/pubs/ft/wp/2013/wp1310.pdf | Short-run, cycle-frequency relation. |
| Tavera, Perman & Stephan (2016) meta-regression [V] | 522 estimates; "true" coefficient between −0.40 and −0.12 | « un intervalle de confiance à 95% pour le véritable coefficient d'Okun compris entre une valeur minimale de -0.40 et une valeur maximale de -0.12 » | https://strathprints.strath.ac.uk/56619/1/Tavera_etal_SOP_2016_Quelle_est_la_valeur_du_coefficient_d_Okun_Une_analyse.pdf | Literature range. |
| Verne, *Review of Economic Analysis* 17(3), 2025 [V abstract] | Threshold 7.93 %; below it an "inverted" Okun law | « a threshold unemployment rate of 7.93%, above which the traditional Okun's law holds » (fetch-tool paraphrase of the abstract; PDF behind an anti-bot wall) | https://openjournals.uwaterloo.ca/index.php/rofea/article/view/6502 | Single paper; do not use for calibration. |
| DG Trésor WP n° 83 (Jan 2011) | −0.34 annual / −0.53 quarterly | **[V-sec]**, not opened | https://www.tresor.economie.gouv.fr/Articles/8b30089c-dfe2-43f0-8878-252cdc6634b1/files/6f0d14d3-5641-44ae-bad1-498ab23f3c5b | Possible source of a high-end κ. |
| Banque de France, IMF Art. IV France: κ | **NON TROUVÉ** as a stated coefficient | — | — | — |

---

## 4. Caveats and risks of double counting

1. **Okun and supply effects (the main double-count).** E12 currently sets u = u_ref − κ·100·(yD + yS). For yS from employment-raising reforms (cotisations, UI, activation) the employment gain is already inside σ; adding Okun's κ = 0.35 on yS yields ≈ 0.35 pt per 1 % GDP, whereas the labour-cost evidence implies ≈ 1–1.5 pt per 1 % GDP (Mésange: u +0.3 pt for GDP −0.3 %). For productivity-driven yS (education, public investment, R&D) Okun gives a spurious fall in u. For the retirement-age lever Okun gives a fall in u whereas the evidence says a rise. **Recommendation:** Okun on yD only; supply-side Δu from §2.2–2.3 (lever-specific), consistent with σ via ΔE/E ≈ −Δu/(1−u).
2. **State-dependent multiplier uses (u − u_ref).** With supply effects flowing through u, a supply reform mechanically creates "tightness" (u below u_ref) and lowers the multiplier on the demand side. Define slack as u − u_S(t), where u_S(t) = baseline structural path plus the reform shifts, and compute u from the demand gap only.
3. **Baseline already contains past reforms.** The 7.0 % (COR) and the BdF ≈ 7.8 % contain the 2017–23 reforms; only *new* measures should carry the R1–R5 shifts. Do not apply the 2021/2023 UI reforms again.
4. **Non-additivity.** BdF warns the reform effects were derived by different methods without interactions. Bassanini–Duval also report complementarities that are moderate but non-zero. Packages with several levers should be capped (e.g. total Δu ≥ −1.5 pt from the baseline u_S unless the owner decides otherwise).
5. **Measurement effects of the full-employment law.** +0.2 pt (IMF) to +0.29 pt (Insee RSA contribution) of the 2025–26 rise reflects people entering active search. If this is permanent it sits in u_S; if it reverses, u falls without any reform. Not separable here.
6. **Forecast dispersion.** EC 9.8 % vs BdF ≈ 8.x % in 2028 is mostly driven by assumptions on the pension reform and labour-force growth. A baseline that follows BdF while the simulator's retirement-age baseline follows another assumption (reform suspended until Jan 2028 at 62 y 9 m, per IMF [V-sec]) creates inconsistency.
7. **Measurement error.** The ILO rate carries ±0.3 pt sampling error; a 0.1 pt structural change is below that.
8. **Transfer risk.** Hartz IV (Germany, 2005, u ≈ 11 %) and Bassanini–Duval (21 OECD countries, 1982–2003) come from very different contexts. French ex post work (Dares, Unédic) establishes micro effects, not macro effects.
9. **Fiscal side.** The retirement-age lever's unemployment spending offset (≈ 20 % per Rabaté–Rochut; ≥ 1/3 in Insee DT 2026-19 for the full-rate age) overlaps with `comp.offset.age_legal`; keep it in one place only.
10. **Weak links in the chain:** BdF structural level (chart inference); EC NAWRU and IMF "< 7 %" (secondary); the 50 % ILO share in §2.3 (assumption); labour share and compensation/GDP ratio (not verified); a 2-cohort exposure assumption for the 60→62 effect.

---

## 5. Open questions for the owner

1. **What should u_ref mean?** Baseline *forecast* path (including the 8.4 % hump) or *structural* rate? I recommend structural u_S(t) for the convergence plus Okun on demand shocks only; the hump can be added as an optional exogenous cyclical baseline.
2. **Central 7.0 % vs 7.8 %?** 7.0 % follows COR/EC/IMF; BdF's own reading is higher. Do you prefer consistency with COR (7.0 %), or a midpoint such as 7.4 %?
3. **Convergence form:** linear to 2040 (my proposal, matches BdF 2029 and COR 2040) or exponential? Should the speed differ between scenario "reforms" and "no reforms"?
4. **Okun on yD only?** If yes, do you accept explicit Δu per lever (R1–R5) plus the ΔE/E link to σ? If you prefer one κ for everything, the retirement-age lever will have the wrong sign for u.
5. **ILO share of senior "unemployment" (50 %)** is my assumption. Do you have a better view, e.g. from the Insee Enquête Emploi by single age (60, 61, 62)? Also the fade-out of the "salle d'attente" effect: none published; choose a half-life (e.g. 5 years) or keep it permanent?
6. **R2 central (−0.5 pt) is judgement.** Is a Hartz-scale activation reform a lever you actually want to offer? If not, drop R2 and keep R1 (duration) only.
7. **Contracyclical UI rule (2023 reform):** durations are restored if u > 9 % or +0.8 pt in a quarter (Senate report [V]). The EC path (9.8 %) would trigger it; should R1 be switched off above 9 %?
8. **κ high end:** keep 0.5 (no French support found, only a non-verified quarterly 0.53 from 2011) or use 0.45?
9. **Items I could not verify** (worth a human check, ideally in a browser): IMF WEO Oct 2026 (Table A/B, France u 2027–31), OECD EO 120 (NAIRU/unemployment path), AMECO NAWRU series (France, 2025–2028 vintage Autumn 2026), Trésor-Éco n° 404 (EC "around 7 %" and IMF "below 7 %"), BdF Eco Notepad 455 Chart 3, DG Trésor WP n° 83 (κ −0.53), HCFP avis 2026-7, PLF 2027 RESF unemployment path, Krause–Uhlig's numerical effect, Cour des comptes Feb 2025 report, the loi pour le plein emploi's official unemployment target (commonly cited as 5 %: unverified).

---

## Method note
Sources were fetched and text-extracted from the primary PDFs/HTML where possible (Insee, BdF, EC, COR, HCFP, Dares, Unédic, IPP, Cour des comptes, OFCE, IMF/NBER PDFs). Where a site refused automated access (IMF, OECD, DG Trésor, an anti-bot wall at a journal site), the item is marked [V-sec] or NON TROUVÉ and I did not attempt to bypass the protection. The earlier automated Gemini run for this question had failed (HTTP 402, credits depleted) and left a 0-byte result file, which this report replaces.
