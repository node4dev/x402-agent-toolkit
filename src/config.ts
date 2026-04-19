export interface NetworkConfig {
  chain: string;
  network: string;
  label: string;
  rpcUrl: string;
  chainId: number;
  explorerUrl: string;
  usdcAddress: string;
}

export const NETWORKS: Record<string, NetworkConfig> = {
  'base-sepolia': {
    chain: 'base',
    network: 'sepolia',
    label: 'base-sepolia',
    rpcUrl: 'https://sepolia.base.org',
    chainId: 84532,
    explorerUrl: 'https://sepolia.basescan.org',
    usdcAddress: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  },
  'base-mainnet': {
    chain: 'base',
    network: 'mainnet',
    label: 'base-mainnet',
    rpcUrl: 'https://mainnet.base.org',
    chainId: 8453,
    explorerUrl: 'https://basescan.org',
    usdcAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  },
};

export const ERC20_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
];

export function getSpendCap(token: 'ETH' | 'USDC'): string | null {
  const key = token === 'USDC' ? 'MAX_USDC_PER_TX' : 'MAX_ETH_PER_TX';
  const raw = process.env[key]?.trim();
  return raw ? raw : null;
}
