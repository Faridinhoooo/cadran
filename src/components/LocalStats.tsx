"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function localCount(event: {kind:"quiz"; budget:number; brands:string[]} | {kind:"fiche"; id:string} | {kind:"clic"; host:string}) {
  if (process.env.NODE_ENV !== "development" || !["localhost", "127.0.0.1"].includes(location.hostname)) return;
  void fetch("/api/admin/stats", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event),
    keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
  }).catch(() => {});
}

export function LocalStats() {
  const path = usePathname();
  const last = useRef("");
  useEffect(() => {
    if (path === last.current) return;
    last.current = path;
    const id = path.match(/^\/telephone\/([^/]+)$/)?.[1];
    if (id) localCount({ kind:"fiche", id });
  }, [path]);
  useEffect(() => {
    function click(e: MouseEvent) {
      if (!e.isTrusted || e.defaultPrevented || e.button > 1 || !(e.target instanceof Element)) return;
      const link = e.target.closest("main a[href]");
      if (link instanceof HTMLAnchorElement && link.protocol === "https:" && link.target === "_blank") {
        localCount({ kind:"clic", host:link.hostname });
      }
    }
    document.addEventListener("click", click);
    document.addEventListener("auxclick", click);
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("auxclick", click);
    };
  }, []);
  return null;
}
