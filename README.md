# Software Release Integrity Registry

A decentralized application (DApp) that stores software release hashes on an Ethereum blockchain, allowing anyone to verify that a downloaded file has not been tampered with.

## Why?

Traditional download pages publish a hash next to the file — but both live on the same server. An attacker who compromises that server can replace the file **and** the hash. This registry stores hashes on an independent, append-only ledger so verification does not depend on the download server.

## Project Structure

```
contracts/           Solidity smart contracts
test/                Hardhat tests (Mocha + Chai)
scripts/             Deployment scripts
frontend/            React + Vite frontend
  src/pages/         Page components (Verify, Register, History, Admin)
  src/components/    Reusable UI components
  src/utils/hash.js  Client-side keccak256 file hashing
```

## Quick Start

### Smart Contract (root directory)

```bash
npm install
npx hardhat compile
npx hardhat test
npx hardhat node                              # local blockchain
npx hardhat run scripts/deploy.js --network localhost
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Smart Contract

**ReleaseRegistry.sol** uses OpenZeppelin `AccessControl` with two roles:

| Role | Can do |
|------|--------|
| `DEFAULT_ADMIN_ROLE` | Grant / revoke the maintainer role |
| `MAINTAINER_ROLE` | Register and revoke releases |

Key functions:

- `registerRelease(hash, version, metadataURI)` — stores a new release (reverts on duplicate hash)
- `revokeRelease(hash, reason)` — flags a release as compromised (never deletes)
- `verifyRelease(hash)` — **read-only, no wallet needed** — returns the full release record
- `getReleaseCount()` / `getReleaseAt(i)` — pagination for the history page

## Hashing Scheme

Files are hashed with **keccak256** over the raw bytes, both client-side (via `ethers.keccak256`) and on-chain. This consistency is critical: the same file must produce the same hash on registration and verification.

## Tech Stack

| Layer | Tool |
|-------|------|
| Smart Contracts | Solidity ^0.8.24, OpenZeppelin Contracts |
| Dev Framework | Hardhat |
| Frontend | React + Vite, ethers.js v6 |
| Wallet | MetaMask |
| Network | Hardhat (local) / Sepolia (testnet) |

## License

MIT
