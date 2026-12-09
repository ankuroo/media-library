import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { repo } from "../data";
import { blankItem } from "../domain/newItem";
import { drop, finish, startReading } from "../domain/transitions";
import { saveReflection, updateItem } from "./actions";

describe("reflections over time", () => {
  it("adds a reflection on each finish or drop, and edits keep the date", async () => {
    await repo.saveItem({ ...blankItem("r1", "2026-11-01T00:00:00.000Z"), ownership: "owned" });
    await updateItem("r1", (i) => startReading(i, "2026-12-01"));
    await updateItem("r1", (i) => drop(i));
    await saveReflection("r1", { worked: [], didnt: ["Pacing"] }, undefined, "dropped");
    await updateItem("r1", (i) => finish(i, "2026-12-08"));
    await saveReflection("r1", { worked: ["Ending"], didnt: [] }, undefined, "finished");
    let list = await repo.listReflections("r1");
    expect(list.map((r) => [r.kind, r.worked, r.didnt])).toEqual([
      ["dropped", [], ["Pacing"]],
      ["finished", ["Ending"], []],
    ]);
    const first = list[0];
    await saveReflection("r1", { worked: ["Ideas"], didnt: ["Pacing"], note: " slow start " }, first);
    list = await repo.listReflections("r1");
    expect(list[0]).toEqual({ ...first, worked: ["Ideas"], note: "slow start" });
    expect((await repo.listReadingDays()).map((d) => d.date)).toEqual(expect.arrayContaining(["2026-12-01", "2026-12-08"]));
  });
});
