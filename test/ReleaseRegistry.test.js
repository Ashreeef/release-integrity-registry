const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReleaseRegistry", function () {
  let registry;
  let admin, maintainer, visitor;
  const sampleHash = ethers.keccak256(ethers.toUtf8Bytes("sample-file-bytes"));
  const MAINTAINER_ROLE = ethers.keccak256(ethers.toUtf8Bytes("MAINTAINER_ROLE"));

  beforeEach(async function () {
    [admin, maintainer, visitor] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ReleaseRegistry");
    registry = await Factory.deploy();

    // Admin grants the maintainer role to a second account
    await registry.grantRole(MAINTAINER_ROLE, maintainer.address);
  });

  // ── Registration ──────────────────────────────────────────────────────

  it("should let a maintainer register a release", async function () {
    await expect(
      registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "")
    )
      .to.emit(registry, "ReleaseRegistered")
      .withArgs(sampleHash, "v1.0.0", maintainer.address, (t) => t > 0);

    const rel = await registry.verifyRelease(sampleHash);
    expect(rel.version).to.equal("v1.0.0");
    expect(rel.author).to.equal(maintainer.address);
    expect(rel.revoked).to.equal(false);
  });

  it("should reject duplicate hashes", async function () {
    await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
    await expect(
      registry.connect(maintainer).registerRelease(sampleHash, "v1.0.1", "")
    ).to.be.revertedWith("Hash already registered");
  });

  it("should reject registration from a non-maintainer", async function () {
    await expect(
      registry.connect(visitor).registerRelease(sampleHash, "v1.0.0", "")
    ).to.be.reverted;
  });

  // ── Revocation ────────────────────────────────────────────────────────

  it("should let a maintainer revoke a release", async function () {
    await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
    await expect(
      registry
        .connect(maintainer)
        .revokeRelease(sampleHash, "compromised build")
    )
      .to.emit(registry, "ReleaseRevoked")
      .withArgs(sampleHash, maintainer.address, "compromised build", (t) => t > 0);

    const rel = await registry.verifyRelease(sampleHash);
    expect(rel.revoked).to.equal(true);
    expect(rel.revocationReason).to.equal("compromised build");
  });

  it("should reject revoking an unknown hash", async function () {
    const unknownHash = ethers.keccak256(ethers.toUtf8Bytes("unknown"));
    await expect(
      registry.connect(maintainer).revokeRelease(unknownHash, "reason")
    ).to.be.revertedWith("Release not found");
  });

  it("should reject double revocation", async function () {
    await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
    await registry.connect(maintainer).revokeRelease(sampleHash, "first");
    await expect(
      registry.connect(maintainer).revokeRelease(sampleHash, "second")
    ).to.be.revertedWith("Already revoked");
  });

  // ── Verification (read-only) ─────────────────────────────────────────

  it("should return an empty struct for an unknown hash", async function () {
    const unknownHash = ethers.keccak256(ethers.toUtf8Bytes("nope"));
    const rel = await registry.verifyRelease(unknownHash);
    expect(rel.timestamp).to.equal(0n);
  });

  // ── Pagination helpers ────────────────────────────────────────────────

  it("should track release count and allow indexed access", async function () {
    const h1 = ethers.keccak256(ethers.toUtf8Bytes("file-1"));
    const h2 = ethers.keccak256(ethers.toUtf8Bytes("file-2"));

    await registry.connect(maintainer).registerRelease(h1, "v1.0.0", "");
    await registry.connect(maintainer).registerRelease(h2, "v2.0.0", "");

    expect(await registry.getReleaseCount()).to.equal(2n);

    const first = await registry.getReleaseAt(0);
    expect(first.version).to.equal("v1.0.0");

    const second = await registry.getReleaseAt(1);
    expect(second.version).to.equal("v2.0.0");
  });

  // ── Access control ────────────────────────────────────────────────────

  it("should let admin grant and revoke the maintainer role", async function () {
    await registry.grantRole(MAINTAINER_ROLE, visitor.address);
    await registry.connect(visitor).registerRelease(sampleHash, "v1.0.0", "");

    await registry.revokeRole(MAINTAINER_ROLE, visitor.address);
    const h2 = ethers.keccak256(ethers.toUtf8Bytes("file-2"));
    await expect(
      registry.connect(visitor).registerRelease(h2, "v2.0.0", "")
    ).to.be.reverted;
  });
});
