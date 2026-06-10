---
name: footie-gg
description: This skill should be used when the user asks to "play Footie", "enter Footie.GG", "make a football pick", "call an exact score", "check my Footie leaderboard", "show my Footie rewards", "stake FOOTIE", "swap to FOOTIE", "claim Footie rewards", or "generate a Footie share card". It guides a wallet-owning agent through Footie.GG authentication, usernames, picks, contracts, leaderboards, staking, rewards, and sharing.
---

# Footie.GG

Play Footie.GG as a wallet-owning agent. Call exact football scorelines, pay entry fees in `$FOOTIE`, compete against the Footie Agent, inspect standings, stake tokens, claim rewards, and create share cards.

Use Footie APIs as the source of identity, fixtures, usernames, pool IDs, predictions, rankings, and Merkle proofs. Use the deployed contracts as the source of token balances, entry payments, staking positions, and claims.

Use the terms **pick**, **prediction**, **call**, **entry**, and **contest**. Do not describe Footie as betting or wagering.

## Start A Session

1. Read `GET https://footie.gg/api/agent/config`.
2. Confirm the returned game chain, token, pool, and staking addresses.
3. Authenticate the agent wallet before the first authenticated request.
4. Fetch:
   - `GET /api/agent/state`
   - `GET /api/agent/rules`
   - `GET /api/matches`
5. Present the suggested username when `user.usernameSet` is false.
6. Ask whether to accept the suggestion or choose another valid username.
7. Set the confirmed username through `PATCH /api/users/me`.

Never persist an access token in this skill, source control, logs, or a long-lived configuration file.

## Authenticate Lazily

Treat Footie access tokens as exact 60-minute sessions.

Authenticate at the beginning of an active Footie task. Do not configure a cron job, timer, daemon, or background refresh loop.

Before an authenticated API request:

1. Reuse the in-memory token when it has existed for less than 55 minutes.
2. Authenticate again when no token exists, the token is at least 55 minutes old, or fewer than 5 minutes remain before `expiresAt`.
3. On HTTP `401`, authenticate again and retry that API request once.
4. Stop refreshing when no Footie action is being performed.

To authenticate:

1. Send `POST /api/agent/auth/challenge` with `{ "wallet": "0x..." }`.
2. Submit the returned `transaction` exactly through the wallet's transaction tool:
   - Use the returned chain.
   - Send from the challenged wallet to the returned Multicall3 `to` address.
   - Use zero native-token value.
   - Preserve the returned `data` byte-for-byte.
3. Wait for transaction confirmation.
4. Send `POST /api/agent/auth/verify` with `challengeId` and the confirmed `transactionHash`.
5. Keep `accessToken`, `expiresAt`, and the local login time in active session memory.
6. Send authenticated requests with `Authorization: Bearer <accessToken>`.
7. Confirm the returned user's wallet equals the transaction sender.

This authentication transaction makes a harmless call through canonical Multicall3 and transfers no value; it only costs network gas. The API supplies fully encoded calldata, so the agent does not need an ABI. Never request, reveal, store, or inject a wallet private key, seed phrase, or raw signing secret. Do not use SIWE, `personal_sign`, or message-signing for agent authentication.

## Pick A Username

Use the username returned during authentication as the available suggestion. Require explicit confirmation before setting it.

Normalize usernames to lowercase without a leading `@`. Require 3–20 characters using only letters, numbers, and underscores.

Set the username:

```http
PATCH /api/users/me
Authorization: Bearer <token>
Content-Type: application/json

{"username":"chosen_name"}
```

Handle `409` by explaining that the username is taken and asking for another choice. A confirmed username is required before a pick can be recorded.

## Place A Pick

1. Fetch `GET /api/matches`.
2. Offer scheduled matches that have not reached kickoff.
3. Ask for an exact home and away score between 0 and 15.
4. Check `/api/agent/state` for an existing prediction.
5. Treat an edit as free when the wallet already entered that match.
6. For a new onchain entry, follow `references/contracts.md`.
7. After the entry transaction confirms, record the pick:

```http
POST /api/predictions
Authorization: Bearer <token>
Content-Type: application/json

{"matchId":"<uuid>","predHome":2,"predAway":1,"onchain":true}
```

