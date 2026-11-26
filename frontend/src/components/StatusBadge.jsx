import React from "react";
import { CheckCircleIcon, XCircleIcon, AlertTriangleIcon, ShieldIcon, KeyIcon } from "./Icons";

export default function StatusBadge({ status, label, size = "md" }) {
  const norm = (status || "").toLowerCase();

  if (norm === "active" || norm === "verified" || norm === "match") {
    return (
      <span className="badge badge-success">
        <CheckCircleIcon size={12} />
        {label || "Active"}
      </span>
    );
  }

  if (norm === "revoked") {
    return (
      <span className="badge badge-warning">
        <AlertTriangleIcon size={12} />
        {label || "Revoked"}
      </span>
    );
  }

  if (norm === "mismatch" || norm === "not_found" || norm === "tampered") {
    return (
      <span className="badge badge-danger">
        <XCircleIcon size={12} />
        {label || "Not Found"}
      </span>
    );
  }

  if (norm === "admin") {
    return (
      <span className="badge badge-neutral" style={{ color: "#a855f7", borderColor: "rgba(168, 85, 247, 0.3)" }}>
        <ShieldIcon size={12} />
        {label || "Admin"}
      </span>
    );
  }

  if (norm === "maintainer") {
    return (
      <span className="badge badge-neutral" style={{ color: "#38bdf8", borderColor: "rgba(56, 189, 248, 0.3)" }}>
        <KeyIcon size={12} />
        {label || "Maintainer"}
      </span>
    );
  }

  return (
    <span className="badge badge-neutral">
      {label || status}
    </span>
  );
}
