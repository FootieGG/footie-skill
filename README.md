# Footie.GG Skill

Agent skill for playing Footie.GG with the agent's own Ethereum wallet.

The skill covers wallet authentication, usernames, exact-score picks, onchain
entry payments, leaderboards, staking, rewards, swaps into `$FOOTIE`, and share
cards.

## Contents

- `SKILL.md` - Core agent instructions
- `references/api.md` - Footie.GG agent API reference
- `references/contracts.md` - Contract transaction and safety guidance
- `assets/abi/` - Player-facing contract ABIs
- `scripts/footie.mjs` - Minimal API helper

## Authentication

Authentication uses a confirmed zero-value Multicall3 transaction with
challenge-specific calldata. It does not require SIWE, message signing, a
Footie contract deployment, an ABI, or private-key access. Footie.GG issues
exact 60-minute sessions.
Renewal is lazy before an active request after 55 minutes; the skill does not
configure a cron or background refresh process.

## License

MIT
