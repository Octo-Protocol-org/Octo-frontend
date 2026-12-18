"use client";

import { useCallback, useRef } from "react";
import { uploadImage } from "./uploads";

/**
 * Uploads an image at most once per picked file: a save that fails after the upload reuses the
 * stored URL on retry instead of leaving another orphaned copy on Cloudinary.
 */
export function useImageUpload(token: string | null) {
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  return useCallback(
    async (file: File, signal?: AbortSignal): Promise<string> => {
      if (uploaded.current?.file === file) return uploaded.current.url;
      if (!token) throw new Error("You are signed out. Sign in again to upload.");
      const url = await uploadImage(token, file, { signal });
      uploaded.current = { file, url };
      return url;
    },
    [token],
  );
}
