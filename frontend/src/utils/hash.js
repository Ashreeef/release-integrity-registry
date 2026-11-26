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

/**
 * The message a maintainer signs for a release. Must match
 * ReleaseRegistry.releaseDigest() exactly:
 *   keccak256(abi.encode(contract, chainId, hash, version, metadataURI))
 */
export function releaseDigest(contractAddress, chainId, hash, version, metadataURI) {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "uint256", "bytes32", "string", "string"],
      [contractAddress, chainId, hash, version, metadataURI]
    )
  );
}

/**
 * Independently recover who signed a release — computed in the browser,
 * without trusting the contract or this website's backend.
 * Returns the signer address, or null if the release is unsigned/invalid.
 */
export function recoverReleaseSigner(contractAddress, chainId, release) {
  if (!release.signature || release.signature === "0x") return null;
  try {
    const digest = releaseDigest(
      contractAddress,
      chainId,
      release.hash,
      release.version,
      release.metadataURI
    );
    return ethers.verifyMessage(ethers.getBytes(digest), release.signature);
  } catch {
    return null;
  }
}
