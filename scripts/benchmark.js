/**
 * Reproducible evaluation for the report.
 *
 *   npx hardhat run scripts/benchmark.js
 *
 * 1. Hashing throughput  keccak-256 (our scheme, pure JS) vs SHA-256 (native)
 * 2. Avalanche effect    bits changed in the digest when ONE input bit flips
 * 3. Gas costs           every state-changing operation, incl. an IPFS CID
 * 4. Live Sepolia        verifyRelease() latency and the finality lag
 *                        (read-only: costs nothing, needs internet)
 */
const hre = require("hardhat");
const crypto = require("crypto");
const { ethers } = hre;

const SEPOLIA_RPC = process.env.BENCH_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const REGISTRY = "0x8c9e38C665bFaEA0622faC61cC57dbA6494A1196";
const KNOWN_HASH = "0xf211e53192fdc8171580c74bb20235b865a0afb5daed730b49b32a752d5cf3f1"; // v1.0.0

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;

function popcount(hexA, hexB) {
  const a = Buffer.from(hexA.slice(2), "hex"), b = Buffer.from(hexB.slice(2), "hex");
  let bits = 0;
  for (let i = 0; i < a.length; i++) { let x = a[i] ^ b[i]; while (x) { bits += x & 1; x >>= 1; } }
  return bits;
}

async function hashing() {
  console.log("\n== 1. Hashing throughput (median of 3 runs) ==");
  console.log("size    keccak-256 (JS)        SHA-256 (native)");
  for (const mb of [1, 10, 50]) {
    const buf = crypto.randomBytes(mb * 1024 * 1024);
    const k = [], s = [];
    for (let r = 0; r < 3; r++) {
      let t = process.hrtime.bigint(); ethers.keccak256(buf); k.push(ms(t));
      t = process.hrtime.bigint(); crypto.createHash("sha256").update(buf).digest(); s.push(ms(t));
    }
    const km = median(k), sm = median(s);
    console.log(`${String(mb).padStart(3)} MB  ${km.toFixed(0).padStart(6)} ms (${(mb / (km / 1000)).toFixed(0).padStart(4)} MB/s)   ${sm.toFixed(0).padStart(5)} ms (${(mb / (sm / 1000)).toFixed(0).padStart(5)} MB/s)`);
  }
}

function avalanche() {
  console.log("\n== 2. Avalanche effect: flip 1 random bit of a 64 KiB file ==");
  const N = 1000, diffs = [];
  let detected = 0;
  for (let i = 0; i < N; i++) {
    const f = crypto.randomBytes(64 * 1024);
    const h1 = ethers.keccak256(f);
    const pos = crypto.randomInt(f.length * 8);
    f[pos >> 3] ^= 1 << (pos & 7);
    const h2 = ethers.keccak256(f);
    if (h1 !== h2) detected++;
    diffs.push(popcount(h1, h2));
  }
  const mean = diffs.reduce((a, b) => a + b, 0) / N;
  console.log(`trials: ${N}, detected: ${detected}/${N}`);
  console.log(`digest bits changed: mean ${mean.toFixed(1)}/256 (${(mean / 2.56).toFixed(1)}%), min ${Math.min(...diffs)}, max ${Math.max(...diffs)}`);
}

async function gas() {
  console.log("\n== 3. Gas costs (Hardhat network, Cancun, optimizer 200 runs) ==");
  const [admin, maint, relayer] = await ethers.getSigners();
  const F = await ethers.getContractFactory("ReleaseRegistry");
  const r = await F.deploy();
  const dep = await r.deploymentTransaction().wait();
  const rows = [["deploy", dep.gasUsed]];
  const cid = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"; // 66 chars
  const h = (s) => ethers.keccak256(ethers.toUtf8Bytes(s));
  const g = async (label, p) => rows.push([label, (await (await p).wait()).gasUsed]);

  await g("grantRole(MAINTAINER)", r.grantRole(await r.MAINTAINER_ROLE(), maint.address));
  await g("registerRelease (no metadata)", r.connect(maint).registerRelease(h("a"), "v1.0.0", ""));
  await g("registerRelease (IPFS CID)", r.connect(maint).registerRelease(h("b"), "v1.0.1", cid));
  const d = await r.releaseDigest(h("c"), "v1.0.2", "");
  const sig = await maint.signMessage(ethers.getBytes(d));
  await g("registerSignedRelease (relayed)", r.connect(relayer).registerSignedRelease(h("c"), "v1.0.2", "", sig));
  await g("revokeRelease", r.connect(maint).revokeRelease(h("a"), "CVE-2026-0001: backdoor"));
  await g("revokeRole(MAINTAINER)", r.revokeRole(await r.MAINTAINER_ROLE(), maint.address));
  for (const [l, v] of rows) console.log(`${l.padEnd(34)} ${v.toString().padStart(9)} gas`);
  console.log(`${"verifyRelease (view call)".padEnd(34)} ${"0".padStart(9)} gas`);
}

async function live() {
  console.log(`\n== 4. Live Sepolia (${SEPOLIA_RPC}) ==`);
  const p = new ethers.JsonRpcProvider(SEPOLIA_RPC, 11155111, { staticNetwork: true });
  const reg = new ethers.Contract(REGISTRY, ["function verifyRelease(bytes32) view returns (tuple(bytes32,string,address,uint256,string,bool,string,bytes))"], p);
  await reg.verifyRelease(KNOWN_HASH); // warm-up (TLS handshake)
  const lat = [];
  for (let i = 0; i < 30; i++) {
    const t = process.hrtime.bigint();
    await reg.verifyRelease(i % 2 ? KNOWN_HASH : ethers.hexlify(crypto.randomBytes(32)));
    lat.push(ms(t));
  }
  console.log(`verifyRelease latency over 30 calls: median ${median(lat).toFixed(0)} ms, p90 ${pct(lat, 0.9).toFixed(0)} ms, max ${Math.max(...lat).toFixed(0)} ms`);

  const [head, fin] = await Promise.all([p.getBlock("latest"), p.getBlock("finalized")]);
  const older = await p.getBlock(head.number - 100);
  const blockTime = (head.timestamp - older.timestamp) / 100;
  console.log(`block time (last 100 blocks): ${blockTime.toFixed(1)} s`);
  console.log(`finality lag: ${head.number - fin.number} blocks = ${((head.timestamp - fin.timestamp) / 60).toFixed(1)} min behind head`);
}

(async () => {
  await hashing();
  avalanche();
  await gas();
  try { await live(); } catch (e) { console.log("live Sepolia section skipped:", e.shortMessage || e.message); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
