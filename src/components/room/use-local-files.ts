"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadLocalCopies, toLocalCopy, type LocalCopy } from "@/lib/local-files";

/** Links to the copies of this room's files that live in this browser. */
export function useLocalFiles(code: string) {
  const [copies, setCopies] = useState<ReadonlyMap<string, LocalCopy>>(new Map());
  const urls = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    const mine = urls.current;
    loadLocalCopies(code).then((found) => {
      if (cancelled) return found.forEach((copy) => URL.revokeObjectURL(copy.href));
      found.forEach((copy) => mine.add(copy.href));
      setCopies((current) => new Map([...found, ...current]));
    });
    return () => {
      cancelled = true;
      mine.forEach((href) => URL.revokeObjectURL(href));
      mine.clear();
    };
  }, [code]);

  const add = useCallback((fileId: string, blob: Blob, name: string, mime: string) => {
    const copy = toLocalCopy(blob, name, mime);
    urls.current.add(copy.href);
    setCopies((current) => new Map(current).set(fileId, copy));
  }, []);

  return { copies, add };
}
