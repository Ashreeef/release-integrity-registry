import React, { useState, useEffect, useCallback } from "react";
import { useWeb3 } from "../context/Web3Context";
import StatusBadge from "../components/StatusBadge";
import { HashDisplay, AddressDisplay } from "../components/HashDisplay";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import {
  HistoryIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertTriangleIcon,
  ExternalLinkIcon,
  KeyIcon,
} from "../components/Icons";

const PAGE_SIZE = 8;

export default function History() {
  const { readContract, writeContract, isMaintainer, networkName, noteWriteBlock } = useWeb3();

  const [releases, setReleases] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "revoked"
  const [currentPage, setCurrentPage] = useState(1);

  // Revocation Modal State
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [selectedRelease, setSelectedRelease] = useState(null);
  const [revocationReason, setRevocationReason] = useState("");
  const [revokeTxState, setRevokeTxState] = useState("idle"); // "idle" | "awaiting" | "pending" | "success" | "error"
  const [revokeError, setRevokeError] = useState("");

  // Load all releases using getReleaseCount() and getReleaseAt(i)
  const fetchAllReleases = useCallback(async () => {
    if (!readContract) return;

    setIsLoading(true);
    setError(null);

    try {
      let items = [];
      let count = 0;
      if (typeof readContract.getAllReleases === "function") {
        const rawList = await readContract.getAllReleases();
        count = rawList.length;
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
        count = Number(countBigInt);
        for (let i = 0; i < count; i++) {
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

      setTotalCount(count);
      // Newest first for history view
      setReleases(items.reverse());
    } catch (err) {
      console.error("Failed to fetch release history:", err);
      setError(err.message || "Failed to load release history from contract.");
    } finally {
      setIsLoading(false);
    }
  }, [readContract]);

  useEffect(() => {
    fetchAllReleases();
  }, [fetchAllReleases]);

  // Filtered releases
  const filteredReleases = releases.filter((rel) => {
    // Status filter
    if (statusFilter === "active" && rel.revoked) return false;
    if (statusFilter === "revoked" && !rel.revoked) return false;

    // Search query match
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const matchVersion = rel.version.toLowerCase().includes(term);
      const matchAuthor = rel.author.toLowerCase().includes(term);
      const matchHash = rel.hash.toLowerCase().includes(term);
      return matchVersion || matchAuthor || matchHash;
    }

    return true;
  });

  // Pagination calculation
  const totalPages = Math.ceil(filteredReleases.length / PAGE_SIZE) || 1;
  const paginatedReleases = filteredReleases.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const openRevokeModal = (release) => {
    setSelectedRelease(release);
    setRevocationReason("");
    setRevokeTxState("idle");
    setRevokeError("");
    setRevokeModalOpen(true);
  };

  const handleRevokeSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRelease || !writeContract || !isMaintainer) return;

    if (!revocationReason.trim()) {
      setRevokeError("Please state a reason for revoking this release.");
      return;
    }

    setRevokeTxState("awaiting");
    setRevokeError("");

    try {
      const tx = await writeContract.revokeRelease(
        selectedRelease.hash,
        revocationReason.trim()
      );
      setRevokeTxState("pending");
      const receipt = await tx.wait(1);
      noteWriteBlock(receipt.blockNumber);
      setRevokeTxState("success");
      await fetchAllReleases();
      setTimeout(() => {
        setRevokeModalOpen(false);
      }, 1500);
    } catch (err) {
      console.error("Revocation failed:", err);
      setRevokeTxState("error");
      if (err.code === "ACTION_REJECTED" || err.code === 4001) {
        setRevokeError("Transaction rejected by user in MetaMask.");
      } else {
        setRevokeError(err.reason || err.message || "Transaction failed.");
      }
    }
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
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 className="page-title">
            <HistoryIcon size={28} style={{ color: "var(--accent)" }} />
            Release Audit History
          </h1>
          <p className="page-subtitle">
            Cryptographic ledger of all registered builds. Immutable, tamper-evident, and append-only.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={fetchAllReleases}
          disabled={isLoading}
        >
          <RefreshCwIcon size={14} className={isLoading ? "spin" : ""} />
          {isLoading ? "Refreshing..." : "Refresh Ledger"}
        </button>
      </div>

      {error && (
        <Alert type="danger" title="Network Error">
          {error}
        </Alert>
      )}

      {/* Filter and Search Bar */}
      <div
        style={{
          display: "flex",
          gap: "1rem",
          marginBottom: "1.25rem",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: "0.5rem", flex: 1, minWidth: "260px", maxWidth: "460px" }}>
          <div style={{ position: "relative", width: "100%" }}>
            <input
              type="text"
              className="form-input"
              placeholder="Search by version, hash, or author..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              style={{ paddingLeft: "2.25rem" }}
            />
            <div style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}>
              <SearchIcon size={16} />
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            className={`btn btn-sm ${statusFilter === "all" ? "btn-secondary" : ""}`}
            onClick={() => {
              setStatusFilter("all");
              setCurrentPage(1);
            }}
            style={{ borderColor: statusFilter === "all" ? "var(--accent)" : "transparent" }}
          >
            All ({releases.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${statusFilter === "active" ? "btn-secondary" : ""}`}
            onClick={() => {
              setStatusFilter("active");
              setCurrentPage(1);
            }}
            style={{ borderColor: statusFilter === "active" ? "var(--status-success)" : "transparent" }}
          >
            Active ({releases.filter((r) => !r.revoked).length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${statusFilter === "revoked" ? "btn-secondary" : ""}`}
            onClick={() => {
              setStatusFilter("revoked");
              setCurrentPage(1);
            }}
            style={{ borderColor: statusFilter === "revoked" ? "var(--status-warning)" : "transparent" }}
          >
            Revoked ({releases.filter((r) => r.revoked).length})
          </button>
        </div>
      </div>

      {/* Releases Table */}
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Status</th>
              <th>Artifact Keccak-256</th>
              <th>Author</th>
              <th>Registered At</th>
              <th>Metadata</th>
              {isMaintainer && <th>Maintainer Action</th>}
            </tr>
          </thead>
          <tbody>
            {isLoading && releases.length === 0 ? (
              <tr>
                <td colSpan={isMaintainer ? 7 : 6} style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--text-muted)" }}>
                  <RefreshCwIcon size={24} className="spin" style={{ margin: "0 auto 0.5rem", display: "block" }} />
                  Loading releases from blockchain...
                </td>
              </tr>
            ) : paginatedReleases.length === 0 ? (
              <tr>
                <td colSpan={isMaintainer ? 7 : 6} style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--text-muted)" }}>
                  {releases.length === 0
                    ? "No releases registered yet in this contract."
                    : "No releases matched your search query."}
                </td>
              </tr>
            ) : (
              paginatedReleases.map((rel) => (
                <tr key={rel.hash}>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>{rel.version}</div>
                  </td>
                  <td>
                    <StatusBadge status={rel.revoked ? "revoked" : "active"} />
                    {rel.revoked && rel.revocationReason && (
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--status-warning)",
                          maxWidth: "180px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          marginTop: "2px",
                        }}
                        title={rel.revocationReason}
                      >
                        "{rel.revocationReason}"
                      </div>
                    )}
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
                  <td>
                    {rel.metadataURI ? (
                      <a
                        href={rel.metadataURI.replace("ipfs://", "https://ipfs.io/ipfs/")}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "var(--accent)", display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.825rem" }}
                        title={rel.metadataURI}
                      >
                        <span>URI</span>
                        <ExternalLinkIcon size={12} />
                      </a>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>—</span>
                    )}
                  </td>
                  {isMaintainer && (
                    <td>
                      {!rel.revoked ? (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => openRevokeModal(rel)}
                          style={{ padding: "3px 8px", fontSize: "0.75rem" }}
                        >
                          Revoke
                        </button>
                      ) : (
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          Revoked
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="pagination">
          <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Showing page {currentPage} of {totalPages} ({filteredReleases.length} releases)
          </span>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Revocation Confirmation Modal */}
      <Modal
        isOpen={revokeModalOpen}
        onClose={() => setRevokeModalOpen(false)}
        title="Revoke Software Release"
      >
        <form onSubmit={handleRevokeSubmit}>
          <div
            style={{
              backgroundColor: "rgba(245, 158, 11, 0.1)",
              border: "1px solid var(--status-warning-border)",
              borderRadius: "var(--radius-md)",
              padding: "1rem",
              marginBottom: "1.25rem",
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--status-warning)", fontWeight: 600, marginBottom: "0.25rem" }}>
              <AlertTriangleIcon size={16} /> Important Notice
            </div>
            Revocation is <strong>strictly append-only</strong>. This action will flag version{" "}
            <strong>{selectedRelease?.version}</strong> as revoked/compromised on-chain. It will{" "}
            <strong>never</strong> delete the release or its checksum from the blockchain history.
          </div>

          <div className="form-group">
            <label className="form-label">
              Revocation Reason <span className="required">*</span>
            </label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="e.g. Critical CVE-2026-9812 vulnerability discovered or unauthorized signing key compromised."
              value={revocationReason}
              onChange={(e) => setRevocationReason(e.target.value)}
              disabled={revokeTxState === "pending" || revokeTxState === "awaiting"}
              required
            />
          </div>

          {revokeError && (
            <Alert type="danger" title="Revocation Failed">
              {revokeError}
            </Alert>
          )}

          {revokeTxState === "pending" && (
            <Alert type="warning" title="Mining Revocation Transaction">
              Waiting for block confirmation...
            </Alert>
          )}

          {revokeTxState === "success" && (
            <Alert type="success" title="Release Revoked">
              The release has been flagged as revoked on-chain.
            </Alert>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1.5rem" }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRevokeModalOpen(false)}
              disabled={revokeTxState === "pending" || revokeTxState === "awaiting"}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-danger"
              disabled={
                !revocationReason.trim() ||
                revokeTxState === "pending" ||
                revokeTxState === "awaiting" ||
                revokeTxState === "success"
              }
            >
              {revokeTxState === "pending" ? "Confirming..." : "Confirm Revocation on Blockchain"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
