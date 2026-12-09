"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { goBack } from "@/lib/navigation";

/**
 * A back arrow. It returns to the in-app page that opened this one; when there is none
 * (direct link, reload, new tab) it goes to `href`, which defaults to /home. It never pushes
 * a new history entry, so pressing the system back afterwards does not bounce between pages.
 */
export default function BackLink({ href = "/home", className, children, ...rest }: { href?: string; className?: string; children: ReactNode; "aria-label"?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={className}
      replace
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        goBack(router, href);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
