"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { UploadResponse, uploadAsset } from "@/lib/api";
import { getNFTContract } from "@/lib/contracts";

const CATEGORIES = [
  "Digital Art",
  "Photography",
  "Music",
  "Videos",
  "3D Models",
  "Digital Collectibles",
  "Gaming Assets",
  "Digital Certificates",
  "Tokenized Physical",
];

export default function CreatePage() {
  const router = useRouter();
  const { address, signer, isWrongNetwork, connectWallet, switchToHardhat, refreshBalance } =
    useWallet();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Digital Art");
  const [royaltyPct, setRoyaltyPct] = useState(5);

  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [aiWarning, setAiWarning] = useState<UploadResponse["aiCheck"]>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (selected: File | null) => {
    setFile(selected);
    setErrorMsg("");
    setAiWarning(null);
    if (selected && selected.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(selected));
    } else {
      setPreviewUrl(null);
    }
  };

  const inferMediaType = (f: File) => {
    if (f.type.startsWith("image/")) return "image";
    if (f.type.startsWith("audio/")) return "audio";
    if (f.type.startsWith("video/")) return "video";
    if (category.includes("3D")) return "3d";
    if (category.includes("Certificate")) return "certificate";
    return "other";
  };

  const extractVideoFrame = (videoFile: File): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      const url = URL.createObjectURL(videoFile);
      video.src = url;

      video.onloadeddata = () => {
        video.currentTime = Math.min(0.5, video.duration / 2 || 0);
      };
      video.onseeked = () => {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 256;
        canvas.height = video.videoHeight || 256;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => {
            URL.revokeObjectURL(url);
            resolve(blob);
          }, "image/png");
        } else {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
    });
  };

  const handleCreateAndMint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setAiWarning(null);

    if (!address || !signer) {
      await connectWallet();
      return;
    }
    if (isWrongNetwork) {
      await switchToHardhat();
      return;
    }
    if (!file || !name.trim()) {
      setErrorMsg("Please choose a file and enter a title.");
      return;
    }

    setSubmitting(true);
    try {
      // Step 1: Upload & AI Duplicate Check (extract keyframe if video)
      setStatusMsg("1/3 Checking originality with AI & saving metadata...");
      const formData = new FormData();
      formData.append("file", file);
      formData.append("name", name.trim());
      formData.append("description", description.trim());
      formData.append("category", category);
      formData.append("mediaType", inferMediaType(file));

      let videoThumb: Blob | null = null;
      if (file.type.startsWith("video/")) {
        videoThumb = await extractVideoFrame(file);
        if (videoThumb) {
          formData.append("thumbnail", videoThumb, "frame.png");
        }
      }

      const uploaded = await uploadAsset(formData);
      if (uploaded.aiCheck?.status === "warning") {
        setAiWarning(uploaded.aiCheck);
      }

      // Step 2: Mint on MarketplaceNFT.sol
      setStatusMsg("2/3 Please confirm the Mint transaction in MetaMask...");
      const nftContract = getNFTContract(signer);
      const royaltyBps = Math.round(royaltyPct * 100);
      const tx = await nftContract.mintNFT(uploaded.tokenURI, royaltyBps);

      setStatusMsg("3/3 Waiting for blockchain confirmation...");
      const receipt = await tx.wait();

      // Extract minted tokenId from NFTMinted event
      let mintedTokenId: number | null = null;
      for (const log of receipt.logs) {
        try {
          const parsed = nftContract.interface.parseLog(log);
          if (parsed?.name === "NFTMinted") {
            mintedTokenId = Number(parsed.args[0]);
            break;
          }
        } catch {
          // ignore other logs
        }
      }

      // Register file hash + visual fingerprint in AI index
      if (mintedTokenId) {
        const hashForm = new FormData();
        hashForm.append("asset_id", `nft_${mintedTokenId}`);
        hashForm.append("file", file);
        await fetch("http://127.0.0.1:8000/index-file-hash", {
          method: "POST",
          body: hashForm,
        }).catch(() => {});

        const visualFile = file.type.startsWith("image/") ? file : videoThumb;
        if (visualFile) {
          const regForm = new FormData();
          regForm.append("asset_id", `nft_${mintedTokenId}`);
          regForm.append("file", visualFile, "frame.png");
          await fetch("http://127.0.0.1:8000/index-asset", {
            method: "POST",
            body: regForm,
          }).catch(() => {});
        }
      }

      await refreshBalance();
      setStatusMsg("Minted successfully! Redirecting...");

      setTimeout(() => {
        router.push(mintedTokenId ? `/asset/${mintedTokenId}` : "/explore");
      }, 1500);
    } catch (err: unknown) {
      const eObj = err as Error & { aiCheck?: UploadResponse["aiCheck"] };
      if (eObj.aiCheck) setAiWarning(eObj.aiCheck);
      setErrorMsg(eObj.message || "Something went wrong while minting.");
      setStatusMsg("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Create &amp; Mint NFT</h1>
        <p className="mt-1 text-sm text-slate-400">
          Your upload is verified by AI for duplicate protection before minting
          to the blockchain.
        </p>
      </div>

      <form
        onSubmit={handleCreateAndMint}
        className="glass-card space-y-6 rounded-3xl p-6 sm:p-8"
      >
        {/* File Dropzone */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-200">
            Upload Creation
          </label>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] p-8 text-center hover:border-violet-500/50 transition">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Preview"
                className="max-h-64 rounded-xl object-contain"
              />
            ) : (
              <div className="space-y-2">
                <UploadCloud className="mx-auto h-10 w-10 text-violet-400" />
                <p className="text-sm font-medium text-slate-200">
                  {file ? file.name : "Click to upload image, audio, video, or 3D file"}
                </p>
                <p className="text-xs text-slate-500">
                  PNG, JPG, WEBP, MP3, MP4, GLB up to 25 MB
                </p>
              </div>
            )}
            <input
              type="file"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {/* Name & Category */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-200">
              Title
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Cyber Horizon #01"
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-200">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0F1629] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-200">
            Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tell collectors the story behind this creation..."
            className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        {/* Royalty Slider */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <label className="font-medium text-slate-200">
              Creator Royalty (on secondary resales)
            </label>
            <span className="font-semibold text-violet-300">{royaltyPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={royaltyPct}
            onChange={(e) => setRoyaltyPct(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        {/* Alerts */}
        {aiWarning && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">
                AI Similarity Check ({Math.round(aiWarning.similarity * 100)}%)
              </p>
              <p className="text-xs text-amber-200/80">{aiWarning.reason}</p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <p>{errorMsg}</p>
          </div>
        )}

        {statusMsg && (
          <div className="flex items-center gap-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4 text-sm text-cyan-200">
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            )}
            <p>{statusMsg}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 hover:opacity-90 disabled:opacity-50 transition"
        >
          <Sparkles className="h-4 w-4" />
          {!address
            ? "Connect Wallet to Mint"
            : isWrongNetwork
              ? "Switch to Hardhat Local (31337)"
              : submitting
                ? "Processing..."
                : "Verify Originality & Mint NFT"}
        </button>
      </form>
    </div>
  );
}
