require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config({ quiet: true });

// MetaMask exports keys without "0x"; Hardhat requires it
const rawKey = (process.env.DEPLOYER_PRIVATE_KEY || "").trim();
const deployerKey = rawKey && !rawKey.startsWith("0x") ? `0x${rawKey}` : rawKey;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      evmVersion: "cancun", // required by OpenZeppelin 5.x crypto utils (mcopy); supported by Sepolia
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    hardhat: {},
    localhost: {
      url: "http://127.0.0.1:8545",
    },
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "https://rpc.sepolia.org",
      accounts: deployerKey ? [deployerKey] : [],
    },
  },
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY || "",
  },
};
