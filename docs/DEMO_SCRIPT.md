# Presentation & Live Demo Script

Target length: **8 minutes**, plus Q&A. Slides: `docs/Release-Integrity-Registry.pptx`. Speaker notes are in each slide.

## Speaker Split

| Time | Slides | Speaker | Topic |
|------|--------|---------|-------|
| 0:00 – 1:00 | 1 – 2 | **Yassine** | Title, the problem: a hash next to the download is not enough |
| 1:00 – 2:30 | 3 – 4 | **Yassine** | Our fix, architecture, reads vs. writes asymmetry |
| 2:30 – 3:30 | 5 – 6 | **Abderaouf** | Contract design: roles, append-only, events; signatures |
| 3:30 – 6:30 | 7 – 8 | **Abderrahmane** | **Live demo** (script below), then "verify without trusting anyone" |
| 6:30 – 7:30 | 9 – 10 | **Abderaouf** | Testing, deployment, trade-offs |
| 7:30 – 8:00 | 11 | **Abderrahmane** | Takeaways, open for questions |

Each speaker hands off with one line: "…and Abderaouf will show how the contract enforces this."

---

## Before You Present (Checklist)

- [ ] `cd frontend && npm run dev` is running; http://localhost:5173 is open. (Or use the deployed site URL if you host it.)
- [ ] MetaMask is unlocked, on the **SRIR Deployer** account, and **Sepolia is selected for localhost:5173** (check the small network button at the bottom of MetaMask).
- [ ] At least 0.01 SepoliaETH on the deployer account.
- [ ] A **fresh, never-registered** file is ready, e.g. `release-v2.0.0.zip`. Duplicates are rejected, so use a new file for every rehearsal.
- [ ] A second copy of the same file: `release-v2.0.0-TAMPERED.zip` (see "Making the tampered copy" below).
- [ ] Browser tabs open, in order: **(1)** the DApp Verify page, **(2)** Etherscan:
  https://sepolia.etherscan.io/address/0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196
- [ ] A terminal is open in the project root (for the CLI moment), font size enlarged.
- [ ] The **backup recording** is on the desktop, ready to play.
- [ ] Phone hotspot available in case the room Wi-Fi blocks RPC calls.

### Making the tampered copy

Any file works. Easiest: use a `.txt` or `.zip`, copy it, and change **one byte**:

```powershell
Copy-Item release-v2.0.0.zip release-v2.0.0-TAMPERED.zip
Add-Content release-v2.0.0-TAMPERED.zip "x"     # appends one byte
```

---

## Live Demo (3:30 – 6:30): Abderrahmane

**Say first:** "I'm a maintainer about to publish version 2.0.0."

1. **Register (≈ 60 s)**
   - Go to **Register**. Drop `release-v2.0.0.zip`. Point at the hash: "This keccak-256 hash was computed in my browser; the file never leaves my machine."
   - Version `v2.0.0`. Keep **Sign this release** checked. Submit.
   - MetaMask popup 1 (**signature**): "First I sign the release with my private key. This is free, no gas."
   - MetaMask popup 2 (**transaction**): "Then I publish it on-chain." Confirm.
   - While it mines (~15 s): "Only addresses holding MAINTAINER_ROLE can do this. The contract also checks my signature with ECDSA."

2. **Verify the original (≈ 30 s)**
   - **Disconnect the wallet** first (or say: "I could do this with no wallet at all").
   - Go to **Verify**. Drop `release-v2.0.0.zip` → green **Authentic**, with **valid signature**.
   - "Any visitor can do this. It's a free read-only call: no wallet, no gas, no account."

3. **The tamper moment (≈ 30 s)** *(the most important part, so slow down)*
   - "Now imagine an attacker compromised our download server and modified the file. Even one byte."
   - Drop `release-v2.0.0-TAMPERED.zip` → red **Integrity check failed**.
   - "The attacker can change the file and the hash on *their* server, but not the hash on the blockchain."

4. **Revoke (≈ 40 s)**
   - Reconnect the wallet. Go to **History**, find `v2.0.0`, click **Revoke**, reason: `Demo: signing key leaked`. Confirm in MetaMask.
   - Back to **Verify**, drop the original file → amber **Revoked**, with the reason.
   - "Notice: we didn't delete it. The registry is append-only. History is never erased, only flagged."

5. **Trust nothing, not even our website (≈ 20 s)**
   - Switch to the terminal:
     ```
     node scripts/verify-file.js release-v2.0.0.zip --rpc https://ethereum-sepolia-rpc.publicnode.com
     ```
   - "If our website were hacked too, users can verify with a 90-line script and any public node." Show the Etherscan tab: "And every registration is a public event anyone can audit."

**If something breaks:** say "Testnets can be slow, so let me show you the recording," and play the backup. Don't debug live.

---

## Likely Questions

| Question | Answer |
|----------|--------|
| What if a maintainer's key is stolen? | The admin revokes their `MAINTAINER_ROLE` immediately and maintainers revoke any releases the attacker registered. Revocation is visible to every verifier. |
| Why not just use HTTPS / a signed GPG file? | HTTPS protects the transfer, not the server's content. GPG works but needs key distribution; here the trusted maintainer list is public and on-chain, and history is append-only. |
| Why keccak-256 and not SHA-256? | Native in the EVM and ethers.js, so the browser, CLI, and contract all use the same function. Either would be secure; consistency is what matters. |
| What does it cost? | Verifying is free. Registering costs one transaction, around 0.001 test ETH on Sepolia. We keep strings short and long metadata off-chain (IPFS). |
| Can the admin delete or edit a release? | No. There is no update or delete function. Even the admin can only flag (revoke). |
| Why does `registerSignedRelease` let anyone submit? | So a CI bot can publish without holding a key. Authority comes from the signature, which must come from a maintainer. The digest binds contract, chain, hash, version, and metadata, so it can't be replayed or relabeled. |
| Is the data private? | No. Everything on-chain is public. That's the point: anyone can audit the release history. |
