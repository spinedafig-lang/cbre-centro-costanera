"use client";

import React, { useEffect, useState } from "react";
import { fetchDriveBlobUrl } from "@/lib/google-drive";

export function DriveImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [resolved, setResolved] = useState<string>(src.startsWith("gdrive://") ? "" : src);

  useEffect(() => {
    let active = true;
    if (!src.startsWith("gdrive://")) {
      setResolved(src);
      return;
    }
    fetchDriveBlobUrl(src)
      .then((u) => {
        if (active) setResolved(u);
      })
      .catch(() => {
        if (active) setResolved("");
      });
    return () => {
      active = false;
    };
  }, [src]);

  if (!resolved) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-[10px] text-slate-400 ${className || ""}`}
      >
        {src.startsWith("gdrive://") ? "Drive..." : "Sin imagen"}
      </div>
    );
  }

  return <img src={resolved} alt={alt} className={className} />;
}

export function DriveFileLink({
  url,
  children,
  className,
}: {
  url: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [opening, setOpening] = useState(false);

  if (!url) return null;

  if (!url.startsWith("gdrive://")) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }

  const handleOpen = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (opening) return;
    setOpening(true);
    try {
      const objUrl = await fetchDriveBlobUrl(url);
      window.open(objUrl, "_blank", "noopener,noreferrer");
    } catch {
      alert("Conecta Google Drive para abrir este archivo privado.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <button type="button" onClick={handleOpen} className={className}>
      {opening ? "Abriendo Drive..." : children}
    </button>
  );
}
