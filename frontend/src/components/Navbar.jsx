import React from "react";
import { NavLink } from "react-router-dom";
import { useWeb3, TARGET_CHAIN_ID } from "../context/Web3Context";
import { ShieldIcon, KeyIcon, LockIcon } from "./Icons";
import { AddressDisplay } from "./AddressDisplay";

export default function Navbar() {
  const {
    account,
    networkName,
    isSupportedNetwork,
    isAdmin,
    isMaintainer,
    connectWallet,
    disconnectWallet,
    isConnecting,
    switchNetwork,
  } = useWeb3();

  return (
    <header className="header">
      <div className="header-inner">
        <div className="brand">
          <NavLink to="/" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div className="brand-icon">
              <ShieldIcon size={20} />
            </div>
            <div>
              <div style={{ lineHeight: 1.15, fontWeight: 700 }}>REL-INTEGRITY</div>
              <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Decentralized Binary Registry
              </div>
            </div>
          </NavLink>
        </div>

        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Dashboard
          </NavLink>
          
          <NavLink to="/verify" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Verify Release
          </NavLink>

          <NavLink to="/history" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            History
          </NavLink>

          <NavLink to="/register" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <span>Register</span>
            {!isMaintainer && (
              <span className="nav-badge-lock" title="Maintainer permission required">
                <LockIcon size={10} />
              </span>
            )}
            {isMaintainer && (
              <span className="nav-badge-lock active" title="Maintainer access active">
                <KeyIcon size={10} />
              </span>
            )}
          </NavLink>

          <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            <span>Admin</span>
            {!isAdmin && (
              <span className="nav-badge-lock" title="Admin permission required">
                <LockIcon size={10} />
              </span>
            )}
            {isAdmin && (
              <span className="nav-badge-lock active" title="Admin access active">
                <ShieldIcon size={10} />
              </span>
            )}
          </NavLink>
        </nav>

        <div className="header-actions">
          {/* Network indicator */}
          <div className="network-badge">
            <span
              className={`network-dot ${
                !isSupportedNetwork ? "danger" : account ? "" : "warning"
              }`}
            />
            <span>{networkName}</span>
          </div>

          {/* Wallet button or connected pill */}
          {!account ? (
            <button
              type="button"
              className="wallet-btn"
              onClick={connectWallet}
              disabled={isConnecting}
            >
              <KeyIcon size={14} />
              <span>{isConnecting ? "Connecting..." : "Connect Wallet"}</span>
            </button>
          ) : (
            <div className="wallet-connected">
              {isAdmin ? (
                <span className="badge badge-neutral" style={{ color: "#c084fc", fontSize: "0.7rem", padding: "1px 5px" }}>
                  ADMIN
                </span>
              ) : isMaintainer ? (
                <span className="badge badge-neutral" style={{ color: "#38bdf8", fontSize: "0.7rem", padding: "1px 5px" }}>
                  MAINTAINER
                </span>
              ) : (
                <span className="badge badge-neutral" style={{ fontSize: "0.7rem", padding: "1px 5px" }}>
                  VIEWER
                </span>
              )}

              <AddressDisplay address={account} truncate={true} />

              <button
                type="button"
                onClick={disconnectWallet}
                title="Disconnect wallet"
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  fontSize: "0.75rem",
                  marginLeft: "0.25rem",
                }}
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </div>

      {!isSupportedNetwork && (
        <div
          style={{
            backgroundColor: "var(--status-danger-bg)",
            borderBottom: "1px solid var(--status-danger-border)",
            padding: "0.4rem 1.5rem",
            fontSize: "0.825rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            color: "var(--status-danger)",
          }}
        >
          <span>
            Wallet is on the wrong network ({networkName}). Verifying still works, but
            registering requires chain {TARGET_CHAIN_ID}.
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => switchNetwork()}
            style={{ padding: "2px 8px", fontSize: "0.75rem" }}
          >
            Switch Network
          </button>
        </div>
      )}
    </header>
  );
}
