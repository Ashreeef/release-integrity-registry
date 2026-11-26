import React from "react";
import { CheckCircleIcon, AlertTriangleIcon, XCircleIcon, TerminalIcon } from "./Icons";

export default function Alert({ type = "info", title, children, className = "" }) {
  const getIcon = () => {
    switch (type) {
      case "success":
        return <CheckCircleIcon size={18} style={{ color: "var(--status-success)" }} />;
      case "danger":
      case "error":
        return <XCircleIcon size={18} style={{ color: "var(--status-danger)" }} />;
      case "warning":
        return <AlertTriangleIcon size={18} style={{ color: "var(--status-warning)" }} />;
      default:
        return <TerminalIcon size={18} style={{ color: "var(--text-secondary)" }} />;
    }
  };

  const alertClass = type === "error" ? "alert-danger" : `alert-${type}`;

  return (
    <div className={`alert ${alertClass} ${className}`}>
      <div style={{ flexShrink: 0, marginTop: "2px" }}>{getIcon()}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && <div style={{ fontWeight: 600, marginBottom: "0.2rem" }}>{title}</div>}
        <div style={{ fontSize: "0.875rem", lineHeight: 1.45 }}>{children}</div>
      </div>
    </div>
  );
}
