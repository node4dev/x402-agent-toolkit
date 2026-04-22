import { createPublicClient, http } from 'viem';
import type { Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { toClientEvmSigner } from '@x402/evm';
import { NETWORKS, type NetworkConfig, type SupportedNetwork } from './config.js';

export function getNetworkConfig(network: string): NetworkConfig {
  const config = NETWORKS[network as SupportedNetwork];
  if (!config) {
    throw new Error(
      `Unknown network: ${network}. Use one of: ${Object.keys(NETWORKS).join(', ')}`,
    );
  }
  return config;
}

function getPrivateKey(): Hex {
  const raw = process.env.PRIVATE_KEY?.trim();
  if (!raw) {
    throw new Error('PRIVATE_KEY environment variable is required.');
  }
  const normalized = (raw.startsWith('0x') ? raw : `0x${raw}`) as Hex;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error(
      'PRIVATE_KEY is invalid. Expected a 64-character hex string (with or without 0x prefix).',
    );
  }
  return normalized;
}

/**
 * Returns a ClientEvmSigner composed from a viem local account + public client.
 * The signer provides `address` + `signTypedData` for EIP-3009 authorization,
 * and `readContract` for Permit2 extension enrichment when the server advertises
 * EIP-2612 gas sponsoring.
 */
export function getSigner(network: string) {
  const config = getNetworkConfig(network);
  const account = privateKeyToAccount(getPrivateKey());
  const publicClient = createPublicClient({ chain: config.chain, transport: http() });
  return toClientEvmSigner(
    {
      address: account.address,
      signTypedData: (message) => account.signTypedData(message as Parameters<typeof account.signTypedData>[0]),
    },
    { readContract: publicClient.readContract as never },
  );
}

export function getPublicClient(network: string) {
  const config = getNetworkConfig(network);
  return createPublicClient({ chain: config.chain, transport: http() });
}

export function getWalletAddress(): `0x${string}` {
  return privateKeyToAccount(getPrivateKey()).address;
}
