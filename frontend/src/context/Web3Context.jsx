import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import ReleaseRegistryABI from "../contracts/ReleaseRegistryABI.json";
import contractAddresses from "../contracts/contractAddress.json";

const Web3Context = createContext(null);

const DEFAULT_ADMIN_ROLE = ethers.ZeroHash;
const MAINTAINER_ROLE = ethers.keccak256(ethers.toUtf8Bytes("MAINTAINER_ROLE"));

const SUPPORTED_NETWORKS = {
  31337: {
    name: "Hardhat Local",
    rpcUrl: "http://127.0.0.1:8545",
  },
  1337: {
    name: "Localhost",
    rpcUrl: "http://127.0.0.1:8545",
  },
  11155111: {
    name: "Sepolia Testnet",
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
  },
};

// The single network this DApp targets. Defaults to the live Sepolia registry;
// set VITE_CHAIN_ID=31337 in frontend/.env for local Hardhat development.
export const TARGET_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || 11155111);
const TARGET_NETWORK = SUPPORTED_NETWORKS[TARGET_CHAIN_ID] || SUPPORTED_NETWORKS[31337];
const READ_RPC_URL = import.meta.env.VITE_RPC_URL || TARGET_NETWORK.rpcUrl;

const FRESH_READ_RETRIES = 8; // ~12 s, one Sepolia block
const FRESH_READ_DELAY_MS = 1500;
const LAGGING_NODE_ERROR = /block not found|header not found|unknown block/i;

// Public RPC endpoints are load-balanced pools: right after our own write confirms
// (seen through MetaMask's node), a read may land on a backend that is a block or two
// behind and return pre-write state. Once we know the block our last write landed in,
// every read is pinned to at least that block; a backend that hasn't reached it yet
// errors out, and we retry until one has.
class FreshReadProvider extends ethers.JsonRpcProvider {
  minBlock = 0;

  async call(tx) {
    if (!this.minBlock || tx.blockTag != null) return super.call(tx);

    for (let attempt = 1; ; attempt++) {
      try {
        const head = await this.getBlockNumber();
        return await super.call({ ...tx, blockTag: Math.max(head, this.minBlock) });
      } catch (err) {
        // A lagging backend answers "block not found", which ethers wraps as a
        // CALL_EXCEPTION; any other revert is a real answer and is not retried.
        const lagging = LAGGING_NODE_ERROR.test(`${err.message} ${JSON.stringify(err.info ?? "")}`);
        if ((err.code === "CALL_EXCEPTION" && !lagging) || attempt >= FRESH_READ_RETRIES) throw err;
        await new Promise((resolve) => setTimeout(resolve, FRESH_READ_DELAY_MS));
      }
    }
  }
}

