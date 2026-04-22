import { formatEther, formatUnits } from 'viem';
import { getPublicClient, getNetworkConfig, getWalletAddress } from '../wallet.js';
import { USDC_ABI, type SupportedNetwork } from '../config.js';

interface WalletBalanceInput {
  network: SupportedNetwork;
}

export async function handleWalletBalance(input: WalletBalanceInput) {
  const { network } = input;

  const config = getNetworkConfig(network);
  const client = getPublicClient(network);
  const address = getWalletAddress();

  const [ethBalance, usdcBalance] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({
      address: config.usdcAddress,
      abi: USDC_ABI,
      functionName: 'balanceOf',
      args: [address],
    }) as Promise<bigint>,
  ]);

  return {
    address,
    network: config.label,
    eth_balance: formatEther(ethBalance),
    usdc_balance: formatUnits(usdcBalance, 6),
    explorer_url: `${config.explorerUrl}/address/${address}`,
  };
}
