#!/usr/bin/env node
/**
 * Independent command-line verifier.
 *
 * Hashes a local file and checks it directly against the on-chain registry —
 * no website, no wallet, no trust in anyone's server. This is the strongest
 * form of the integrity argument: even our own frontend could be compromised,
 * so a user can verify with nothing but this script and a public RPC node.
 *
 * Usage:
 *   node scripts/verify-file.js <file> [--rpc <url>] [--address <0x...>]
 *
 * Defaults: RPC from $RPC_URL (or http://127.0.0.1:8545), contract address
 * from frontend/src/contracts/contractAddress.json for that chain.
 *
 * Exit codes: 0 = authentic, 1 = revoked, 2 = unknown/tampered, 3 = error
 */
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const ABI = [
  "function verifyRelease(bytes32) view returns (tuple(bytes32 hash, string version, address author, uint256 timestamp, string metadataURI, bool revoked, string revocationReason, bytes signature))",
];

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const file = process.argv[2];
  if (!file || file.startsWith("--")) {
    console.error("Usage: node scripts/verify-file.js <file> [--rpc <url>] [--address <0x...>]");
    process.exit(3);
  }

  const rpcUrl = arg("--rpc") || process.env.RPC_URL || "http://127.0.0.1:8545";
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const { chainId } = await provider.getNetwork();

  let address = arg("--address");
  if (!address) {
    const book = JSON.parse(
      fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "contracts", "contractAddress.json"), "utf8")
    );
    address = book[chainId.toString()] || book.default;
  }

  // Same hashing scheme as the frontend: keccak256 over the raw file bytes
  const hash = ethers.keccak256(fs.readFileSync(file));
  const registry = new ethers.Contract(address, ABI, provider);
  const r = await registry.verifyRelease(hash);

  console.log(`File:      ${path.basename(file)}`);
  console.log(`keccak256: ${hash}`);
  console.log(`Registry:  ${address} (chain ${chainId})\n`);

  if (r.timestamp === 0n) {
    console.log("✗ UNKNOWN — no release with this hash exists. The file may be tampered with.");
    process.exit(2);
  }

  console.log(`Version:   ${r.version}`);
  console.log(`Author:    ${r.author}`);
  console.log(`Date:      ${new Date(Number(r.timestamp) * 1000).toISOString()}`);

  if (r.signature !== "0x") {
    // Re-derive the signed digest locally and recover the signer ourselves
    const digest = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "bytes32", "string", "string"],
        [address, chainId, r.hash, r.version, r.metadataURI]
      )
    );
    const signer = ethers.verifyMessage(ethers.getBytes(digest), r.signature);
    const ok = signer === r.author;
    console.log(`Signature: ${ok ? "✓ valid" : "✗ INVALID"} (signed by ${signer})`);
  } else {
    console.log("Signature: (unsigned release)");
  }

  if (r.revoked) {
    console.log(`\n⚠ REVOKED — reason: "${r.revocationReason}". Do not use this file.`);
    process.exit(1);
  }

  console.log("\n✓ AUTHENTIC — this file matches an active on-chain release.");
  process.exit(0);
}

main().catch((e) => {
  console.error("Error:", e.shortMessage || e.message);
  process.exit(3);
});
