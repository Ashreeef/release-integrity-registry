import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { useWeb3, TARGET_CHAIN_ID } from "../context/Web3Context";
import { releaseDigest } from "../utils/hash";
import FileDropzone from "../components/FileDropzone";
import Alert from "../components/Alert";
import { HashDisplay, AddressDisplay } from "../components/HashDisplay";
import {
  UploadIcon,
  KeyIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  RefreshCwIcon,
  LockIcon,
  ExternalLinkIcon,
} from "../components/Icons";

export default function Register() {
  const {
    account,
    writeContract,
    readContract,
    isMaintainer,
    connectWallet,
    networkName,
    contractAddress,
    isSupportedNetwork,
    noteWriteBlock,
  } = useWeb3();

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileHash, setFileHash] = useState("");
  const [version, setVersion] = useState("");
  const [metadataURI, setMetadataURI] = useState("");
  const [signRelease, setSignRelease] = useState(true);

  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(null);

  const [txState, setTxState] = useState("idle"); // "idle" | "awaiting" | "pending" | "success" | "error"
  const [txHash, setTxHash] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Check for duplicate hash whenever fileHash changes
  useEffect(() => {
    async function checkDuplicate() {
      if (!fileHash || !readContract) {
        setDuplicateWarning(null);
        return;
      }
      setIsCheckingDuplicate(true);
      try {
        const existing = await readContract.verifyRelease(fileHash);
        if (Number(existing.timestamp) > 0) {
          setDuplicateWarning({
            version: existing.version,
            author: existing.author,
            timestamp: Number(existing.timestamp),
            revoked: existing.revoked,
          });
        } else {
          setDuplicateWarning(null);
        }
      } catch (err) {
        console.warn("Could not check duplicate status:", err);
      } finally {
        setIsCheckingDuplicate(false);
      }
    }
    checkDuplicate();
  }, [fileHash, readContract]);

  const handleFileHashed = (file, hash) => {
    setSelectedFile(file);
    setFileHash(hash);
    setTxState("idle");
    setErrorMessage("");
  };

  const handleResetFile = () => {
    setSelectedFile(null);
    setFileHash("");
    setDuplicateWarning(null);
    setTxState("idle");
    setErrorMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!writeContract || !isMaintainer) {
      setErrorMessage("You must be connected with an authorized maintainer wallet.");
      return;
    }

    if (!isSupportedNetwork) {
      setErrorMessage(`Switch your wallet to chain ${TARGET_CHAIN_ID} before registering.`);
      return;
    }

    if (!fileHash) {
      setErrorMessage("Please select a file to compute its cryptographic release hash.");
      return;
    }

    if (!version.trim()) {
      setErrorMessage("Please specify a release version (e.g. v1.0.0).");
      return;
    }

    if (duplicateWarning) {
      setErrorMessage("Cannot register duplicate hash. This exact artifact already exists on-chain.");
      return;
    }

    setTxState("awaiting");
    setErrorMessage("");
    setTxHash("");

    try {
      const v = version.trim();
      const uri = metadataURI.trim();
      let tx;
      if (signRelease) {
        // 1) Maintainer signs the release digest off-chain (free, no gas)
        const digest = releaseDigest(contractAddress, TARGET_CHAIN_ID, fileHash, v, uri);
        const signature = await writeContract.runner.signMessage(ethers.getBytes(digest));
        // 2) Submit; the contract recovers the signer with ECDSA and checks MAINTAINER_ROLE
        tx = await writeContract.registerSignedRelease(fileHash, v, uri, signature);
      } else {
        tx = await writeContract.registerRelease(fileHash, v, uri);
      }

      setTxState("pending");
      setTxHash(tx.hash);

      const receipt = await tx.wait(1);
      if (receipt.status === 1) {
        noteWriteBlock(receipt.blockNumber);
        setTxState("success");
      } else {
        throw new Error("Transaction failed on-chain.");
      }
    } catch (err) {
      console.error("Registration error:", err);
      setTxState("error");
      if (err.code === "ACTION_REJECTED" || err.code === 4001) {
        setErrorMessage("Transaction was cancelled in MetaMask.");
      } else if (err.message && err.message.includes("Hash already registered")) {
        setErrorMessage("Revert: Hash is already registered on-chain.");
      } else {
        setErrorMessage(err.reason || err.message || "Failed to submit transaction.");
      }
    }
  };

  // Guard: Unauthorized or disconnected state
  if (!account || !isMaintainer) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">
            <UploadIcon size={28} style={{ color: "var(--accent)" }} />
            Register Release
          </h1>
          <p className="page-subtitle">
            Publish an append-only software release hash to the decentralized integrity registry.
          </p>
        </div>

        <div className="card" style={{ textAlign: "center", padding: "3.5rem 2rem" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              backgroundColor: "rgba(245, 158, 11, 0.1)",
              border: "1px solid var(--status-warning-border)",
              color: "var(--status-warning)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.25rem",
            }}
          >
            <LockIcon size={26} />
          </div>

          <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem" }}>
            Maintainer Permission Required
          </h2>

          <p style={{ color: "var(--text-secondary)", maxWidth: "520px", margin: "0 auto 1.75rem", fontSize: "0.925rem" }}>
            Registering new releases is restricted to addresses holding the{" "}
            <span className="code-pill">MAINTAINER_ROLE</span> on the smart contract. Public visitors can freely verify releases on the Verify page.
          </p>

          {!account ? (
            <button type="button" className="btn btn-primary" onClick={connectWallet}>
              <KeyIcon size={16} /> Connect Maintainer Wallet
            </button>
          ) : (
            <div style={{ display: "inline-flex", flexDirection: "column", gap: "0.5rem", alignItems: "center" }}>
              <div className="code-pill" style={{ color: "var(--text-muted)" }}>
                Connected as: <AddressDisplay address={account} truncate={false} />
              </div>
              <div style={{ fontSize: "0.825rem", color: "var(--status-danger)", marginTop: "0.5rem" }}>
                This address does not currently have maintainer authorization.
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">
          <UploadIcon size={28} style={{ color: "var(--accent)" }} />
          Register New Release
        </h1>
        <p className="page-subtitle">
          Record a new immutable release checksum on-chain. Requires a signed transaction from your maintainer account.
        </p>
      </div>

      <div className="card">
        <form onSubmit={handleSubmit}>
          {/* File Upload Section */}
          <div className="form-group">
            <label className="form-label">
              Software Binary or Artifact <span className="required">*</span>
            </label>
            <FileDropzone
              onFileHashed={handleFileHashed}
              onReset={handleResetFile}
              disabled={txState === "pending" || txState === "awaiting"}
            />
          </div>

          {/* Duplicate Warning */}
          {duplicateWarning && (
            <Alert type="danger" title="Duplicate Hash Detected">
              This exact binary hash is already registered as version{" "}
              <strong>{duplicateWarning.version}</strong> on{" "}
              {new Date(duplicateWarning.timestamp * 1000).toLocaleDateString()}. The smart contract enforces duplicate protection and will reject this submission.
            </Alert>
          )}

          {/* Version Input */}
          <div className="form-group">
            <label className="form-label">
              Release Version <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. v1.2.0 or 2026.11-stable"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              disabled={txState === "pending" || txState === "awaiting"}
              required
            />
            <div className="form-helper">
              Semantic version string to associate with this build.
            </div>
          </div>

          {/* Metadata URI Input */}
          <div className="form-group">
            <label className="form-label">
              Metadata / Changelog URI <span style={{ color: "var(--text-muted)", fontWeight: "normal" }}>(Optional)</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="ipfs://bafy... or https://github.com/.../release-notes.md"
              value={metadataURI}
              onChange={(e) => setMetadataURI(e.target.value)}
              disabled={txState === "pending" || txState === "awaiting"}
            />
            <div className="form-helper">
              Off-chain IPFS CID or URL for changelogs, release notes, or detached signatures.
            </div>
          </div>

          {/* Signature Option */}
          <div className="form-group">
            <label style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={signRelease}
                onChange={(e) => setSignRelease(e.target.checked)}
                disabled={txState === "pending" || txState === "awaiting"}
                style={{ marginTop: "0.25rem" }}
              />
              <span>
                <span className="form-label" style={{ display: "inline" }}>
                  Sign this release with my key (ECDSA)
                </span>
                <div className="form-helper">
                  MetaMask will ask you to sign the release digest before sending the transaction.
                  The signature is stored on-chain so anyone can prove <em>who</em> authorized this
                  build, not just that it was registered.
                </div>
              </span>
            </label>
          </div>

          {/* Transaction Summary Box */}
          {fileHash && (
            <div
              style={{
                backgroundColor: "var(--bg-surface-elevated)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-md)",
                padding: "1.25rem",
                marginBottom: "1.5rem",
              }}
            >
              <div style={{ fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", marginBottom: "0.75rem", fontWeight: 600 }}>
                Transaction Summary
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: "0.5rem", fontSize: "0.85rem" }}>
                <span style={{ color: "var(--text-muted)" }}>Target Hash:</span>
                <span className="mono"><HashDisplay hash={fileHash} truncate={false} /></span>

                <span style={{ color: "var(--text-muted)" }}>Target Version:</span>
                <span style={{ fontWeight: 600 }}>{version || "(Not specified)"}</span>

                <span style={{ color: "var(--text-muted)" }}>Author Account:</span>
                <span className="mono"><AddressDisplay address={account} truncate={false} /></span>

                <span style={{ color: "var(--text-muted)" }}>Target Network:</span>
                <span>{networkName}</span>
              </div>
            </div>
          )}

          {/* Status and Feedback Banners */}
          {errorMessage && (
            <Alert type="danger" title="Registration Failed">
              {errorMessage}
            </Alert>
          )}

          {txState === "awaiting" && (
            <Alert type="info" title="Signature Required">
              {signRelease
                ? "Confirm in MetaMask: first sign the release digest, then confirm the transaction."
                : "Please inspect and confirm the transaction in your MetaMask wallet extension."}
            </Alert>
          )}

          {txState === "pending" && (
            <Alert type="warning" title="Mining Transaction">
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <RefreshCwIcon size={14} className="spin" />
                <span>
                  Transaction submitted to {networkName}. Waiting for block confirmation...
                </span>
              </div>
              <div style={{ marginTop: "0.35rem" }}>
                <span className="code-pill">tx: {txHash}</span>
              </div>
            </Alert>
          )}

          {txState === "success" && (
            <Alert type="success" title="Release Successfully Registered!">
              <p>
                Version <strong>{version}</strong> has been permanently committed to the blockchain registry.
              </p>
              <div style={{ marginTop: "0.5rem", display: "flex", gap: "1rem", alignItems: "center" }}>
                <span className="code-pill">tx: {txHash?.slice(0, 16)}...</span>
                <Link to="/history" style={{ color: "var(--accent)", fontWeight: 600 }}>
                  View in History →
                </Link>
                <Link to="/verify" style={{ color: "var(--accent)", fontWeight: 600 }}>
                  Test Verification →
                </Link>
              </div>
            </Alert>
          )}

          {/* Submit Button */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "1rem", marginTop: "1.5rem" }}>
            {txState === "success" ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  handleResetFile();
                  setVersion("");
                  setMetadataURI("");
                  setTxState("idle");
                }}
              >
                Register Another Release
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  !fileHash ||
                  !version.trim() ||
                  Boolean(duplicateWarning) ||
                  txState === "awaiting" ||
                  txState === "pending"
                }
              >
                {txState === "awaiting" ? (
                  "Waiting for MetaMask..."
                ) : txState === "pending" ? (
                  "Confirming on Blockchain..."
                ) : (
                  <>
                    <UploadIcon size={16} /> Submit Release to Blockchain
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
