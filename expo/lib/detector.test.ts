import { expect, test } from "bun:test";

import { addSightings, dangerLabel, inDanger, newSightings } from "./detector";

test("a Thar that stays in view is counted once", () => {
  let total = { thar: 0, scorpio: 0 };
  let previous = { thar: 0, scorpio: 0 };
  for (const frame of [{ thar: 1, scorpio: 0 }, { thar: 1, scorpio: 0 }, { thar: 1, scorpio: 0 }]) {
    total = addSightings(total, newSightings(previous, frame));
    previous = frame;
  }
  expect(total).toEqual({ thar: 1, scorpio: 0 });
});

test("a Thar that leaves and another that arrives are counted twice", () => {
  let total = { thar: 0, scorpio: 0 };
  let previous = { thar: 0, scorpio: 0 };
  for (const frame of [{ thar: 1, scorpio: 0 }, { thar: 0, scorpio: 0 }, { thar: 1, scorpio: 1 }]) {
    total = addSightings(total, newSightings(previous, frame));
    previous = frame;
  }
  expect(total).toEqual({ thar: 2, scorpio: 1 });
});

test("danger only when a Thar or Scorpio is in view", () => {
  expect(inDanger({ thar: 0, scorpio: 0 })).toBe(false);
  expect(inDanger({ thar: 0, scorpio: 1 })).toBe(true);
  expect(dangerLabel({ thar: 1, scorpio: 1 })).toBe("THAR + SCORPIO NEARBY");
  expect(dangerLabel({ thar: 0, scorpio: 2 })).toBe("SCORPIO NEARBY");
});
