import { Router } from "express";
import multer from "multer";
import {
  checkDuplicateImage,
  checkFileHash,
  indexAssetInAI,
  indexFileHash,
} from "../services/aiCheck.service";
import { storeAssetLocally } from "../services/storage.service";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.post(
  "/",
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files as
        | Record<string, Express.Multer.File[]>
        | undefined;
      const file = files?.file?.[0];
      const thumbnail = files?.thumbnail?.[0];

      if (!file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }

      const name = String(req.body.name || "").trim();
      const description = String(req.body.description || "").trim();
      const category = String(req.body.category || "Digital Art").trim();
      const mediaType = String(
        req.body.mediaType ||
          (file.mimetype.startsWith("image/") ? "image" : "other")
      ).trim();

      if (!name) {
        res.status(400).json({ error: "Asset name is required" });
        return;
      }

      let aiCheck = null;
      try {
        // 1. Exact file hash check for ALL media types (video, audio, 3D, image, etc.)
        const hashCheck = await checkFileHash(
          file.buffer,
          file.originalname,
          file.mimetype
        );
        if (hashCheck.is_duplicate) {
          res.status(409).json({
            error: "Duplicate file detected. Minting blocked.",
            aiCheck: hashCheck,
          });
          return;
        }
        aiCheck = hashCheck;

        // 2. Visual AI duplicate check for images OR video keyframes
        const visualTarget = file.mimetype.startsWith("image/")
          ? file
          : thumbnail;
        if (visualTarget) {
          aiCheck = await checkDuplicateImage(
            visualTarget.buffer,
            visualTarget.originalname,
            visualTarget.mimetype
          );
          if (aiCheck.is_duplicate) {
            res.status(409).json({
              error: "Duplicate or copied visual content detected. Minting blocked.",
              aiCheck,
            });
            return;
          }
        }
      } catch (err) {
        res.status(503).json({
          error:
            "AI Duplicate Detection service is unavailable. Make sure ai-service is running on port 8000.",
          detail: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      const stored = storeAssetLocally(file.buffer, file.originalname, {
        name,
        description,
        category,
        mediaType,
      });

      if (req.body.autoIndexAssetId) {
        const aid = String(req.body.autoIndexAssetId);
        await indexFileHash(aid, file.buffer, file.originalname, file.mimetype);
        const visualTarget = file.mimetype.startsWith("image/")
          ? file
          : thumbnail;
        if (visualTarget) {
          await indexAssetInAI(
            aid,
            visualTarget.buffer,
            visualTarget.originalname,
            visualTarget.mimetype
          );
        }
      }

      res.status(201).json({
        mediaUrl: stored.mediaUrl,
        tokenURI: stored.tokenURI,
        metadata: stored.metadata,
        aiCheck,
      });
    } catch (err) {
      res.status(500).json({
        error: "Upload failed",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
);

export default router;
