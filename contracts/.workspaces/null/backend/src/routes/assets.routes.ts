import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const category = req.query.category
      ? String(req.query.category)
      : undefined;
    const mediaType = req.query.mediaType
      ? String(req.query.mediaType)
      : undefined;
    const owner = req.query.owner ? String(req.query.owner) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;

    const assets = await prisma.asset.findMany({
      where: {
        ...(category ? { category } : {}),
        ...(mediaType ? { mediaType } : {}),
        ...(owner ? { currentOwner: owner } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search } },
                { description: { contains: search } },
              ],
            }
          : {}),
      },
      include: {
        listings: { where: { status: "ACTIVE" }, take: 1 },
        auctions: { where: { settled: false }, take: 1 },
      },
      orderBy: { mintedAt: "desc" },
    });

    res.json({ assets });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch assets",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

router.get("/:tokenId", async (req, res) => {
  try {
    const tokenId = Number(req.params.tokenId);
    if (Number.isNaN(tokenId)) {
      res.status(400).json({ error: "Invalid tokenId" });
      return;
    }

    const asset = await prisma.asset.findUnique({
      where: { tokenId },
      include: {
        listings: { where: { status: "ACTIVE" }, orderBy: { createdAt: "desc" } },
        auctions: { where: { settled: false }, orderBy: { createdAt: "desc" } },
      },
    });

    if (!asset) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }

    res.json({ asset });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch asset",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

router.get("/:tokenId/history", async (req, res) => {
  try {
    const tokenId = Number(req.params.tokenId);
    if (Number.isNaN(tokenId)) {
      res.status(400).json({ error: "Invalid tokenId" });
      return;
    }

    const history = await prisma.ownershipEvent.findMany({
      where: { tokenId },
      orderBy: [{ blockNumber: "asc" }, { id: "asc" }],
    });

    res.json({ tokenId, history });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch ownership history",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

export default router;