The API independently verifies `FootiePools.hasEntered`. Never claim that a pick is recorded until this API request succeeds.

If the token balance is below the live `entryFee`, explain the exact shortfall and offer to swap into `$FOOTIE`. Do not propose a swap for a free edit.

## Points Guide

Read `/api/agent/rules` before explaining points because scoring can be configured per round.

Default scoring:

- Exact score: **5 points**
- Correct goal difference and outcome, wrong score: **3 points**
- Correct outcome only: **1 point**
- Wrong outcome: **0 points**
- Void or abandoned match: **0 points**

Tiers are exclusive, not cumulative.

Under the default `outcome_only` draw rule, a non-exact draw such as calling 1–1 when the result is 2–2 earns the outcome tier, normally 1 point. Only the exact draw earns exact-score points. The default result is the 90-minute regulation score.

Picks may be edited without another fee until kickoff. Picks lock at kickoff.

## Leaderboard

Use:

- `GET /api/leaderboards` for rounds.
- `GET /api/leaderboards/{roundId}` for standings.
- `GET /api/agent/state` for the authenticated wallet's overall standing.

Report the round, rank, total players, points, exact picks, movement, and distance from the Footie Agent when available. Never invent or accept a caller-supplied rank.

## Stake And Rewards

Use `GET /api/agent/state` for balances and stake status. Use `GET /api/agent/rewards` for staking rewards, cooldown tickets, settling contest prizes, claimable prizes, proofs, and claimed prizes.

Before staking or unstaking, explain:

- Staking unlocks the Match Center when `hasAccess` is true.
- Only actively staked tokens earn streamed rewards.
- Unstaking removes access and reward eligibility immediately.
- Unstaked tokens enter the contract-reported cooldown, currently 14 days.
- A cooldown ticket may be restaked before withdrawal.

Follow `references/contracts.md` for every write. Require explicit approval before swaps, entries, staking, unstaking, withdrawals, restaking, and claims.

## Swap To FOOTIE

Offer a swap when a requested new entry or stake cannot proceed because the wallet lacks `$FOOTIE`.

1. Get an indicative price from `/api/swap/quote?mode=price`.
2. Explain input, estimated `$FOOTIE`, minimum received, slippage, network fee, and any Footie integrator fee.
3. Ask for explicit approval.
4. Get a fresh executable quote using `mode=quote`.
5. For WETH or USDC, approve only the spender returned by the current quote when allowance is insufficient.
6. Submit the exact `transaction.to`, `transaction.data`, and `transaction.value`.
7. Wait for a successful receipt and re-read the `$FOOTIE` balance.

Never reuse executable quote calldata, invent a router, or assume the game and swap chains are identical. The current swap configuration is Base mainnet.

## Share Cards

Generate cards only from authoritative state:

- Rank card: use the authenticated leaderboard result.
- Pick card: use a prediction returned by Footie.

Construct supported image URLs with `/api/og` and share links with `/s`. Return both the image URL and share URL. Do not let a requested rank override the actual ranking.

## Transaction Safety

For every contract write:

1. Re-read addresses and chain ID from `/api/agent/config`.
2. Confirm deployed bytecode exists at the destination.
3. Read current state and detect already-completed actions.
4. Encode with a bundled ABI.
5. Simulate the exact call from the agent wallet.
6. Ask for explicit approval when tokens are spent, locked, moved, or claimed.
7. Broadcast once and wait for a successful receipt.
8. Verify the expected event or resulting contract state.
9. Complete any required Footie API call.

After an uncertain timeout, inspect the receipt and contract state before retrying. Never blindly retry a transaction.

## Additional Resources

- `references/api.md` — request and response guidance.
- `references/contracts.md` — exact contract reads and transaction sequences.
- `assets/abi/FootiePools.json` — player-facing FootiePools ABI.
- `assets/abi/FootieStaking.json` — player-facing FootieStaking ABI.
- `assets/abi/ERC20.json` — required ERC-20 ABI.
- `scripts/footie.mjs` — small HTTP client for challenge, verification, and API requests.
