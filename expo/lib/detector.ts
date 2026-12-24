export type Sighting = { thar: number; scorpio: number };

export const NOTHING: Sighting = { thar: 0, scorpio: 0 };

/**
 * Vehicles that are new in this snapshot. A car that stays in front of the camera across several snapshots is
 * counted once: only the rise above the previous snapshot counts.
 */
export function newSightings(previous: Sighting, current: Sighting): Sighting {
  return {
    thar: Math.max(0, current.thar - previous.thar),
    scorpio: Math.max(0, current.scorpio - previous.scorpio),
  };
}

export function addSightings(total: Sighting, extra: Sighting): Sighting {
  return { thar: total.thar + extra.thar, scorpio: total.scorpio + extra.scorpio };
}

export function inDanger(current: Sighting): boolean {
  return current.thar + current.scorpio > 0;
}

/** "THAR NEARBY", "SCORPIO NEARBY" or "THAR + SCORPIO NEARBY". */
export function dangerLabel(current: Sighting): string {
  const names = [current.thar > 0 ? "THAR" : null, current.scorpio > 0 ? "SCORPIO" : null].filter(Boolean);
  return `${names.join(" + ")} NEARBY`;
}
