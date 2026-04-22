import { base, baseSepolia } from 'viem/chains';
import type { Chain } from 'viem';

export type SupportedNetwork = 'base-sepolia' | 'base-mainnet';

export interface NetworkConfig {
  label: SupportedNetwork;
  chain: Chain;
  caip2: `eip155:${number}`;
  explorerUrl: string;
  usdcAddress: `0x${string}`;
}

export const NETWORKS: Record<SupportedNetwork, NetworkConfig> = {
  'base-sepolia': {
    label: 'base-sepolia',
    chain: baseSepolia,
    caip2: 'eip155:84532',
    explorerUrl: 'https://sepolia.basescan.org',
    usdcAddress: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  },
  'base-mainnet': {
    label: 'base-mainnet',
    chain: base,
    caip2: 'eip155:8453',
    explorerUrl: 'https://basescan.org',
    usdcAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  },
};

export const USDC_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
] as const;

/**
 * USDC uses 6 decimals on Base — a user-supplied "0.5" in env means 0.5 USDC =
 * 500_000 base units. Returns null when no cap is configured.
 */
export function getMaxUsdcBaseUnits(): bigint | null {
  const raw = process.env.MAX_USDC_PER_REQUEST?.trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(
      `MAX_USDC_PER_REQUEST=${raw} is not a non-negative number. Use e.g. "0.10" for 10 cents.`,
    );
  }
  return BigInt(Math.floor(n * 1_000_000));
}
