import crypto from "crypto";
import fs from "fs";
import path from "path";
import { env } from "../config/env";

export interface MetadataPayload {
  name: string;
  description: string;
  image: string;
  category: string;
  mediaType: string;
  attributes?: Array<{ trait_type: string; value: string }>;
}

export interface StoredAssetResult {
  mediaUrl: string;
  tokenURI: string;
  metadata: MetadataPayload;
}

/**
 * Local storage implementation for development.
 * Saves media and ERC-721 metadata JSON under /uploads so tokenURI resolves over HTTP.
 * Can be swapped to IPFS (e.g., Pinata) via STORAGE_MODE=ipfs later.
 */
export function storeAssetLocally(
  fileBuffer: Buffer,
  originalName: string,
  meta: {
    name: string;
    description: string;
    category: string;
    mediaType: string;
  }
): StoredAssetResult {
  const mediaDir = path.join(env.uploadsDir, "media");
  const metadataDir = path.join(env.uploadsDir, "metadata");
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(metadataDir, { recursive: true });

  const id = crypto.randomUUID();
  const ext = path.extname(originalName) || ".bin";
  const mediaFilename = `${id}${ext}`;
  const metadataFilename = `${id}.json`;

  fs.writeFileSync(path.join(mediaDir, mediaFilename), fileBuffer);

  const mediaUrl = `${env.baseUrl}/uploads/media/${mediaFilename}`;
  const metadata: MetadataPayload = {
    name: meta.name,
    description: meta.description,
    image: mediaUrl,
    category: meta.category,
    mediaType: meta.mediaType,
    attributes: [
      { trait_type: "Category", value: meta.category },
      { trait_type: "Media Type", value: meta.mediaType },
    ],
  };

  fs.writeFileSync(
    path.join(metadataDir, metadataFilename),
    JSON.stringify(metadata, null, 2),
    "utf8"
  );

  const tokenURI = `${env.baseUrl}/uploads/metadata/${metadataFilename}`;
  return { mediaUrl, tokenURI, metadata };
}
