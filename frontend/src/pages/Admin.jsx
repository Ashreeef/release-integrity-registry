import React, { useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../context/Web3Context";
import Alert from "../components/Alert";
import StatusBadge from "../components/StatusBadge";
import { AddressDisplay } from "../components/HashDisplay";
import {
  ShieldIcon,
  KeyIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  RefreshCwIcon,
  LockIcon,
} from "../components/Icons";

export default function Admin() {
  const {
    account,
    writeContract,
    readContract,
    isAdmin,
    connectWallet,
    MAINTAINER_ROLE,
    DEFAULT_ADMIN_ROLE,
    networkName,
    noteWriteBlock,
  } = useWeb3();

  const [targetAddress, setTargetAddress] = useState("");
  const [addressStatus, setAddressStatus] = useState(null); // { isMaintainer, isAdmin }
  const [isChecking, setIsChecking] = useState(false);

  const [txState, setTxState] = useState("idle"); // "idle" | "awaiting" | "pending" | "success" | "error"
  const [txType, setTxType] = useState(""); // "grant" | "revoke"
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const checkAddressRoles = async (addrToCheck = targetAddress) => {
    const cleanAddr = addrToCheck.trim();
    if (!ethers.isAddress(cleanAddr)) {
      setErrorMessage("Please enter a valid checksummed Ethereum address.");
      return;
    }

    if (!readContract) return;

    setIsChecking(true);
    setErrorMessage("");
    try {
      const [hasMaintainer, hasAdmin] = await Promise.all([
        readContract.hasRole(MAINTAINER_ROLE, cleanAddr),
        readContract.hasRole(DEFAULT_ADMIN_ROLE, cleanAddr),
      ]);
      setAddressStatus({
        address: cleanAddr,
        isMaintainer: Boolean(hasMaintainer),
        isAdmin: Boolean(hasAdmin),
      });
    } catch (err) {
      console.error("Error checking roles:", err);
      setErrorMessage(err.message || "Failed to query roles for target address.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleGrantRole = async () => {
    if (!writeContract || !isAdmin) return;
    const cleanAddr = targetAddress.trim();
    if (!ethers.isAddress(cleanAddr)) {
      setErrorMessage("Please enter a valid Ethereum address.");
      return;
    }

    setTxState("awaiting");
    setTxType("grant");
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const tx = await writeContract.grantRole(MAINTAINER_ROLE, cleanAddr);
      setTxState("pending");
      const receipt = await tx.wait(1);
      noteWriteBlock(receipt.blockNumber);
      setTxState("success");
      setSuccessMessage(`Successfully granted MAINTAINER_ROLE to ${cleanAddr}`);
      await checkAddressRoles(cleanAddr);
    } catch (err) {
      console.error("Grant role failed:", err);
      setTxState("error");
      if (err.code === "ACTION_REJECTED" || err.code === 4001) {
        setErrorMessage("Transaction was rejected in MetaMask.");
      } else {
        setErrorMessage(err.reason || err.message || "Failed to grant role.");
      }
    }
  };

  const handleRevokeRole = async () => {
    if (!writeContract || !isAdmin) return;
    const cleanAddr = targetAddress.trim();
    if (!ethers.isAddress(cleanAddr)) {
      setErrorMessage("Please enter a valid Ethereum address.");
      return;
    }

    setTxState("awaiting");
    setTxType("revoke");
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const tx = await writeContract.revokeRole(MAINTAINER_ROLE, cleanAddr);
      setTxState("pending");
      const receipt = await tx.wait(1);
      noteWriteBlock(receipt.blockNumber);
      setTxState("success");
      setSuccessMessage(`Successfully revoked MAINTAINER_ROLE from ${cleanAddr}`);
      await checkAddressRoles(cleanAddr);
    } catch (err) {
      console.error("Revoke role failed:", err);
      setTxState("error");
      if (err.code === "ACTION_REJECTED" || err.code === 4001) {
        setErrorMessage("Transaction was rejected in MetaMask.");
      } else {
        setErrorMessage(err.reason || err.message || "Failed to revoke role.");
      }
    }
  };

  // Guard: Not an administrator
  if (!account || !isAdmin) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">
            <ShieldIcon size={28} style={{ color: "var(--accent)" }} />
            Role Administration
          </h1>
          <p className="page-subtitle">
            Manage OpenZeppelin AccessControl maintainer permissions on the blockchain.
          </p>
        </div>

        <div className="card" style={{ textAlign: "center", padding: "3.5rem 2rem" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              backgroundColor: "rgba(168, 85, 247, 0.1)",
              border: "1px solid rgba(168, 85, 247, 0.3)",
              color: "#c084fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.25rem",
            }}
          >
            <LockIcon size={26} />
          </div>

          <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem" }}>
            Admin Access Restricted
          </h2>

          <p style={{ color: "var(--text-secondary)", maxWidth: "520px", margin: "0 auto 1.75rem", fontSize: "0.925rem" }}>
            Only accounts granted <span className="code-pill">DEFAULT_ADMIN_ROLE</span> on the smart contract can grant or revoke the Maintainer role.
          </p>

          {!account ? (
            <button type="button" className="btn btn-primary" onClick={connectWallet}>
              <KeyIcon size={16} /> Connect Administrator Wallet
            </button>
          ) : (
            <div style={{ display: "inline-flex", flexDirection: "column", gap: "0.5rem", alignItems: "center" }}>
              <div className="code-pill" style={{ color: "var(--text-muted)" }}>
                Connected as: <AddressDisplay address={account} truncate={false} />
              </div>
              <div style={{ fontSize: "0.825rem", color: "var(--status-danger)", marginTop: "0.5rem" }}>
                Connected account is not a contract administrator.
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
          <ShieldIcon size={28} style={{ color: "var(--accent)" }} />
          Role Administration
        </h1>
        <p className="page-subtitle">
          Manage maintainer permissions using OpenZeppelin AccessControl. Granting maintainer privileges authorizes addresses to register and revoke release checksums.
        </p>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <KeyIcon size={20} style={{ color: "var(--accent)" }} />
            Manage Maintainer Permissions
          </h2>
          <p className="card-description">
            Enter an Ethereum address to verify its current permissions or grant/revoke maintainer rights.
          </p>
        </div>

        <div className="form-group">
          <label className="form-label">Target Ethereum Address</label>
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <input
              type="text"
              className="form-input font-mono"
              placeholder="0x..."
              value={targetAddress}
              onChange={(e) => {
                setTargetAddress(e.target.value);
                setAddressStatus(null);
                setErrorMessage("");
                setSuccessMessage("");
              }}
              disabled={txState === "pending" || txState === "awaiting"}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => checkAddressRoles()}
              disabled={!targetAddress || isChecking || txState === "pending"}
            >
              {isChecking ? (
                <>
                  <RefreshCwIcon size={14} className="spin" /> Checking...
                </>
              ) : (
                "Query Roles"
              )}
            </button>
          </div>
          <div className="form-helper">
            Standard 42-character 0x-prefixed Ethereum account address.
          </div>
        </div>

        {/* Address Role Status Card */}
        {addressStatus && (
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
              On-Chain Permissions for <span className="mono" style={{ color: "var(--text-primary)" }}>{addressStatus.address}</span>
            </div>

            <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginRight: "0.5rem" }}>
                  MAINTAINER_ROLE:
                </span>
                {addressStatus.isMaintainer ? (
                  <StatusBadge status="maintainer" label="AUTHORIZED MAINTAINER" />
                ) : (
                  <span className="badge badge-neutral">NOT GRANTED</span>
                )}
              </div>

              <div>
                <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginRight: "0.5rem" }}>
                  DEFAULT_ADMIN_ROLE:
                </span>
                {addressStatus.isAdmin ? (
                  <StatusBadge status="admin" label="CONTRACT ADMIN" />
                ) : (
                  <span className="badge badge-neutral">NO</span>
                )}
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <Alert type="danger" title="Operation Error">
            {errorMessage}
          </Alert>
        )}

        {successMessage && (
          <Alert type="success" title="Role Updated">
            {successMessage}
          </Alert>
        )}

        {txState === "awaiting" && (
          <Alert type="info" title="Signature Required">
            Please approve the role change transaction in MetaMask.
          </Alert>
        )}

        {txState === "pending" && (
          <Alert type="warning" title="Mining Role Update">
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <RefreshCwIcon size={14} className="spin" />
              <span>Waiting for block confirmation on {networkName}...</span>
            </div>
          </Alert>
        )}

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: "1rem", marginTop: "1.5rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleGrantRole}
            disabled={
              !targetAddress ||
              !ethers.isAddress(targetAddress.trim()) ||
              addressStatus?.isMaintainer ||
              txState === "pending" ||
              txState === "awaiting"
            }
          >
            Grant MAINTAINER_ROLE
          </button>

          <button
            type="button"
            className="btn btn-danger"
            onClick={handleRevokeRole}
            disabled={
              !targetAddress ||
              !ethers.isAddress(targetAddress.trim()) ||
              (addressStatus && !addressStatus.isMaintainer) ||
              txState === "pending" ||
              txState === "awaiting"
            }
          >
            Revoke MAINTAINER_ROLE
          </button>
        </div>
      </div>
    </div>
  );
}
