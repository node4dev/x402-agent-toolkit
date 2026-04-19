import { ethers } from 'ethers';
import { getWallet, getNetworkConfig } from '../wallet.js';
import { ERC20_ABI, getSpendCap, type NetworkConfig } from '../config.js';

const CONFIRM_TIMEOUT_MS = 120_000;

interface SendTokenInput {
  to: string;
  amount: string;
  token: 'ETH' | 'USDC';
  network: string;
}

function parseAmount(token: 'ETH' | 'USDC', amount: string): bigint {
  return token === 'USDC' ? ethers.parseUnits(amount, 6) : ethers.parseEther(amount);
}

function enforceSpendCap(token: 'ETH' | 'USDC', amount: string): void {
  const cap = getSpendCap(token);
  if (!cap) return;
  if (parseAmount(token, amount) > parseAmount(token, cap)) {
    const envVar = token === 'USDC' ? 'MAX_USDC_PER_TX' : 'MAX_ETH_PER_TX';
    throw new Error(
      `Amount ${amount} ${token} exceeds ${envVar}=${cap}. Lower the amount or raise the cap.`
    );
  }
}

async function waitForReceipt(tx: ethers.TransactionResponse, config: NetworkConfig) {
  try {
    const receipt = await tx.wait(1, CONFIRM_TIMEOUT_MS);
    return {
      block_number: receipt?.blockNumber ?? null,
      status: receipt?.status === 1 ? 'confirmed' : 'failed',
    };
  } catch {
    return {
      block_number: null,
      status: 'pending',
      note: `Transaction broadcast but confirmation timed out after ${CONFIRM_TIMEOUT_MS / 1000}s. Check ${config.explorerUrl}/tx/${tx.hash} for final status.`,
    };
  }
}

export async function handleSendToken(input: SendTokenInput) {
  const { to, amount, token, network } = input;

  let toAddress: string;
  try {
    toAddress = ethers.getAddress(to);
  } catch {
    throw new Error(`Invalid destination address: ${to}`);
  }

  enforceSpendCap(token, amount);

  const wallet = getWallet(network);
  const config = getNetworkConfig(network);

  const tx =
    token === 'ETH'
      ? await wallet.sendTransaction({ to: toAddress, value: parseAmount('ETH', amount) })
      : await new ethers.Contract(config.usdcAddress, ERC20_ABI, wallet).transfer(
          toAddress,
          parseAmount('USDC', amount)
        );

  const receipt = await waitForReceipt(tx, config);

  return {
    tx_hash: tx.hash,
    explorer_url: `${config.explorerUrl}/tx/${tx.hash}`,
    from: wallet.address,
    to: toAddress,
    amount,
    token,
    network: config.label,
    ...(token === 'USDC' ? { usdc_contract: config.usdcAddress } : {}),
    ...receipt,
  };
}
