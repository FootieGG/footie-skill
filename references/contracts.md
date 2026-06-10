# Footie.GG Contract Guide

Always obtain chain IDs and addresses from `GET /api/agent/config`. Never copy deployment addresses from this document.

Amounts are token base units. Read ERC-20 `decimals()` before formatting or parsing amounts.

## Match Identifier

The database exposes a match UUID string. Encode the contract match ID as:

```text
keccak256(UTF-8 bytes of the exact UUID string)
```

Do not hash a slug, team names, JSON, or hexadecimal interpretation of the UUID.

## Enter A Match

Inputs:

- Match UUID and `onchainPoolId` from `/api/matches`
- Wallet and optional `referrerWallet` from `/api/agent/state`
- Pools and token addresses from `/api/agent/config`

Read:

```solidity
entryFee() -> uint256
getPool(poolId) -> Pool
hasEntered(poolId, wallet, matchId) -> bool
FOOTIE.balanceOf(wallet) -> uint256
FOOTIE.allowance(wallet, pools) -> uint256
```

Require:

- Pool exists and is a non-overall round.
- Pool phase is `Open` (`1`).
- Current timestamp is below `lockAt`.
- `hasEntered` is false for a new entry.
- Wallet token balance covers the current live entry fee.

If allowance is insufficient, approve the pools contract. Re-read `entryFee` before simulation because the keeper may re-peg it. An approval may include a small buffer for future calls, but explain the approved amount.

Call:

```solidity
enter(uint256 poolId, bytes32 matchId)
```

or, when Footie supplies a valid non-zero, non-self referrer:

```solidity
enter(uint256 poolId, bytes32 matchId, address referrer)
```

Confirm the `Entered(poolId, wallet, matchId, amount)` event or verify `hasEntered == true`. Then call `POST /api/predictions` with `onchain: true`.

Do not pay again when `hasEntered` is already true. Record or edit the prediction through the API.

### Batch Entries

`enterMany(poolId, matchIds, referrer)` charges one current entry fee per match and supports at most `MAX_ENTER_BATCH`, currently 50.

Use only when every match belongs to the same pool and every `hasEntered` check is false. One duplicate or invalid match reverts the entire batch. After confirmation, record every prediction separately through the API.

## Contest Claims

Fetch `/api/agent/rewards`. Never generate or modify a Merkle proof locally.

For a `claimable` reward:

```solidity
claimed(poolId, wallet) -> bool
claim(poolId, amount, proof)
```

Simulate with the exact server-provided amount and proof. Confirm `Claimed(poolId, wallet, amount)` or `claimed == true`.

Do not call `claim` while status is `settling`; the one-hour challenge period has not finalized.

## Staking

Read:

```solidity
stakedBalance(wallet)
totalStaked()
minStakeForAccess()
hasAccess(wallet)
earned(wallet)
COOLDOWN()
getUnstakes(wallet)
```

### Stake

1. Check `$FOOTIE` balance and allowance to the staking contract.
2. Approve the staking contract when required.
3. Simulate and call `stake(amount)`.
4. Confirm `Staked` and re-read `stakedBalance` and `hasAccess`.

### Unstake

`unstake(amount)` removes the amount from active stake immediately and returns a ticket index. Access and reward accrual may stop immediately.

Confirm `UnstakeInitiated`, including its `index` and `releaseAt`. Do not infer the index from array length when the event or receipt is available.

### Withdraw

Call `withdraw(index)` only when the ticket amount is non-zero and `releaseAt <= current timestamp`. Confirm `Withdrawn`.

### Restake

Call `restake(index)` only for a non-zero ticket. It cancels the cooldown and returns the amount to active stake. Confirm `Restaked`.

### Staking Rewards

Call `claimRewards()` only when `earned(wallet) > 0`. Confirm `RewardClaimed` and re-read `earned`.

## Swap

Swaps execute against 0x, not a Footie-owned router ABI.

Get `mode=price` for display and a fresh `mode=quote` immediately before execution. For ERC-20 input, approve only `issues.allowance.spender` from that quote. Send the exact transaction fields returned by 0x.

Never use the game pool or staking address as a swap destination.

## Common Reverts

### FootiePools

- `AlreadyEntered`: inspect `hasEntered`; continue to prediction recording.
- `PoolLocked`: entries closed at `lockAt`.
- `WrongPhase`: pool is not open.
- `NotARound`: an overall pool was supplied.
- `ZeroEntryFee`: entry fee is not configured.
- `InvalidProof`: refresh rewards; never alter proof data.
- `AlreadyClaimed`: verify `claimed` and treat as complete.

### FootieStaking

- `ZeroAmount`: require a positive amount.
- `InsufficientStaked`: refresh `stakedBalance`.
- `NoSuchUnstake` or `AlreadySettled`: refresh ticket indices.
- `CooldownNotElapsed`: wait until `releaseAt`.
- `NoRewards`: refresh `earned`.

On any unknown revert, stop and report the decoded error. Do not repeatedly broadcast.
