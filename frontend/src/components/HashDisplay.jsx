import React, { useState } from "react";
import { CopyIcon, CheckCircleIcon } from "./Icons";
export { AddressDisplay } from "./AddressDisplay";

export function HashDisplay({ hash, truncate = true, prefixLen = 10, suffixLen = 8 }) {
  const [copied, setCopied] = useState(false);

  if (!hash) return <span style={{ color: "var(--text-muted)" }}>—</span>;

  const display = truncate && hash.length > 20
    ? `${hash.slice(0, prefixLen)}...${hash.slice(-suffixLen)}`
    : hash;

  const handleCopy = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <span className="crypto-hash" title={hash}>
      <span>{display}</span>
      <button type="button" onClick={handleCopy} title="Copy full hash">
        {copied ? (
          <CheckCircleIcon size={13} style={{ color: "var(--status-success)" }} />
        ) : (
          <CopyIcon size={13} />
        )}
      </button>
    </span>
  );
}

export default HashDisplay;
