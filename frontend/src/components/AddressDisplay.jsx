import React, { useState } from "react";
import { CopyIcon, CheckCircleIcon } from "./Icons";

export function AddressDisplay({ address, truncate = true }) {
  const [copied, setCopied] = useState(false);

  if (!address || address === "0x0000000000000000000000000000000000000000") {
    return <span style={{ color: "var(--text-muted)" }}>—</span>;
  }

  const display = truncate && address.length > 12
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : address;

  const handleCopy = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <span className="crypto-hash" title={address}>
      <span>{display}</span>
      <button type="button" onClick={handleCopy} title="Copy address">
        {copied ? (
          <CheckCircleIcon size={13} style={{ color: "var(--status-success)" }} />
        ) : (
          <CopyIcon size={13} />
        )}
      </button>
    </span>
  );
}

export default AddressDisplay;
