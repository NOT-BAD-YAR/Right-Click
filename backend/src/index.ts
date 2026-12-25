import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";
import assetsRoutes from "./routes/assets.routes";
import marketplaceRoutes from "./routes/marketplace.routes";
import profileRoutes from "./routes/profile.routes";
import uploadRoutes from "./routes/upload.routes";
import { startBlockchainIndexer } from "./services/indexer.service";

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(env.uploadsDir));

let indexerConnected = false;

app.get("/health", async (_req, res) => {
  const assetCount = await prisma.asset.count();
  res.json({
    status: "ok",
    storageMode: env.storageMode,
    indexerConnected,
    indexedAssets: assetCount,
  });
});

app.use("/api/upload", uploadRoutes);
app.use("/api/assets", assetsRoutes);
app.use("/api", marketplaceRoutes);
app.use("/api/profile", profileRoutes);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    res.status(500).json({ error: err.message || "Internal server error" });
  }
);

app.listen(env.port, async () => {
  console.log(`Backend server running at ${env.baseUrl}`);

  try {
    await startBlockchainIndexer();
    indexerConnected = true;
  } catch (err) {
    console.warn(
      "Blockchain indexer did not connect yet (start Hardhat node + deploy:local):",
      err instanceof Error ? err.message : String(err)
    );
  }
});
