import { ethers } from 'ethers';
import { getWallet, getNetworkConfig } from '../wallet.js';
import { ERC20_ABI } from '../config.js';

interface WalletBalanceInput {
  network: string;
}

export async function handleWalletBalance(input: WalletBalanceInput) {
  const { network } = input;

  const wallet = getWallet(network);
  const config = getNetworkConfig(network);
  const provider = wallet.provider!;

  const [ethBalance, usdcBalance] = await Promise.all([
    provider.getBalance(wallet.address),
    new ethers.Contract(config.usdcAddress, ERC20_ABI, provider).balanceOf(wallet.address),
  ]);

  return {
    address: wallet.address,
    network: config.label,
    eth_balance: ethers.formatEther(ethBalance),
    usdc_balance: ethers.formatUnits(usdcBalance, 6),
    explorer_url: `${config.explorerUrl}/address/${wallet.address}`,
  };
}
