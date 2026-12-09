"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, Clapperboard } from "lucide-react";
import ListingCard from "@/components/ListingCard";
import PosterName from "@/components/PosterName";
import { ListingFeedSkeleton } from "@/components/Skeletons";
import { type Listing } from "@/lib/api";
import { readSaved, type SavedPost } from "@/lib/social";
import RamaniLinkCard from "@/components/plans/RamaniLinkCard";
import { POST_ENTRY } from "@/lib/plans/copy";
import BackLink from "@/components/BackLink";

type SavedBlock =
  | { kind: "listings"; key: string; items: SavedPost[] }
  | { kind: "reel"; key: string; item: SavedPost };

function groupSaved(items: SavedPost[]): SavedBlock[] {
  const blocks: SavedBlock[] = [];
  for (const item of items) {
    if (item.kind === "reel") {
      blocks.push({ kind: "reel", key: item.id, item });
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (last?.kind === "listings") last.items.push(item);
    else blocks.push({ kind: "listings", key: item.id, items: [item] });
  }
  return blocks;
}

function ReelFavorite({ item }: { item: SavedPost }) {
  return (
    <Link href="/reels" className="estate-card block overflow-hidden">
      <div className="post-frame" style={{ backgroundColor: "var(--ink-2)" }}>
        {item.thumb_url || item.images?.[0] ? (
          <img src={item.thumb_url || item.images?.[0]} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Clapperboard size={28} color="var(--gold)" />
          </div>
        )}
        <div className="post-scrim" />
        <div className="absolute left-4 right-4 bottom-4">
          <PosterName item={item} tone="photo" />
          <p className="text-sm mt-1 truncate font-semibold post-caption">{item.title}</p>
        </div>
      </div>
    </Link>
  );
}

export default function FavoritesPage() {
  const [items, setItems] = useState<SavedPost[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      setItems(readSaved());
      setReady(true);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("jengo-saved", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("jengo-saved", sync);
    };
  }, []);

  return (
    <main className="min-h-screen" style={{ backgroundColor: "var(--paper)" }}>
      <header className="topbar">
        <div className="canvas flex items-center gap-3 px-5">
          <BackLink href="/home" className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="var(--ink)" />
          </BackLink>
          <div className="min-w-0">
            <h1 className="page-title">Favorites</h1>
            <p className="page-note">Saved listings and reels</p>
          </div>
        </div>
      </header>
      <div className="canvas px-4 pt-6 space-y-5">
        <RamaniLinkCard href="/plans/saved" title={POST_ENTRY.saved} hint={POST_ENTRY.savedHint} />
        {!ready && <ListingFeedSkeleton count={4} />}
        {ready && items.length === 0 && (
          <div className="empty-panel">
            <Bookmark size={28} color="var(--caramel)" className="mx-auto mb-3" />
            <p className="lead">No favorites yet</p>
            <p className="hint">Tap the heart on a listing, or save a reel, to see it here.</p>
          </div>
        )}
        {ready && groupSaved(items).map((block) => {
          const when = (block.kind === "reel" ? block.item.saved_at : block.items[0]?.saved_at || "").slice(0, 10);
          return block.kind === "reel" ? (
            <div key={block.key}>
              {when ? <p className="day-label">{when}</p> : null}
              <ReelFavorite item={block.item} />
            </div>
          ) : (
            <div key={block.key}>
              {when ? <p className="day-label">{when}</p> : null}
              <div className="listing-grid">
              {block.items.map((item, i) => (
                <ListingCard key={item.id} item={item as Listing} eager={i < 2} delay={i < 8 ? i * 50 : -1} defer={i >= 6} />
              ))}
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
