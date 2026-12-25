"use client";

import { Box, FileCheck, Music, Video } from "lucide-react";

interface Props {
  mediaUrl: string;
  mediaType: string;
  name: string;
  className?: string;
}

export function MediaRenderer({
  mediaUrl,
  mediaType,
  name,
  className = "h-64 w-full",
}: Props) {
  const lower = mediaType.toLowerCase();

  if (lower.includes("video")) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <video
          src={mediaUrl}
          controls
          className="h-full w-full object-cover"
        />
        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs text-slate-200 backdrop-blur">
          <Video className="h-3.5 w-3.5 text-cyan-400" /> Video
        </span>
      </div>
    );
  }

  if (lower.includes("audio") || lower.includes("music")) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-violet-950/80 to-slate-900 p-6 ${className}`}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/20 border border-violet-400/30">
          <Music className="h-8 w-8 text-violet-300" />
        </div>
        <audio src={mediaUrl} controls className="w-full max-w-xs" />
      </div>
    );
  }

  if (lower.includes("3d") || lower.includes("certificate")) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-cyan-950/70 to-slate-900 p-6 text-center ${className}`}
      >
        {lower.includes("3d") ? (
          <Box className="h-12 w-12 text-cyan-300" />
        ) : (
          <FileCheck className="h-12 w-12 text-emerald-300" />
        )}
        <p className="text-sm font-medium text-slate-200">{name}</p>
        <a
          href={mediaUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-cyan-300 hover:bg-white/20"
        >
          Open Asset File
        </a>
      </div>
    );
  }

  return (
    <img
      src={mediaUrl}
      alt={name}
      className={`object-cover transition duration-500 group-hover:scale-105 ${className}`}
    />
  );
}
