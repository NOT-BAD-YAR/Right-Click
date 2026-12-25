"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { ethers } from "ethers";
import { TARGET_CHAIN_ID } from "@/lib/contracts";

interface WalletContextValue {
  address: string | null;
  chainId: number | null;
  balanceEth: string;
  isWrongNetwork: boolean;
  isConnecting: boolean;
  signer: ethers.Signer | null;
  provider: ethers.BrowserProvider | null;
  connectWallet: () => Promise<void>;
  switchToHardhat: () => Promise<void>;
  refreshBalance: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue>({
  address: null,
  chainId: null,
  balanceEth: "0",
  isWrongNetwork: false,
  isConnecting: false,
  signer: null,
  provider: null,
  connectWallet: async () => {},
  switchToHardhat: async () => {},
  refreshBalance: async () => {},
});

declare global {
  interface Window {
    ethereum?: ethers.Eip1193Provider & {
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [balanceEth, setBalanceEth] = useState("0");
  const [isConnecting, setIsConnecting] = useState(false);
  const [signer, setSigner] = useState<ethers.Signer | null>(null);
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null);

  const syncWallet = useCallback(async (requestAccess: boolean) => {
    if (typeof window === "undefined" || !window.ethereum) return;

    try {
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      const accounts = requestAccess
        ? ((await window.ethereum.request({
            method: "eth_requestAccounts",
          })) as string[])
        : ((await window.ethereum.request({
            method: "eth_accounts",
          })) as string[]);

      const network = await browserProvider.getNetwork();
      const currentChain = Number(network.chainId);
      setChainId(currentChain);
      setProvider(browserProvider);

      if (accounts && accounts.length > 0) {
        const activeSigner = await browserProvider.getSigner();
        const addr = await activeSigner.getAddress();
        const bal = await browserProvider.getBalance(addr);
        setSigner(activeSigner);
        setAddress(addr);
        setBalanceEth(Number(ethers.formatEther(bal)).toFixed(3));
      } else {
        setSigner(null);
        setAddress(null);
        setBalanceEth("0");
      }
    } catch (err) {
      console.warn("Wallet sync warning:", err);
    }
  }, []);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      alert("MetaMask is not installed! Please install MetaMask to continue.");
      return;
    }
    setIsConnecting(true);
    try {
      await syncWallet(true);
    } finally {
      setIsConnecting(false);
    }
  }, [syncWallet]);

  const switchToHardhat = useCallback(async () => {
    if (!window.ethereum) return;
    const hexChainId = `0x${TARGET_CHAIN_ID.toString(16)}`;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: hexChainId,
              chainName: "Hardhat Local",
              rpcUrls: ["http://127.0.0.1:8545"],
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            },
          ],
        });
      }
    }
    await syncWallet(false);
  }, [syncWallet]);

  const refreshBalance = useCallback(async () => {
    if (!provider || !address) return;
    const bal = await provider.getBalance(address);
    setBalanceEth(Number(ethers.formatEther(bal)).toFixed(3));
  }, [provider, address]);

  useEffect(() => {
    syncWallet(false);

    const eth = window.ethereum;
    if (!eth?.on) return;

    const handleAccountsChanged = () => syncWallet(false);
    const handleChainChanged = () => syncWallet(false);

    eth.on("accountsChanged", handleAccountsChanged);
    eth.on("chainChanged", handleChainChanged);

    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
      eth.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [syncWallet]);

  const isWrongNetwork =
    address !== null && chainId !== null && chainId !== TARGET_CHAIN_ID;

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        balanceEth,
        isWrongNetwork,
        isConnecting,
        signer,
        provider,
        connectWallet,
        switchToHardhat,
        refreshBalance,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export const useWallet = () => useContext(WalletContext);
