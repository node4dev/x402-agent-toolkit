import { ethers } from 'ethers';
import { NETWORKS, type NetworkConfig } from './config.js';

export function getNetworkConfig(network: string): NetworkConfig {
  const config = NETWORKS[network];
  if (!config) {
    throw new Error(`Unknown network: ${network}. Use: ${Object.keys(NETWORKS).join(', ')}`);
  }
  return config;
}

export function getWallet(network: string): ethers.Wallet {
  const config = getNetworkConfig(network);
  const key = process.env.PRIVATE_KEY;
  if (!key) {
    throw new Error('PRIVATE_KEY environment variable is required.');
  }

  const provider = new ethers.JsonRpcProvider(config.rpcUrl, {
    name: config.label,
    chainId: config.chainId,
  });

  try {
    return new ethers.Wallet(key, provider);
  } catch {
    throw new Error('PRIVATE_KEY is invalid. Expected a 0x-prefixed 64-character hex string.');
  }
}
