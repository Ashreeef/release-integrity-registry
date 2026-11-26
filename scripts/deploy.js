const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log(`Deploying with account: ${deployer ? deployer.address : "unknown"}`);

  const Factory = await hre.ethers.getContractFactory("ReleaseRegistry");
  const registry = await Factory.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  const network = await hre.ethers.provider.getNetwork();
  console.log(`ReleaseRegistry deployed to: ${address} on network ${network.name} (chainId: ${network.chainId})`);

  // Export address and ABI to frontend
  const frontendContractsDir = path.join(__dirname, "..", "frontend", "src", "contracts");
  if (!fs.existsSync(frontendContractsDir)) {
    fs.mkdirSync(frontendContractsDir, { recursive: true });
  }

  const contractAddressPath = path.join(frontendContractsDir, "contractAddress.json");
  let addresses = {};
  if (fs.existsSync(contractAddressPath)) {
    try {
      addresses = JSON.parse(fs.readFileSync(contractAddressPath, "utf8"));
    } catch {
      addresses = {};
    }
  }
  addresses[network.chainId.toString()] = address;
  addresses["default"] = address;
  fs.writeFileSync(contractAddressPath, JSON.stringify(addresses, null, 2));

  const artifact = await hre.artifacts.readArtifact("ReleaseRegistry");
  fs.writeFileSync(
    path.join(frontendContractsDir, "ReleaseRegistryABI.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  console.log("Exported contract address and ABI to frontend/src/contracts/");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
