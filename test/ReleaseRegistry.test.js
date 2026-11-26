const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReleaseRegistry", function () {
  let registry;
  let admin, maintainer, visitor;
  const sampleHash = ethers.keccak256(ethers.toUtf8Bytes("sample-file-bytes"));
  const sampleHash2 = ethers.keccak256(ethers.toUtf8Bytes("sample-file-bytes-2"));
  const sampleHash3 = ethers.keccak256(ethers.toUtf8Bytes("sample-file-bytes-3"));
  const MAINTAINER_ROLE = ethers.keccak256(ethers.toUtf8Bytes("MAINTAINER_ROLE"));
  const DEFAULT_ADMIN_ROLE = ethers.ZeroHash;

  beforeEach(async function () {
    [admin, maintainer, visitor] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ReleaseRegistry");
    registry = await Factory.deploy();

    // Admin grants the maintainer role to a second account
    await registry.grantRole(MAINTAINER_ROLE, maintainer.address);
  });

  // ── Registration ──────────────────────────────────────────────────────

  describe("Registration", function () {
    it("should let a maintainer register a release", async function () {
      await expect(
        registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "ipfs://bafy-metadata-cid")
      )
        .to.emit(registry, "ReleaseRegistered")
        .withArgs(sampleHash, "v1.0.0", maintainer.address, (t) => t > 0);

      const rel = await registry.verifyRelease(sampleHash);
      expect(rel.hash).to.equal(sampleHash);
      expect(rel.version).to.equal("v1.0.0");
      expect(rel.author).to.equal(maintainer.address);
      expect(rel.metadataURI).to.equal("ipfs://bafy-metadata-cid");
      expect(rel.revoked).to.equal(false);
      expect(rel.revocationReason).to.equal("");
      expect(rel.timestamp).to.be.greaterThan(0n);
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
      ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });

    it("should reject registration with a zero hash", async function () {
      await expect(
        registry.connect(maintainer).registerRelease(ethers.ZeroHash, "v1.0.0", "")
      ).to.be.revertedWith("Release hash cannot be zero");
    });

    it("should reject registration with an empty version", async function () {
      await expect(
        registry.connect(maintainer).registerRelease(sampleHash, "", "")
      ).to.be.revertedWith("Version cannot be empty");
    });
  });

  // ── Revocation ────────────────────────────────────────────────────────

  describe("Revocation", function () {
    beforeEach(async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "ipfs://initial-meta");
    });

    it("should let a maintainer revoke a release", async function () {
      await expect(
        registry
          .connect(maintainer)
          .revokeRelease(sampleHash, "critical security vulnerability found")
      )
        .to.emit(registry, "ReleaseRevoked")
        .withArgs(sampleHash, maintainer.address, "critical security vulnerability found", (t) => t > 0);

      const rel = await registry.verifyRelease(sampleHash);
      expect(rel.revoked).to.equal(true);
      expect(rel.revocationReason).to.equal("critical security vulnerability found");
      expect(rel.version).to.equal("v1.0.0"); // version and other fields remain intact (append-only)
      expect(rel.metadataURI).to.equal("ipfs://initial-meta");
    });

    it("should reject revocation from a non-maintainer", async function () {
      await expect(
        registry.connect(visitor).revokeRelease(sampleHash, "malicious revoke attempt")
      ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });

    it("should reject revoking an unknown hash", async function () {
      const unknownHash = ethers.keccak256(ethers.toUtf8Bytes("unknown-file"));
      await expect(
        registry.connect(maintainer).revokeRelease(unknownHash, "reason")
      ).to.be.revertedWith("Release not found");
    });

    it("should reject double revocation", async function () {
      await registry.connect(maintainer).revokeRelease(sampleHash, "first revocation");
      await expect(
        registry.connect(maintainer).revokeRelease(sampleHash, "second revocation")
      ).to.be.revertedWith("Already revoked");
    });

    it("should reject revocation with an empty reason", async function () {
      await expect(
        registry.connect(maintainer).revokeRelease(sampleHash, "")
      ).to.be.revertedWith("Revocation reason cannot be empty");
    });
  });

  // ── Verification (read-only) ─────────────────────────────────────────

  describe("Verification (read-only)", function () {
    it("should return an empty struct for an unknown hash", async function () {
      const unknownHash = ethers.keccak256(ethers.toUtf8Bytes("unregistered"));
      const rel = await registry.verifyRelease(unknownHash);
      expect(rel.timestamp).to.equal(0n);
      expect(rel.version).to.equal("");
      expect(rel.author).to.equal(ethers.ZeroAddress);
      expect(rel.revoked).to.equal(false);
    });

    it("should return full details for active and revoked releases", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "ipfs://notes");
      let rel = await registry.verifyRelease(sampleHash);
      expect(rel.revoked).to.equal(false);
      expect(rel.version).to.equal("v1.0.0");

      await registry.connect(maintainer).revokeRelease(sampleHash, "cve-2026-9999");
      rel = await registry.verifyRelease(sampleHash);
      expect(rel.revoked).to.equal(true);
      expect(rel.revocationReason).to.equal("cve-2026-9999");
    });
  });

  // ── Pagination and Batch Queries ──────────────────────────────────────

  describe("Pagination & Batch Queries", function () {
    it("should return empty array from getAllReleases when registry is empty", async function () {
      const all = await registry.getAllReleases();
      expect(all.length).to.equal(0);
      expect(await registry.getReleaseCount()).to.equal(0n);
    });

    it("should track release count and allow indexed access via getReleaseAt", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
      await registry.connect(maintainer).registerRelease(sampleHash2, "v2.0.0", "");

      expect(await registry.getReleaseCount()).to.equal(2n);

      const first = await registry.getReleaseAt(0);
      expect(first.version).to.equal("v1.0.0");
      expect(first.hash).to.equal(sampleHash);

      const second = await registry.getReleaseAt(1);
      expect(second.version).to.equal("v2.0.0");
      expect(second.hash).to.equal(sampleHash2);
    });

    it("should revert getReleaseAt when index is out of bounds", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
      await expect(registry.getReleaseAt(1)).to.be.revertedWith("Index out of bounds");
      await expect(registry.getReleaseAt(99)).to.be.revertedWith("Index out of bounds");
    });

    it("should return all releases in a single call via getAllReleases", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "meta1");
      await registry.connect(maintainer).registerRelease(sampleHash2, "v2.0.0", "meta2");
      await registry.connect(maintainer).registerRelease(sampleHash3, "v3.0.0", "meta3");

      const all = await registry.getAllReleases();
      expect(all.length).to.equal(3);
      expect(all[0].version).to.equal("v1.0.0");
      expect(all[1].version).to.equal("v2.0.0");
      expect(all[2].version).to.equal("v3.0.0");
    });

    it("should return properly sliced releases via getReleasesPaginated", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
      await registry.connect(maintainer).registerRelease(sampleHash2, "v2.0.0", "");
      await registry.connect(maintainer).registerRelease(sampleHash3, "v3.0.0", "");

      // Page 1: offset 0, limit 2
      const page1 = await registry.getReleasesPaginated(0, 2);
      expect(page1.length).to.equal(2);
      expect(page1[0].version).to.equal("v1.0.0");
      expect(page1[1].version).to.equal("v2.0.0");

      // Page 2: offset 2, limit 2 (only 1 item remaining)
      const page2 = await registry.getReleasesPaginated(2, 2);
      expect(page2.length).to.equal(1);
      expect(page2[0].version).to.equal("v3.0.0");

      // Boundary: offset exceeds total
      const emptyPage = await registry.getReleasesPaginated(5, 10);
      expect(emptyPage.length).to.equal(0);

      // Boundary: limit is 0
      const zeroLimitPage = await registry.getReleasesPaginated(0, 0);
      expect(zeroLimitPage.length).to.equal(0);
    });
  });

  // ── Signed Releases (ECDSA signature metadata) ────────────────────────

  describe("Signed Releases", function () {
    // Same formula the frontend and CLI use — must match the contract exactly.
    async function digestFor(hash, version, uri) {
      const { chainId } = await ethers.provider.getNetwork();
      return ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "bytes32", "string", "string"],
          [await registry.getAddress(), chainId, hash, version, uri]
        )
      );
    }

    async function sign(signer, hash, version, uri) {
      return signer.signMessage(ethers.getBytes(await digestFor(hash, version, uri)));
    }

    it("should compute the same digest off-chain and on-chain", async function () {
      expect(await registry.releaseDigest(sampleHash, "v1.0.0", "ipfs://x")).to.equal(
        await digestFor(sampleHash, "v1.0.0", "ipfs://x")
      );
    });

    it("should register a release signed by a maintainer, even if relayed by someone else", async function () {
      const sig = await sign(maintainer, sampleHash, "v1.0.0", "ipfs://x");

      // A non-maintainer (e.g. a CI bot) submits the maintainer's signature
      await expect(
        registry.connect(visitor).registerSignedRelease(sampleHash, "v1.0.0", "ipfs://x", sig)
      )
        .to.emit(registry, "ReleaseRegistered")
        .withArgs(sampleHash, "v1.0.0", maintainer.address, (t) => t > 0);

      const rel = await registry.verifyRelease(sampleHash);
      expect(rel.author).to.equal(maintainer.address); // signer, not the relayer
      expect(rel.signature).to.equal(sig);

      // Anyone can re-check the stored signature independently
      const recovered = ethers.verifyMessage(
        ethers.getBytes(await digestFor(rel.hash, rel.version, rel.metadataURI)),
        rel.signature
      );
      expect(recovered).to.equal(maintainer.address);
    });

    it("should reject a signature from a non-maintainer", async function () {
      const sig = await sign(visitor, sampleHash, "v1.0.0", "");
      await expect(
        registry.connect(visitor).registerSignedRelease(sampleHash, "v1.0.0", "", sig)
      ).to.be.revertedWith("Signer is not a maintainer");
    });

    it("should reject a signature reused with a different version label", async function () {
      const sig = await sign(maintainer, sampleHash, "v1.0.0", "");
      // Tampering with the version changes the digest → recovers a random address
      await expect(
        registry.connect(visitor).registerSignedRelease(sampleHash, "v9.9.9", "", sig)
      ).to.be.revertedWith("Signer is not a maintainer");
    });

    it("should reject a malformed signature", async function () {
      await expect(
        registry.connect(visitor).registerSignedRelease(sampleHash, "v1.0.0", "", "0x1234")
      ).to.be.revertedWithCustomError(registry, "ECDSAInvalidSignatureLength");
    });

    it("should still enforce duplicate protection for signed releases", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
      const sig = await sign(maintainer, sampleHash, "v1.0.1", "");
      await expect(
        registry.connect(maintainer).registerSignedRelease(sampleHash, "v1.0.1", "", sig)
      ).to.be.revertedWith("Hash already registered");
    });

    it("should store an empty signature for unsigned releases", async function () {
      await registry.connect(maintainer).registerRelease(sampleHash, "v1.0.0", "");
      const rel = await registry.verifyRelease(sampleHash);
      expect(rel.signature).to.equal("0x");
    });
  });

  // ── Access Control ────────────────────────────────────────────────────

  describe("Access Control", function () {
    it("should let admin grant and revoke the maintainer role", async function () {
      // Grant to visitor
      await registry.grantRole(MAINTAINER_ROLE, visitor.address);
      expect(await registry.hasRole(MAINTAINER_ROLE, visitor.address)).to.equal(true);

      // Visitor can now register
      await registry.connect(visitor).registerRelease(sampleHash, "v1.0.0", "");
      const rel = await registry.verifyRelease(sampleHash);
      expect(rel.author).to.equal(visitor.address);

      // Revoke from visitor
      await registry.revokeRole(MAINTAINER_ROLE, visitor.address);
      expect(await registry.hasRole(MAINTAINER_ROLE, visitor.address)).to.equal(false);

      // Visitor can no longer register
      await expect(
        registry.connect(visitor).registerRelease(sampleHash2, "v2.0.0", "")
      ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });

    it("should reject non-admin attempting to grant maintainer role", async function () {
      await expect(
        registry.connect(visitor).grantRole(MAINTAINER_ROLE, visitor.address)
      ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });

    it("should reject non-admin attempting to revoke maintainer role", async function () {
      await expect(
        registry.connect(visitor).revokeRole(MAINTAINER_ROLE, maintainer.address)
      ).to.be.revertedWithCustomError(registry, "AccessControlUnauthorizedAccount");
    });
  });
});
