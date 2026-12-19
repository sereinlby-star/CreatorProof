import { readFile, mkdir, rename, writeFile } from "node:fs/promises";
import { ContractFactory, JsonRpcProvider, keccak256 } from "ethers";

const artifact = JSON.parse(await readFile(new URL("../artifacts/CreatorProof.json", import.meta.url), "utf8"));
const rpcUrl = "http://127.0.0.1:8545";
const provider = new JsonRpcProvider(rpcUrl, undefined, { cacheTimeout: -1 });
try {
  const network = await provider.getNetwork();
  if (network.chainId !== 31337n) throw new Error("Expected the local chain (31337)");
  const signer = await provider.getSigner(0);
  const contract = await new ContractFactory(artifact.abi, artifact.bytecode, signer).deploy();
  const receipt = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();
  const bytecodeHash = keccak256(artifact.bytecode_runtime);
  if (receipt.status !== 1 || keccak256(await provider.getCode(address)) !== bytecodeHash) {
    throw new Error("Deployment receipt or bytecode validation failed");
  }
  const deployment = {
    chainId: Number(network.chainId), rpcUrl, address, blockNumber: receipt.blockNumber,
    blockHash: receipt.blockHash, transactionHash: receipt.hash, bytecodeHash, abi: artifact.abi,
  };
  const dir = new URL("../frontend/public/chain/", import.meta.url);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL("deployment.tmp", dir), JSON.stringify(deployment, null, 2) + "\n");
  await rename(new URL("deployment.tmp", dir), new URL("deployment.json", dir));
  console.log(`CreatorProof deployed at ${address} | block ${receipt.blockNumber} | ${receipt.hash}`);
} finally {
  provider.destroy();
}
