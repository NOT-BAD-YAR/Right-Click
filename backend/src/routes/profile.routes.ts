import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/:address", async (req, res) => {
  try {
    const address = req.params.address;
    const allAssets = await prisma.asset.findMany({
      include: {
        listings: { where: { status: "ACTIVE" }, take: 1 },
        auctions: { where: { settled: false }, take: 1 },
      },
      orderBy: { mintedAt: "desc" },
    });

    const normalized = address.toLowerCase();
    const created = allAssets.filter(
      (a) => a.creator.toLowerCase() === normalized
    );
    const owned = allAssets.filter(
      (a) => a.currentOwner.toLowerCase() === normalized
    );

    const activeListings = await prisma.listing.findMany({
      where: { status: "ACTIVE" },
      include: { asset: true },
    });
    const myListings = activeListings.filter(
      (l) => l.seller.toLowerCase() === normalized
    );

    res.json({
      address,
      created,
      owned,
      activeListings: myListings,
    });
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch profile",
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

export default router;
