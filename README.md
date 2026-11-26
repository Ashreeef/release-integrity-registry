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
- `registerSignedRelease(hash, version, metadataURI, signature)` — registers a release backed by a maintainer's ECDSA signature (see below)
- `getReleaseCount()` / `getReleaseAt(i)` — pagination for the history page

## Hashing Scheme

Files are hashed with **keccak256** over the raw bytes, both client-side (via `ethers.keccak256`) and on-chain. This consistency is critical: the same file must produce the same hash on registration and verification.

## Signature Metadata (Integrity vs. Authenticity)

A hash proves **integrity** (the file did not change). A signature proves **authenticity** (a specific maintainer approved it).

1. The maintainer signs `releaseDigest = keccak256(abi.encode(contract, chainId, hash, version, metadataURI))` with their wallet (EIP-191 `personal_sign`). Signing is free and needs no gas.
2. `registerSignedRelease` recovers the signer with OpenZeppelin `ECDSA.recover` and requires it to hold `MAINTAINER_ROLE`. **Anyone can submit the transaction** (for example a CI bot), but the signer is recorded as the author.
3. The signature is stored on-chain. The Verify page and the CLI **re-check it locally** instead of trusting the contract.

The digest includes the contract address and chain ID, so a signature cannot be replayed on another deployment. It also includes the version and metadata, so a relayer cannot relabel a signed build (for example, pass `v0.9` off as `v2.0`).

## Verify Without Trusting Anyone (CLI)

Our website could be compromised too. This script checks a file using only a public RPC node:

```bash
node scripts/verify-file.js path/to/file.zip                       # local node
node scripts/verify-file.js file.zip --rpc https://ethereum-sepolia-rpc.publicnode.com
```

Exit codes: `0` authentic · `1` revoked · `2` unknown/tampered · `3` error. You can drop it into a CI pipeline or an install script.

## Demo Rehearsal

```bash
npx hardhat node                       # terminal 1
npm run deploy:local                   # terminal 2
npm run seed:local                     # creates demo/ files + registers them
# frontend/.env → VITE_CHAIN_ID=31337, then: cd frontend && npm run dev
```

`demo/app-v1.0.0.txt` verifies as **authentic (signed)**. `demo/app-v1.0.0-TAMPERED.txt` has one byte changed and shows as **unknown**. `demo/app-v0.9.0.txt` shows as **revoked**.

## Live Deployment (Sepolia)

| | |
|---|---|
| Contract | [`0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196`](https://sepolia.etherscan.io/address/0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196#code) (source verified on Etherscan) |
| Network | Sepolia testnet (chain ID 11155111) |

The frontend targets this deployment by default. Running `cd frontend && npm run dev` is enough to verify files against the live registry, with no wallet needed. To check a file from the terminal:

```bash
node scripts/verify-file.js demo/app-v1.0.0.txt --rpc https://ethereum-sepolia-rpc.publicnode.com
```

For **local development**, create `frontend/.env` containing `VITE_CHAIN_ID=31337` (see `frontend/.env.example`).

### Redeploying

1. Copy `.env.example` → `.env` and fill in the Sepolia RPC URL and deployer key (the account needs Sepolia ETH).
2. `npm run deploy:sepolia` writes the address to `frontend/src/contracts/contractAddress.json`.
3. `npx hardhat verify --network sepolia <address>` publishes the source on Etherscan.

The frontend reads from the target network's RPC **directly, not through MetaMask**. Verification therefore works for visitors with no wallet, or with a wallet on the wrong network. MetaMask is only used to sign registrations, revocations, and role changes.

## Tech Stack

| Layer | Tool |
|-------|------|
| Smart Contracts | Solidity ^0.8.24, OpenZeppelin Contracts |
| Dev Framework | Hardhat |
| Frontend | React + Vite, ethers.js v6 |
| Wallet | MetaMask |
| Network | Hardhat (local) / Sepolia (testnet) |

## Team

| Member | Role | Main contributions |
|--------|------|--------------------|
| **Ashref Abderrahmane Berbaoui** | Project lead & integration | Repository scaffold and architecture; ECDSA signed releases (`registerSignedRelease`, replay-safe digest); in-browser and CLI signature verification; wallet-independent read path; Sepolia deployment and Etherscan verification; demo tooling (`seed-demo.js`, `verify-file.js`) |
| **Ahmed Yassine Gasmi** | Frontend | React DApp: Web3 context and MetaMask integration; Verify (drag-and-drop hashing), Register, History, Admin and Dashboard pages; UI component library |
| **Hamza Abderaouf Khentache** | Smart contract & testing | Contract hardening (input validation, batch and paginated queries); unit test suite covering success and revert paths; Hardhat Sepolia and Etherscan configuration |

## License

MIT
