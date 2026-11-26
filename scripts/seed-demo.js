/**
 * Seeds the registry with demo data for rehearsing the presentation.
 *
 *   npx hardhat run scripts/seed-demo.js --network localhost
 *
 * Creates in demo/:
 *   app-v1.0.0.txt           → registered + signed       (verify → AUTHENTIC)
 *   app-v1.0.0-TAMPERED.txt  → same file, one byte off  (verify → UNKNOWN)
 *   app-v0.9.0.txt           → registered, then revoked  (verify → REVOKED)
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const { ethers } = hre;
  const [maintainer] = await ethers.getSigners();
  const { chainId } = await ethers.provider.getNetwork();
  const book = require("../frontend/src/contracts/contractAddress.json");
  const address = book[chainId.toString()] || book.default;
  const registry = await ethers.getContractAt("ReleaseRegistry", address);

  const dir = path.join(__dirname, "..", "demo");
  fs.mkdirSync(dir, { recursive: true });
  const write = (name, content) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, content);
    return ethers.keccak256(fs.readFileSync(p));
  };

  const original = "MyApp v1.0.0 — official release build\nchecksum me!\n";
  const h1 = write("app-v1.0.0.txt", original);
  write("app-v1.0.0-TAMPERED.txt", original.replace("!", "?")); // one byte changed
  const h0 = write("app-v0.9.0.txt", "MyApp v0.9.0 — contains a known backdoor\n");

  // Signed release: maintainer signs the digest off-chain, then submits
  const digest = await registry.releaseDigest(h1, "v1.0.0", "");
  const sig = await maintainer.signMessage(ethers.getBytes(digest));
  await (await registry.registerSignedRelease(h1, "v1.0.0", "", sig)).wait();
  console.log(`Registered (signed) v1.0.0  ${h1}`);

  await (await registry.registerRelease(h0, "v0.9.0", "")).wait();
  await (await registry.revokeRelease(h0, "CVE-2026-0001: supply-chain backdoor")).wait();
  console.log(`Registered + revoked v0.9.0 ${h0}`);

  console.log(`\nDemo files written to ${dir}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
