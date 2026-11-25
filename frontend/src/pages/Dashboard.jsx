import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "../context/Web3Context";
import StatusBadge from "../components/StatusBadge";
import { HashDisplay, AddressDisplay } from "../components/HashDisplay";
import Alert from "../components/Alert";
import {
  ShieldIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  UploadIcon,
  SearchIcon,
  HistoryIcon,
  ActivityIcon,
  RefreshCwIcon,
  KeyIcon,
} from "../components/Icons";

export default function Dashboard() {
  const {
    readContract,
    account,
    isAdmin,
    isMaintainer,
    networkName,
    contractAddress,
    connectWallet,
  } = useWeb3();

  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    revoked: 0,
  });
  const [recentReleases, setRecentReleases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    if (!readContract) return;

    setIsLoading(true);
    setError(null);

    try {
      let items = [];
      let total = 0;
      if (typeof readContract.getAllReleases === "function") {
        const rawList = await readContract.getAllReleases();
        total = rawList.length;
        items = rawList.map((rel, i) => ({
          index: i,
          hash: rel.hash,
          version: rel.version,
          author: rel.author,
          timestamp: Number(rel.timestamp),
          metadataURI: rel.metadataURI,
          revoked: rel.revoked,
          revocationReason: rel.revocationReason,
        }));
      } else {
        const countBigInt = await readContract.getReleaseCount();
        total = Number(countBigInt);
        for (let i = 0; i < total; i++) {
          const rel = await readContract.getReleaseAt(i);
          items.push({
            index: i,
            hash: rel.hash,
            version: rel.version,
            author: rel.author,
            timestamp: Number(rel.timestamp),
            metadataURI: rel.metadataURI,
            revoked: rel.revoked,
            revocationReason: rel.revocationReason,
          });
        }
      }

      let activeCount = 0;
      let revokedCount = 0;
      for (const item of items) {
        if (item.revoked) revokedCount++;
        else activeCount++;
      }

      // Store up to 5 newest releases for activity feed (newest first)
      const recent = [...items].reverse().slice(0, 5);

      setStats({
        total,
        active: activeCount,
        revoked: revokedCount,
      });
      setRecentReleases(recent);
    } catch (err) {
      console.warn("Could not load dashboard data from contract:", err);
      setError("Unable to query registry contract on current network. Ensure a node is active.");
    } finally {
      setIsLoading(false);
    }
  }, [readContract]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const formatDate = (unixSeconds) => {
    if (!unixSeconds) return "—";
    return new Date(unixSeconds * 1000).toLocaleString(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    });
  };

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 className="page-title">
            <ActivityIcon size={28} style={{ color: "var(--accent)" }} />
            Registry Overview
          </h1>
          <p className="page-subtitle">
            Cryptographic integrity status and live ledger telemetry across software releases.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={fetchDashboardData}
          disabled={isLoading}
        >
          <RefreshCwIcon size={14} className={isLoading ? "spin" : ""} />
          {isLoading ? "Syncing..." : "Sync Ledger"}
        </button>
      </div>

      {error && (
        <Alert type="warning" title="Blockchain Connection Status">
          {error}
        </Alert>
      )}

      {/* Real Statistics Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Total Registered</span>
            <ShieldIcon size={18} style={{ color: "var(--text-secondary)" }} />
          </div>
          <div className="stat-value">{isLoading ? "..." : stats.total}</div>
          <div className="stat-footer">Immutable release entries</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Active / Valid</span>
            <CheckCircleIcon size={18} style={{ color: "var(--status-success)" }} />
          </div>
          <div className="stat-value" style={{ color: "var(--status-success)" }}>
            {isLoading ? "..." : stats.active}
          </div>
          <div className="stat-footer">Verified unrevoked builds</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Revoked Builds</span>
            <AlertTriangleIcon size={18} style={{ color: "var(--status-warning)" }} />
          </div>
          <div className="stat-value" style={{ color: "var(--status-warning)" }}>
            {isLoading ? "..." : stats.revoked}
          </div>
          <div className="stat-footer">Withdrawn or compromised</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Session Identity</span>
            <KeyIcon size={18} style={{ color: "var(--text-secondary)" }} />
          </div>
          <div style={{ marginTop: "0.4rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            {account ? (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  {isAdmin ? (
                    <StatusBadge status="admin" label="CONTRACT ADMIN" />
                  ) : isMaintainer ? (
                    <StatusBadge status="maintainer" label="MAINTAINER" />
                  ) : (
                    <StatusBadge status="neutral" label="PUBLIC VIEWER" />
                  )}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  {account.slice(0, 6)}...{account.slice(-4)}
                </div>
              </>
            ) : (
              <div>
                <span className="badge badge-neutral" style={{ fontSize: "0.75rem" }}>
                  READ-ONLY GUEST
                </span>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.35rem" }}>
                  Verification active without wallet
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="action-grid">
        <div className="action-card">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "var(--accent)", marginBottom: "0.75rem" }}>
              <SearchIcon size={22} />
              <h3 style={{ fontSize: "1.1rem", fontWeight: 600, color: "var(--text-primary)" }}>
                Verify a Binary
              </h3>
            </div>
            <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: "1.25rem" }}>
              Drop an executable, zip, or installer to verify its Keccak-256 checksum against the on-chain ledger. Zero gas, no wallet required.
            </p>
          </div>
          <Link to="/verify" className="btn btn-secondary">
            Launch Verification Tool →
          </Link>
        </div>

        <div className="action-card">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "var(--text-primary)", marginBottom: "0.75rem" }}>
              <UploadIcon size={22} />
              <h3 style={{ fontSize: "1.1rem", fontWeight: 600, color: "var(--text-primary)" }}>
                Register New Release
              </h3>
            </div>
            <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: "1.25rem" }}>
              Maintainers can hash release binaries and publish the cryptographic checksum to Ethereum with duplicate protection.
            </p>
          </div>
          <Link to="/register" className="btn btn-secondary">
            Open Registration Form →
          </Link>
        </div>
      </div>

      {/* Recent Ledger Activity */}
      <div className="card" style={{ marginBottom: "2rem" }}>
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 className="card-title">
              <HistoryIcon size={20} style={{ color: "var(--accent)" }} />
              Recent Ledger Activity
            </h2>
            <p className="card-description">
              Latest releases committed to the immutable audit trail.
            </p>
          </div>

          <Link to="/history" style={{ fontSize: "0.85rem", color: "var(--accent)", fontWeight: 500 }}>
            View Full Audit History →
          </Link>
        </div>

        {isLoading && recentReleases.length === 0 ? (
          <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
            <RefreshCwIcon size={20} className="spin" style={{ margin: "0 auto 0.5rem", display: "block" }} />
            Syncing recent activity...
          </div>
        ) : recentReleases.length === 0 ? (
          <div style={{ textAlign: "center", padding: "2.5rem 1rem", color: "var(--text-muted)" }}>
            No release events registered yet.
          </div>
        ) : (
          <div className="table-container" style={{ border: "none" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Hash</th>
                  <th>Author</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {recentReleases.map((rel) => (
                  <tr key={rel.hash}>
                    <td style={{ fontWeight: 600 }}>{rel.version}</td>
                    <td>
                      <StatusBadge status={rel.revoked ? "revoked" : "active"} />
                    </td>
                    <td>
                      <HashDisplay hash={rel.hash} prefixLen={8} suffixLen={6} />
                    </td>
                    <td>
                      <AddressDisplay address={rel.author} />
                    </td>
                    <td style={{ color: "var(--text-secondary)", fontSize: "0.825rem", whiteSpace: "nowrap" }}>
                      {formatDate(rel.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Security Architecture Box */}
      <div
        style={{
          border: "1px solid var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
          backgroundColor: "var(--bg-surface-elevated)",
          padding: "1.5rem",
          display: "flex",
          gap: "1.25rem",
          alignItems: "flex-start",
        }}
      >
        <div style={{ color: "var(--accent)", flexShrink: 0, marginTop: "2px" }}>
          <ShieldIcon size={24} />
        </div>
        <div>
          <div style={{ fontWeight: 600, fontSize: "0.95rem", marginBottom: "0.25rem" }}>
            Why Decentralized Integrity Matters
          </div>
          <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
            Traditional software distribution publishes checksums directly on the download webpage. An attacker who compromises that server can replace both the binary and the checksum simultaneously, undetected. This DApp stores checksums on an independent, append-only Ethereum smart contract (<span className="code-pill">{contractAddress.slice(0, 10)}...</span>) on {networkName}. Compromising the download host alone cannot falsify the immutable on-chain record.
          </p>
        </div>
      </div>
    </div>
  );
}
