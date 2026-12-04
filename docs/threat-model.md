<!-- Fill before the first deployment and again before every redeploy (AGENTS.md Section 5, "Abuse review before any deployment"). Show Right the findings before deploying. No deployment with an open finding unless Right accepts it below. -->

# Threat model: <Product>

Reviewed: <date>, for deployment <v1, v2...>. Reviewer: <agent>. Shown to Right: <date>.

## 1. Actors
| Actor | What they control | What they want |
|---|---|---|
| Honest user | their wallet | the product working as promised |
| Stranger | any wallet, unlimited testnet funds | to profit, or to break the demo cheaply |
| Same-chain bot | next-block inclusion | to front-run or race our transactions |
| Deployer (us) | admin functions, funded accounts | |
| Sponsor infrastructure | <relayers, oracles, system contracts> | |
| Judge | the live site, no wallet | to verify claims quickly |

## 2. Entry points
Every external function, event subscription, API route, cron, and funded account. Nothing left out.

| Entry point | Who can trigger it | Cost to them | Cost to us | What they could gain or break |
|---|---|---|---|---|
| | | | | |

## 3. Questions to answer for every entry point
- [ ] Can someone take funds that are not theirs?
- [ ] Can someone make us pay gas, fees or sponsor credits (griefing)? How much per action, and is it bounded?
- [ ] Can someone drain a funded contract or account (reactor, callback, keeper, demo wallet, faucet)?
- [ ] Can someone block a queue, loop or settlement for everyone else?
- [ ] Can a same-chain bot front-run or race it? What do they win?
- [ ] Does any price or fee ignore a real cost (time, risk, position, liquidity)?
- [ ] Does any demo scaffolding (open mint, fixed oracle, shared key, permissive market) let a stranger do something we would not allow in production?
- [ ] What happens when funding runs out: loud failure, or silent stop?
- [ ] Is there a way to pause or stop abuse quickly, and who holds it?
- [ ] Replay, signature reuse, reentrancy, rounding, overflow, unchecked return values.

## 4. Findings
| # | Finding | Severity (demo / production) | Decision: fix or accept | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| 1 | | | | | `test_...` |

## 5. Accepted by Right
<Each accepted finding, with Right's words and the date.>
