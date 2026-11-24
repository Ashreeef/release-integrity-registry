import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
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
    rpcUrl: "https://rpc.sepolia.org",
  },
};

export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [networkName, setNetworkName] = useState("Localhost");
  const [isSupportedNetwork, setIsSupportedNetwork] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMaintainer, setIsMaintainer] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [customAddress, setCustomAddress] = useState("");
  const [readContract, setReadContract] = useState(null);
  const [writeContract, setWriteContract] = useState(null);
  const [connectionError, setConnectionError] = useState(null);

  // Determine contract address based on chain or custom
  const contractAddress =
    customAddress ||
    (chainId && contractAddresses[chainId.toString()]) ||
    contractAddresses["default"] ||
    "0x5FbDB2315678afecb367f032d93F642f64180aa3";

  // Initialize Read-Only Provider & Contract
  useEffect(() => {
    let provider;
    if (window.ethereum) {
      provider = new ethers.BrowserProvider(window.ethereum);
    } else {
      // Fallback for visitors without MetaMask
      const defaultRpc = SUPPORTED_NETWORKS[31337].rpcUrl;
      provider = new ethers.JsonRpcProvider(defaultRpc);
    }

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

  // Setup Signer and Write Contract when Account changes
  useEffect(() => {
    async function setupSigner() {
      if (account && window.ethereum) {
        try {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(contractAddress, ReleaseRegistryABI, signer);
          setWriteContract(contract);
          await checkRoles(account, contract);
        } catch (err) {
          console.error("Signer initialization failed:", err);
          setWriteContract(null);
        }
      } else {
        setWriteContract(null);
        setIsAdmin(false);
        setIsMaintainer(false);
      }
    }
    setupSigner();
  }, [account, contractAddress, checkRoles]);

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
      if (network) {
        setNetworkName(network.name);
        setIsSupportedNetwork(true);
      } else {
        setNetworkName(`Chain ID ${numericChainId}`);
        setIsSupportedNetwork(false);
      }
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
  const switchNetwork = async (targetChainId = 31337) => {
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
