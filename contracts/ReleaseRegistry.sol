// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title ReleaseRegistry
 * @notice Append-only registry that stores software-release hashes on-chain
 *         so anyone can verify a downloaded file was never tampered with.
 */
contract ReleaseRegistry is AccessControl {
    // ── Roles ────────────────────────────────────────────────────────────
    bytes32 public constant MAINTAINER_ROLE = keccak256("MAINTAINER_ROLE");

    // ── Data model ───────────────────────────────────────────────────────
    struct Release {
        bytes32 hash;
        string  version;
        address author;
        uint256 timestamp;
        string  metadataURI;   // optional IPFS CID for changelog / signature
        bool    revoked;
        string  revocationReason;
    }

    mapping(bytes32 => Release) public releases;
    bytes32[] public releaseHashes;          // ordered list for pagination

    // ── Events ───────────────────────────────────────────────────────────
    event ReleaseRegistered(
        bytes32 indexed hash,
        string  version,
        address indexed author,
        uint256 timestamp
    );

    event ReleaseRevoked(
        bytes32 indexed hash,
        address indexed revokedBy,
        string  reason,
        uint256 timestamp
    );

    // ── Constructor ──────────────────────────────────────────────────────
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MAINTAINER_ROLE, msg.sender);
    }

    // ── Write functions (maintainer-only) ────────────────────────────────

    /**
     * @notice Register a new release hash. Reverts if the hash is already known.
     */
    function registerRelease(
        bytes32 _hash,
        string calldata _version,
        string calldata _metadataURI
    ) external onlyRole(MAINTAINER_ROLE) {
        require(_hash != bytes32(0), "Release hash cannot be zero");
        require(bytes(_version).length > 0, "Version cannot be empty");
        require(releases[_hash].timestamp == 0, "Hash already registered");

        releases[_hash] = Release({
            hash:             _hash,
            version:          _version,
            author:           msg.sender,
            timestamp:        block.timestamp,
            metadataURI:      _metadataURI,
            revoked:          false,
            revocationReason: ""
        });

        releaseHashes.push(_hash);

        emit ReleaseRegistered(_hash, _version, msg.sender, block.timestamp);
    }

    /**
     * @notice Flag a release as compromised/withdrawn. Never deletes — append-only.
     */
    function revokeRelease(
        bytes32 _hash,
        string calldata _reason
    ) external onlyRole(MAINTAINER_ROLE) {
        require(releases[_hash].timestamp != 0, "Release not found");
        require(!releases[_hash].revoked, "Already revoked");
        require(bytes(_reason).length > 0, "Revocation reason cannot be empty");

        releases[_hash].revoked = true;
        releases[_hash].revocationReason = _reason;

        emit ReleaseRevoked(_hash, msg.sender, _reason, block.timestamp);
    }

    // ── Read functions (public, no gas) ──────────────────────────────────

    /**
     * @notice Verify a file hash against the registry. Returns the full Release struct.
     */
    function verifyRelease(bytes32 _hash) external view returns (Release memory) {
        return releases[_hash];
    }

    /**
     * @notice Total number of registered releases.
     */
    function getReleaseCount() external view returns (uint256) {
        return releaseHashes.length;
    }

    /**
     * @notice Get the release at a given index (for pagination).
     */
    function getReleaseAt(uint256 _index) external view returns (Release memory) {
        require(_index < releaseHashes.length, "Index out of bounds");
        return releases[releaseHashes[_index]];
    }

    /**
     * @notice Get all registered releases in a single RPC query.
     */
    function getAllReleases() external view returns (Release[] memory) {
        uint256 total = releaseHashes.length;
        Release[] memory all = new Release[](total);
        for (uint256 i = 0; i < total; i++) {
            all[i] = releases[releaseHashes[i]];
        }
        return all;
    }

    /**
     * @notice Get a slice of releases for pagination.
     * @param _offset Starting index in releaseHashes array.
     * @param _limit Maximum number of releases to return.
     */
    function getReleasesPaginated(
        uint256 _offset,
        uint256 _limit
    ) external view returns (Release[] memory) {
        uint256 total = releaseHashes.length;
        if (_offset >= total || _limit == 0) {
            return new Release[](0);
        }

        uint256 end = _offset + _limit;
        if (end > total) {
            end = total;
        }

        uint256 size = end - _offset;
        Release[] memory result = new Release[](size);
        for (uint256 i = 0; i < size; i++) {
            result[i] = releases[releaseHashes[_offset + i]];
        }
        return result;
    }
}
