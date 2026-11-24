import React, { useState, useRef } from "react";
import { hashFile } from "../utils/hash";
import { UploadIcon, FileTextIcon, RefreshCwIcon, XCircleIcon } from "./Icons";
import { HashDisplay } from "./HashDisplay";

export default function FileDropzone({ onFileHashed, onReset, disabled = false }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [computedHash, setComputedHash] = useState(null);
  const [isHashing, setIsHashing] = useState(false);
  const [hashError, setHashError] = useState(null);

  const fileInputRef = useRef(null);

  const processFile = async (file) => {
    if (!file) return;
    setSelectedFile(file);
    setIsHashing(true);
    setHashError(null);
    setComputedHash(null);

    try {
      const hash = await hashFile(file);
      setComputedHash(hash);
      if (onFileHashed) {
        onFileHashed(file, hash);
      }
    } catch (err) {
      console.error("Hashing error:", err);
      setHashError(err.message || "Failed to compute file hash.");
    } finally {
      setIsHashing(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleReset = (e) => {
    e.stopPropagation();
    setSelectedFile(null);
    setComputedHash(null);
    setHashError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (onReset) onReset();
  };

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  return (
    <div>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleInputChange}
        style={{ display: "none" }}
        disabled={disabled}
      />

      {!selectedFile ? (
        <div
          className={`dropzone ${isDragOver ? "active" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !disabled && fileInputRef.current?.click()}
        >
          <div className="dropzone-icon">
            <UploadIcon size={24} />
          </div>
          <div className="dropzone-title">
            Drop your release binary or artifact here
          </div>
          <div className="dropzone-subtitle">
            or click to browse from local filesystem
          </div>
          <div style={{ marginTop: "1rem", fontSize: "0.75rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            SHA3 / Keccak-256 computed purely client-side
          </div>
        </div>
      ) : (
        <div className="file-preview">
          <div className="file-meta" style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: "var(--accent)", flexShrink: 0 }}>
              <FileTextIcon size={26} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="file-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {selectedFile.name}
              </div>
              <div style={{ display: "flex", gap: "1rem", marginTop: "0.25rem", alignItems: "center" }}>
                <span className="file-size">{formatFileSize(selectedFile.size)}</span>
                {isHashing ? (
                  <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", color: "var(--status-warning)" }}>
                    <RefreshCwIcon size={12} className="spin" /> Computing Keccak-256...
                  </span>
                ) : computedHash ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Hash:</span>
                    <HashDisplay hash={computedHash} truncate={true} />
                  </div>
                ) : null}
              </div>
              {hashError && (
                <div style={{ color: "var(--status-danger)", fontSize: "0.8rem", marginTop: "0.3rem" }}>
                  {hashError}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleReset}
            style={{ marginLeft: "1rem" }}
            title="Choose different file"
          >
            <XCircleIcon size={14} /> Clear
          </button>
        </div>
      )}
    </div>
  );
}
