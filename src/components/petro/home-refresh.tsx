"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const channelName = "bimenews:homepage";
const maxAgeOnReturn = 60_000;

// Only the signal crosses tabs. A browser restriction must never fail a save.
export function notifyHomeChanged() {
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage("changed");
    channel.close();
  } catch {
    // Browsers without BroadcastChannel still refresh when returning to the page.
  }
}

export default function HomeRefresh() {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = Date.now();
    let dirty = false;
    const resume = () => {
      if (document.hidden || (!dirty && Date.now() - lastRefresh < maxAgeOnReturn)) return;
      dirty = false;
      lastRefresh = Date.now();
      router.refresh();
    };
    const onSave = () => {
      dirty = true;
      resume();
    };
    const onPageHide = () => {
      // A back/forward cache restore can revive an old snapshot in seconds.
      dirty = true;
    };

    let channel: BroadcastChannel | undefined;
    try {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = onSave;
    } catch {
      // Cross-tab messaging is optional.
    }

    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", resume);
    return () => {
      channel?.close();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", resume);
    };
  }, [router]);

  return null;
}
