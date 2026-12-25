import { env } from "../config/env";

export interface DuplicateCheckResult {
  is_duplicate: boolean;
  status: "unique" | "warning" | "duplicate";
  similarity: number;
  phash_distance: number | null;
  matched_asset_id: string | null;
  reason: string;
}

export async function checkDuplicateImage(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<DuplicateCheckResult> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  form.append("file", blob, filename);

  const res = await fetch(`${env.aiServiceUrl}/check-duplicate`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`AI service error (${res.status}): ${detail}`);
  }

  return (await res.json()) as DuplicateCheckResult;
}

export async function indexAssetInAI(
  assetId: string,
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<void> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  form.append("asset_id", assetId);
  form.append("file", blob, filename);

  const res = await fetch(`${env.aiServiceUrl}/index-asset`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text();
    console.warn(`Failed to index asset in AI service: ${detail}`);
  }
}

export async function checkFileHash(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<DuplicateCheckResult> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  form.append("file", blob, filename);

  const res = await fetch(`${env.aiServiceUrl}/check-file-hash`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`AI service error (${res.status}): ${detail}`);
  }
  return (await res.json()) as DuplicateCheckResult;
}

export async function indexFileHash(
  assetId: string,
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<void> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
  form.append("asset_id", assetId);
  form.append("file", blob, filename);

  await fetch(`${env.aiServiceUrl}/index-file-hash`, {
    method: "POST",
    body: form,
  }).catch(() => {});
}
