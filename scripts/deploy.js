const hre = require("hardhat");

async function main() {
  const Factory = await hre.ethers.getContractFactory("ReleaseRegistry");
  const registry = await Factory.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log(`ReleaseRegistry deployed to: ${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
