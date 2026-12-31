"use client";

import { useEffect, useState } from "react";
import type { PublicRank } from "@/lib/public-meta";
import { getMostRecentlyCreatedId } from "@/lib/utils";
import type { Environment } from "@/types/database";

type Snapshot = { id: string; name: string; ranks: PublicRank[] };

export function useOpponentRanks(environments: Environment[]): readonly PublicRank[] {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const id = getMostRecentlyCreatedId(environments);
  const name = environments.find(row => row.id === id)?.name;
  const unique = environments.filter(row => row.name === name).length === 1;
  useEffect(() => {
    if (!unique || !id || !name) return;
    const controller = new AbortController();
    void fetch("/api/matches/encounters", {
      signal: controller.signal, credentials: "omit", cache: "no-store"
    }).then(response => response.ok ? response.json() : null).then(data => {
      if (!controller.signal.aborted && data?.environmentName === name && Array.isArray(data.encounters)) {
        setSnapshot({ id, name, ranks: data.encounters });
      }
    }).catch(() => { /* The class picker always works without this shortcut. */ });
    return () => controller.abort();
  }, [id, name, unique]);

  return unique && snapshot && snapshot.id === id && snapshot.name === name ? snapshot.ranks : [];
}
