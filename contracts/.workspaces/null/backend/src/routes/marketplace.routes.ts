import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/listings", async (_req, res) => {
  try {
    const listings = await prisma.listing.findMany({
      where: { status: "ACTIVE" },
      include: { asset: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ listings });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch listings",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

router.get("/auctions", async (_req, res) => {
  try {
    const auctions = await prisma.auction.findMany({
      where: { settled: false },
      include: { asset: true },
      orderBy: { endTime: "asc" },
    });
    res.json({ auctions });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch auctions",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

export default router;
