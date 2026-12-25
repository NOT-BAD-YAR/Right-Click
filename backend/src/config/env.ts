import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const env = {
  port: Number(process.env.PORT || 4000),
  rpcUrl: process.env.RPC_URL || "http://127.0.0.1:8545",
  chainId: Number(process.env.CHAIN_ID || 31337),
  aiServiceUrl: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  storageMode: process.env.STORAGE_MODE || "local",
  baseUrl: process.env.BASE_URL || "http://127.0.0.1:4000",
  uploadsDir: path.resolve(__dirname, "../../uploads"),
};
