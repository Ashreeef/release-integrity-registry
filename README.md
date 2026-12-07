# Software Release Integrity Registry

A decentralized application that stores software release hashes on an **append-only Ethereum smart contract**, so anyone can check that a downloaded file has not been tampered with, without trusting the download server, the publisher's website, or us.

**Live app:** [bc-release-integrity-registry.vercel.app](https://bc-release-integrity-registry.vercel.app) (verify a file in your browser, no wallet needed)

**Contract on Sepolia:** [`0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196`](https://sepolia.etherscan.io/address/0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196#code) (source verified on Etherscan) · **27 tests, 100% coverage**

| Deliverable | Location |
|---|---|
| Source code | this repository |
| Report | [`docs/report/report.pdf`](docs/report/report.pdf) |
| Presentation slides | [`docs/Release-Integrity-Registry.pptx`](docs/Release-Integrity-Registry.pptx) |

---

## The problem

Download pages publish a checksum next to the file, but **both live on the same server**. An attacker who compromises that server replaces the binary *and* the checksum, and every user check still passes. This registry moves the trusted hash to an independent, append-only blockchain that the publisher does not control. Compromising the download server is no longer enough.

**Why a blockchain?** The data is shared by parties who do not trust each other (publishers, mirrors, users), it must be append-only, and no single party should control it. A GPG signature needs key distribution and has poor revocation; a transparency log is run by one operator. A public chain gives an append-only log agreed by many validators, and the contract itself enforces who may publish and that nothing is ever deleted.

## Features

- **Register releases** (version, hash, author, date). Restricted to holders of `MAINTAINER_ROLE`.
- **Verify any file** by dragging it into the browser. It is hashed locally and checked with a free, read-only call: **no wallet, no account, no gas**.
- **Revoke compromised releases.** Revocation is a one-way flag with a reason; **nothing is ever deleted**.
- **Real roles** with OpenZeppelin `AccessControl`: the admin grants and removes maintainers.
- **Signed releases** (bonus): the maintainer signs off-chain, anyone (e.g. a CI bot) can submit, and the contract checks the signer with ECDSA.
- **Independent CLI verifier**: verify with any public node, even if our website were compromised.

## Architecture

```mermaid
flowchart LR
  subgraph OFF["Off-chain"]
    M["Maintainer<br/>(MetaMask)"]
    D["React DApp<br/>hashes files in the browser"]
    C["CLI verifier<br/>verify-file.js"]
    S[("Download mirror<br/>untrusted")]
  end
  subgraph ON["On-chain (Sepolia)"]
    R["ReleaseRegistry.sol<br/>hashes · roles · revocations · events"]
  end
  M -- "signed transaction (gas)" --> R
  D -- "view call (free)" --> R
  C -- "view call (free)" --> R
  S -. "file bytes" .-> D
  S -. "file bytes" .-> C
```

**On-chain:** hash, version, author, timestamp, optional IPFS link, revocation flag and reason, optional signature, and events (the public audit log). **Off-chain:** the files, the hashing, long metadata (IPFS), keys (MetaMask) and the interfaces.

---

## How to run

**Prerequisites:** [Node.js](https://nodejs.org) 18 or later and npm. For registering releases: the [MetaMask](https://metamask.io) browser extension.

### Option A: use the live registry (2 minutes)

The quickest way is the hosted app: **https://bc-release-integrity-registry.vercel.app**. To run the same thing locally (no blockchain setup, no wallet needed to verify):

```bash
cd frontend
npm install
npm run dev            # open http://localhost:5173
```

Go to **Verify** and drop the files from [`samples/`](samples/), which are registered on the live registry:

| File | Expected result |
|---|---|
| `samples/app-v1.0.0.txt` | **Authentic**, valid maintainer signature |
| `samples/app-v1.0.0-TAMPERED.txt` (one character changed) | **Integrity check failed** |
| `samples/app-v0.9.0.txt` | **Revoked**: "CVE-2026-0001: supply-chain backdoor" |

> `.gitattributes` keeps these files byte-exact. If you copy them by other means, make sure no tool converts their line endings, or the hash changes.

### Option B: run everything locally

```bash
# 1. install
npm install
cd frontend && npm install && cd ..

# 2. start a local blockchain (keep this terminal open)
npx hardhat node

# 3. in a second terminal: deploy the contract (exports address + ABI to the frontend)
npm run deploy:local

# 4. register demo releases and create demo files in demo/
npm run seed:local

# 5. point the frontend at the local chain and start it
#    create the file frontend/.env containing the line:  VITE_CHAIN_ID=31337
cd frontend && npm run dev
```

To register releases locally, add the network to MetaMask (RPC `http://127.0.0.1:8545`, chain ID `31337`) and import Hardhat's test account #0, which deployed the contract and is admin and maintainer:

```
0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

> This key is public (printed by every `npx hardhat node`). Use it only on the local chain. If MetaMask reports "nonce too high" after restarting the node: Settings → Advanced → Clear activity tab data.

### Using the app

| Page | Who | What it does |
|---|---|---|
| **Verify** | anyone | Drop a file or paste a hash. Shows **Authentic** (with signature status), **Integrity check failed**, or **Revoked** (with reason). |
| **Register** | maintainers | Upload a file, enter a version, optionally sign (on by default). Warns before submitting a duplicate. |
| **History** | anyone | All releases with Active/Revoked badges and filters; maintainers can revoke here. |
| **Admin** | admin | Grant or remove `MAINTAINER_ROLE`. |

### Verify from the command line

```bash
node scripts/verify-file.js path/to/file.zip                                        # local chain
node scripts/verify-file.js path/to/file.zip --rpc https://ethereum-sepolia-rpc.publicnode.com   # live registry
```

Exit codes: `0` authentic · `1` revoked · `2` unknown/tampered · `3` error, so it can gate an install script or a CI job.

---

## Tests and evaluation

```bash
npx hardhat test                        # 27 unit tests
npx hardhat coverage                    # 100% statements, branches, functions, lines
npx hardhat run scripts/benchmark.js    # reproduces every number below
```

| Metric | Result |
|---|---|
| Unit tests | 27 passing: registration, revocation, verification, pagination, signed releases, access control, including every revert path |
| Coverage of `ReleaseRegistry.sol` | 100% statements, branches, functions and lines |
| Tamper detection | 1000/1000 single-bit modifications detected; 49.9% of digest bits change on average (ideal: 50%) |
| Verification | 0 gas; 145 ms median latency (30 calls, public Sepolia node) |
| Registration cost | 172,443 gas (+76k signed, +71k with an IPFS link), ≈ 0.0017 ETH at 10 gwei |
| Finality on Sepolia | 13.4 s block time; finalized after ≈ 18.6 min |
| Hashing throughput | keccak-256 in JS ≈ 13 MB/s vs native SHA-256 ≈ 1 GB/s (see Limitations) |

## Smart contract

[`contracts/ReleaseRegistry.sol`](contracts/ReleaseRegistry.sol): Solidity 0.8.24, OpenZeppelin 5 (`AccessControl`, `ECDSA`), Cancun EVM target.

| Function | Access | Description |
|---|---|---|
| `registerRelease(hash, version, metadataURI)` | maintainer | Store a release; reverts on zero hash, empty version or duplicate |
| `registerSignedRelease(hash, version, metadataURI, sig)` | anyone | The recovered **signer** must be a maintainer and is recorded as author |
| `releaseDigest(hash, version, metadataURI)` | view | The message a maintainer signs |
| `revokeRelease(hash, reason)` | maintainer | One-way flag + reason; the record is kept |
| `verifyRelease(hash)` | view (free) | Full record, or an empty one if unknown |
| `getReleaseCount`, `getReleaseAt`, `getAllReleases`, `getReleasesPaginated` | view (free) | History and pagination |
| `grantRole`, `revokeRole` | admin | Manage maintainers (inherited) |

Events `ReleaseRegistered` and `ReleaseRevoked` form a public audit log that anyone can replay from a block explorer.

**Hashing scheme:** keccak-256 over the raw file bytes, everywhere (browser, CLI, tests). Ethereum's keccak-256 is not identical to NIST SHA3-256, so all components must use the same implementation.

**Signature scheme:** the maintainer signs `keccak256(abi.encode(contract, chainId, hash, version, metadataURI))` with EIP-191 `personal_sign`. Binding the contract and chain prevents replay elsewhere; binding the version and metadata prevents relabeling a signed build. The signature is stored, and the Verify page and CLI recover the signer locally.

## Deploying to Sepolia

1. `cp .env.example .env` and set `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY` (an account with Sepolia ETH) and optionally `ETHERSCAN_API_KEY`. `.env` is git-ignored.
2. `npm run deploy:sepolia`, which writes the address to `frontend/src/contracts/contractAddress.json`.
3. `npx hardhat verify --network sepolia <address>` to publish the source on Etherscan.

The frontend targets Sepolia by default and reads through a public RPC node, never through MetaMask, so verification works without a wallet or with a wallet on the wrong network.

## Project structure

```
contracts/ReleaseRegistry.sol    smart contract
test/ReleaseRegistry.test.js     27 unit tests
scripts/deploy.js                deploy + export address and ABI to the frontend
scripts/seed-demo.js             demo releases and demo files
scripts/verify-file.js           independent CLI verifier
scripts/benchmark.js             reproducible evaluation
samples/                         files registered on the live registry, for testing
frontend/src/context/            wallet and contract connection
frontend/src/pages/              Verify, Register, History, Admin, Dashboard
frontend/src/utils/hash.js       file hashing, release digest, signer recovery
docs/                            report, slides, demo script
```

## Security notes and limitations

- **Keys are the weak point.** A stolen maintainer key can register releases until the admin removes the role; maintainers then revoke them, visibly. In production the admin should be a multisig wallet with a timelock.
- **Testnet.** Sepolia's validators are permissioned; production belongs on mainnet or a Layer-2 rollup (same contract, unchanged).
- **Hashing speed.** keccak-256 in JavaScript runs at ≈ 13 MB/s. Native SHA-256 (Web Crypto) would be ≈ 80× faster; only off-chain code would change.
- **Scope.** "Authentic" means a maintainer registered exactly these bytes, not that the build was clean. Reproducible builds address that.

## Team

| Member | Role | Main contributions |
|---|---|---|
| **Ashref Abderrahmane Berbaoui** | Project lead and integration | Architecture and scaffold; ECDSA signed releases; in-browser and CLI verification; network-consistency fixes; Sepolia deployment; evaluation; report and slides |
| **Ahmed Yassine Gasmi** | Frontend | React DApp, MetaMask integration, Verify / Register / History / Admin / Dashboard pages, UI components |
| **Hamza Abderaouf Khentache** | Smart contract and testing | Contract hardening, input validation, pagination, unit test suite, network configuration |

## License

MIT
