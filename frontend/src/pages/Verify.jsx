import React, { useState } from "react";
import { useWeb3, TARGET_CHAIN_ID } from "../context/Web3Context";
import { recoverReleaseSigner } from "../utils/hash";
import FileDropzone from "../components/FileDropzone";
import StatusBadge from "../components/StatusBadge";
import { HashDisplay, AddressDisplay } from "../components/HashDisplay";
import Alert from "../components/Alert";
import {
  CheckCircleIcon,
  XCircleIcon,
  AlertTriangleIcon,
  ShieldIcon,
  SearchIcon,
  TerminalIcon,
  RefreshCwIcon,
  ExternalLinkIcon,
} from "../components/Icons";

export default function Verify() {
  const { readContract, contractAddress, networkName } = useWeb3();

  const [activeTab, setActiveTab] = useState("file"); // "file" | "hash"
  const [manualHash, setManualHash] = useState("");
  const [currentHash, setCurrentHash] = useState(null);
  const [currentFile, setCurrentFile] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const [error, setError] = useState(null);

  const performVerification = async (hashToVerify, fileObj = null) => {
    if (!hashToVerify || !hashToVerify.startsWith("0x") || hashToVerify.length !== 66) {
      setError("Invalid Keccak-256 hash. Must be a 32-byte hex string (0x followed by 64 hex characters).");
      return;
    }

    setIsVerifying(true);
    setError(null);
    setVerificationResult(null);
    setCurrentHash(hashToVerify);
    if (fileObj) setCurrentFile(fileObj);

    try {
      if (!readContract) {
        throw new Error("Blockchain read contract is not initialized. Check network connection.");
      }

      // Read-only query (zero gas, no wallet required)
      const release = await readContract.verifyRelease(hashToVerify);

      // Check if found (timestamp > 0)
      const timestampNum = Number(release.timestamp);
      // Re-check the maintainer's signature locally (not trusting the contract's word)
      const signer = recoverReleaseSigner(contractAddress, TARGET_CHAIN_ID, release);
      const signature = release.signature && release.signature !== "0x"
        ? { signer, valid: signer !== null && signer.toLowerCase() === release.author.toLowerCase() }
        : null;
      if (timestampNum === 0) {
        setVerificationResult({
          status: "NOT_FOUND",
          hash: hashToVerify,
        });
      } else if (release.revoked) {
        setVerificationResult({
          status: "REVOKED",
          hash: hashToVerify,
          version: release.version,
          author: release.author,
          timestamp: timestampNum,
          metadataURI: release.metadataURI,
          revocationReason: release.revocationReason,
          signature,
        });
      } else {
        setVerificationResult({
          status: "MATCH",
          hash: hashToVerify,
          version: release.version,
          author: release.author,
          timestamp: timestampNum,
          metadataURI: release.metadataURI,
          signature,
        });
      }
    } catch (err) {
      console.error("Verification query error:", err);
      setError(err.message || "Failed to query the blockchain registry.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleFileHashed = (file, hash) => {
    performVerification(hash, file);
  };

  const handleReset = () => {
    setCurrentFile(null);
    setCurrentHash(null);
    setVerificationResult(null);
    setError(null);
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    performVerification(manualHash.trim(), null);
  };

  const formatDate = (unixSeconds) => {
    if (!unixSeconds) return "—";
    return new Date(unixSeconds * 1000).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">
          <ShieldIcon size={28} style={{ color: "var(--accent)" }} />
          Verify Release Integrity
        </h1>
        <p className="page-subtitle">
          Cryptographically verify software downloads against the append-only on-chain ledger.
          Hashing occurs purely in your browser; no wallet connection or gas fees required.
        </p>
      </div>

      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        <button
          type="button"
          className={`btn ${activeTab === "file" ? "btn-secondary" : ""}`}
          onClick={() => setActiveTab("file")}
          style={{
            borderColor: activeTab === "file" ? "var(--accent)" : "transparent",
            color: activeTab === "file" ? "var(--text-primary)" : "var(--text-secondary)",
          }}
        >
          Verify by File Upload
        </button>
        <button
          type="button"
          className={`btn ${activeTab === "hash" ? "btn-secondary" : ""}`}
          onClick={() => setActiveTab("hash")}
          style={{
            borderColor: activeTab === "hash" ? "var(--accent)" : "transparent",
            color: activeTab === "hash" ? "var(--text-primary)" : "var(--text-secondary)",
          }}
        >
          Verify by Hash String
        </button>
      </div>

      <div className="card">
        {activeTab === "file" ? (
          <div>
            <FileDropzone onFileHashed={handleFileHashed} onReset={handleReset} />
          </div>
        ) : (
          <form onSubmit={handleManualSearch}>
            <div className="form-group">
              <label className="form-label">Keccak-256 Release Hash (bytes32 hex)</label>
              <div style={{ display: "flex", gap: "0.75rem" }}>
                <input
                  type="text"
                  className="form-input font-mono"
                  placeholder="0x..."
                  value={manualHash}
                  onChange={(e) => setManualHash(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!manualHash || isVerifying}
                >
                  <SearchIcon size={16} />
                  {isVerifying ? "Verifying..." : "Query On-Chain"}
                </button>
              </div>
              <div className="form-helper">
                Paste the 66-character hex checksum (with leading 0x) to look up directly.
              </div>
            </div>
          </form>
        )}

        {error && (
          <div style={{ marginTop: "1.5rem" }}>
            <Alert type="danger" title="Verification Error">
              {error}
            </Alert>
          </div>
        )}

        {isVerifying && (
          <div style={{ padding: "2.5rem 1rem", textAlign: "center" }}>
            <RefreshCwIcon size={24} className="spin" style={{ color: "var(--accent)", margin: "0 auto 0.75rem" }} />
            <div style={{ fontWeight: 600 }}>Querying Blockchain Ledger</div>
            <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
              Calling <span className="code-pill">verifyRelease({currentHash?.slice(0, 10)}...)</span> on {networkName}
            </div>
          </div>
        )}

        {/* Verification Result Display */}
        {verificationResult && !isVerifying && (
          <div>
            {verificationResult.status === "MATCH" && (
              <div className="verification-result match">
                <div className="verification-header">
                  <div className="verification-icon">
                    <CheckCircleIcon size={28} />
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <h2 style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--status-success)" }}>
                        AUTHENTIC & VERIFIED
                      </h2>
                      <StatusBadge status="active" label="VALID RELEASE" />
                    </div>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginTop: "0.2rem" }}>
                      The file's computed Keccak-256 matches an active on-chain release record. No tampering detected.
                    </p>
                  </div>
                </div>

                <div className="verification-meta-grid">
                  <div className="verification-meta-item">
                    <span className="meta-label">Release Version</span>
                    <span className="meta-value" style={{ fontSize: "1.1rem", fontWeight: 600 }}>
                      {verificationResult.version}
                    </span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Author Address</span>
                    <span className="meta-value">
                      <AddressDisplay address={verificationResult.author} truncate={false} />
                    </span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Registered Timestamp</span>
                    <span className="meta-value">
                      {formatDate(verificationResult.timestamp)}
                    </span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Verified Hash</span>
                    <span className="meta-value">
                      <HashDisplay hash={verificationResult.hash} truncate={false} />
                    </span>
                  </div>

                  <div className="verification-meta-item" style={{ gridColumn: "1 / -1" }}>
                    <span className="meta-label">Maintainer Signature (ECDSA)</span>
                    <span className="meta-value">
                      {!verificationResult.signature ? (
                        <span style={{ color: "var(--text-muted)" }}>
                          Unsigned release — integrity verified, authorship not cryptographically signed.
                        </span>
                      ) : verificationResult.signature.valid ? (
                        <span style={{ color: "var(--status-success)", display: "inline-flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                          <CheckCircleIcon size={15} /> Valid signature by
                          <AddressDisplay address={verificationResult.signature.signer} truncate={false} />
                          — re-checked in your browser
                        </span>
                      ) : (
                        <span style={{ color: "var(--status-danger)", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                          <XCircleIcon size={15} /> Signature does not match the recorded author
                        </span>
                      )}
                    </span>
                  </div>

                  {verificationResult.metadataURI && (
                    <div className="verification-meta-item" style={{ gridColumn: "1 / -1" }}>
                      <span className="meta-label">Metadata / Changelog URI</span>
                      <span className="meta-value" style={{ wordBreak: "break-all" }}>
                        <a
                          href={verificationResult.metadataURI.replace("ipfs://", "https://ipfs.io/ipfs/")}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "var(--accent)", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                        >
                          {verificationResult.metadataURI}
                          <ExternalLinkIcon size={13} />
                        </a>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {verificationResult.status === "REVOKED" && (
              <div className="verification-result revoked">
                <div className="verification-header">
                  <div className="verification-icon">
                    <AlertTriangleIcon size={28} />
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <h2 style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--status-warning)" }}>
                        WARNING: RELEASE REVOKED
                      </h2>
                      <StatusBadge status="revoked" label="WITHDRAWN" />
                    </div>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginTop: "0.2rem" }}>
                      This artifact matches a registered build, but has been flagged as compromised or withdrawn by a maintainer.
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: "rgba(245, 158, 11, 0.1)",
                    border: "1px solid var(--status-warning-border)",
                    borderRadius: "6px",
                    padding: "1rem",
                    marginBottom: "1.25rem",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--status-warning)", fontWeight: 600 }}>
                    Official Revocation Reason:
                  </div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 500, marginTop: "0.25rem" }}>
                    "{verificationResult.revocationReason || "No specific reason provided."}"
                  </div>
                </div>

                <div className="verification-meta-grid">
                  <div className="verification-meta-item">
                    <span className="meta-label">Release Version</span>
                    <span className="meta-value">{verificationResult.version}</span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Original Author</span>
                    <span className="meta-value">
                      <AddressDisplay address={verificationResult.author} truncate={false} />
                    </span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Registration Date</span>
                    <span className="meta-value">{formatDate(verificationResult.timestamp)}</span>
                  </div>

                  <div className="verification-meta-item">
                    <span className="meta-label">Artifact Hash</span>
                    <span className="meta-value">
                      <HashDisplay hash={verificationResult.hash} truncate={false} />
                    </span>
                  </div>
                </div>
              </div>
            )}

            {verificationResult.status === "NOT_FOUND" && (
              <div className="verification-result mismatch">
                <div className="verification-header">
                  <div className="verification-icon">
                    <XCircleIcon size={28} />
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <h2 style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--status-danger)" }}>
                        INTEGRITY CHECK FAILED / UNKNOWN HASH
                      </h2>
                      <StatusBadge status="mismatch" label="TAMPERED OR UNKNOWN" />
                    </div>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginTop: "0.2rem" }}>
                      No record with this cryptographic checksum exists on-chain. If this file was downloaded as an official release, it has likely been modified, corrupted, or replaced in transit.
                    </p>
                  </div>
                </div>

                <div className="verification-meta-grid">
                  <div className="verification-meta-item" style={{ gridColumn: "1 / -1" }}>
                    <span className="meta-label">Computed Keccak-256 Checksum</span>
                    <span className="meta-value">
                      <HashDisplay hash={verificationResult.hash} truncate={false} />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ marginTop: "1.75rem", fontSize: "0.8rem", color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span>Target Contract: <span className="code-pill">{contractAddress}</span></span>
        <span>Network: <span className="mono">{networkName}</span></span>
      </div>
    </div>
  );
}
