import { ethers } from "ethers";

/**
 * Hash a File object using keccak256 (the same scheme used on-chain).
 * Returns the bytes32 hex string.
 */
export async function hashFile(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return ethers.keccak256(bytes);
}