export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [networkName, setNetworkName] = useState(TARGET_NETWORK.name);
  const [isSupportedNetwork, setIsSupportedNetwork] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMaintainer, setIsMaintainer] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [customAddress, setCustomAddress] = useState("");
  const [readContract, setReadContract] = useState(null);
  const readProviderRef = useRef(null);
  const [writeContract, setWriteContract] = useState(null);
  const [connectionError, setConnectionError] = useState(null);

  // Determine contract address based on chain or custom
  const contractAddress =
    customAddress ||
    contractAddresses[TARGET_CHAIN_ID.toString()] ||
    contractAddresses["default"] ||
    "0x5FbDB2315678afecb367f032d93F642f64180aa3";

  // Initialize Read-Only Provider & Contract.
  // Reads ALWAYS go directly to the target network's RPC — never through MetaMask —
  // so verification works for visitors with no wallet, or a wallet on the wrong chain.
  useEffect(() => {
    const provider = new FreshReadProvider(READ_RPC_URL, TARGET_CHAIN_ID, {
      staticNetwork: true,
    });
    readProviderRef.current = provider;

    try {
      const contract = new ethers.Contract(contractAddress, ReleaseRegistryABI, provider);
      setReadContract(contract);
    } catch (err) {
      console.warn("Could not instantiate readContract:", err);
    }
  }, [contractAddress]);

  // Check roles for the connected account
  const checkRoles = useCallback(
    async (userAccount, contractInstance) => {
      if (!userAccount || !contractInstance) {
        setIsAdmin(false);
        setIsMaintainer(false);
        return;
      }

      try {
        const [hasAdminRole, hasMaintainerRole] = await Promise.all([
          contractInstance.hasRole(DEFAULT_ADMIN_ROLE, userAccount),
          contractInstance.hasRole(MAINTAINER_ROLE, userAccount),
        ]);
        setIsAdmin(Boolean(hasAdminRole));
        setIsMaintainer(Boolean(hasMaintainerRole));
      } catch (err) {
        console.warn("Error querying roles (contract may not be deployed to this network):", err);
        setIsAdmin(false);
        setIsMaintainer(false);
      }
    },
    []
  );

  // Setup Signer and Write Contract when the account OR the wallet's network changes.
  // Roles are read from the target network directly (readContract), never through
  // MetaMask, so a wallet on the wrong chain can't produce a stale "no role" answer.
  useEffect(() => {
    async function setupSigner() {
      if (account && window.ethereum) {
        try {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(contractAddress, ReleaseRegistryABI, signer);
          setWriteContract(contract);
        } catch (err) {
          console.error("Signer initialization failed:", err);
          setWriteContract(null);
        }
        await checkRoles(account, readContract);
      } else {
        setWriteContract(null);
        setIsAdmin(false);
        setIsMaintainer(false);
      }
    }
    setupSigner();
  }, [account, chainId, contractAddress, readContract, checkRoles]);

  // Listen to MetaMask account & network events
  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      if (accounts.length > 0) {
        setAccount(accounts[0]);
      } else {
        setAccount(null);
        setIsAdmin(false);
        setIsMaintainer(false);
      }
    };

    const handleChainChanged = (hexChainId) => {
      const numericChainId = parseInt(hexChainId, 16);
      setChainId(numericChainId);
      const network = SUPPORTED_NETWORKS[numericChainId];
      setNetworkName(network ? network.name : `Chain ID ${numericChainId}`);
      // Writes must be signed on the same chain the registry lives on
      setIsSupportedNetwork(numericChainId === TARGET_CHAIN_ID);
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    // Initial check if already connected
    window.ethereum
      .request({ method: "eth_accounts" })
      .then((accounts) => {
        if (accounts.length > 0) {
          setAccount(accounts[0]);
        }
      })
      .catch((err) => console.warn("Failed checking accounts:", err));

    window.ethereum
      .request({ method: "eth_chainId" })
      .then((hexChainId) => {
        handleChainChanged(hexChainId);
      })
      .catch((err) => console.warn("Failed checking chainId:", err));

    return () => {
      if (window.ethereum.removeListener) {
        window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
        window.ethereum.removeListener("chainChanged", handleChainChanged);
      }
    };
  }, []);

  // Connect Wallet
  const connectWallet = async () => {
    if (!window.ethereum) {
      setConnectionError("MetaMask not detected. Please install the MetaMask extension.");
      return;
    }

    setIsConnecting(true);
    setConnectionError(null);

    try {
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      if (accounts && accounts.length > 0) {
        setAccount(accounts[0]);
      }
    } catch (err) {
      console.error("MetaMask connection failed:", err);
      if (err.code === 4001) {
        setConnectionError("Connection rejected by user.");
      } else {
        setConnectionError(err.message || "Failed to connect wallet.");
      }
    } finally {
      setIsConnecting(false);
    }
  };

  // Disconnect Wallet (Client-side reset)
  const disconnectWallet = () => {
    setAccount(null);
    setIsAdmin(false);
    setIsMaintainer(false);
    setWriteContract(null);
  };

  // Switch to Hardhat or Sepolia
  const switchNetwork = async (targetChainId = TARGET_CHAIN_ID) => {
    if (!window.ethereum) return;
    const hexChain = "0x" + targetChainId.toString(16);

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChain }],
      });
    } catch (err) {
      console.error("Failed to switch network:", err);
      setConnectionError(err.message || "Could not switch network in MetaMask.");
    }
  };

  // Call after a write confirms, with receipt.blockNumber, so later reads see it
  const noteWriteBlock = useCallback((blockNumber) => {
    const provider = readProviderRef.current;
    if (provider && blockNumber > provider.minBlock) provider.minBlock = blockNumber;
  }, []);

  const refreshRoles = async () => {
    if (account && readContract) {
      await checkRoles(account, readContract);
    }
  };

  return (
    <Web3Context.Provider
      value={{
        account,
        chainId,
        networkName,
        isSupportedNetwork,
        isAdmin,
        isMaintainer,
        isConnecting,
        connectionError,
        contractAddress,
        setCustomAddress,
        readContract,
        writeContract,
        connectWallet,
        disconnectWallet,
        switchNetwork,
        refreshRoles,
        noteWriteBlock,
        MAINTAINER_ROLE,
        DEFAULT_ADMIN_ROLE,
      }}
    >
      {children}
    </Web3Context.Provider>
  );
}

export function useWeb3() {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error("useWeb3 must be used within a Web3Provider");
  }
  return context;
}
