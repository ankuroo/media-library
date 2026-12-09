import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { DexieRepository } from "../data/dexieRepository";
import { LookupError, type BookMatch } from "../metadata/types";
import { pendingScan } from "./match";
import { fromQuickCapture } from "./newItem";
import { resolvePendingScans } from "./pendingScans";

const match = (isbn: string, title: string): BookMatch => ({ source: "openlibrary", title, creator: "A. Writer", isbn, subjects: [], contents: [], ids: {} });

let n = 0;
async function setup() {
  const repo = new DexieRepository(`pending-${++n}`);
  await repo.saveItem(pendingScan("9780000000001", "a", "owned"));
  await repo.saveItem(pendingScan("9780000000002", "b", "wishlist"));
  await repo.saveItem({ ...pendingScan("9780000000003", "c", "inbox"), details: { isbn: "9780000000003", no_match: true } });
  await repo.saveItem(fromQuickCapture({ title: "wool", destination: "inbox" }, "q"));
  return repo;
}

describe("resolvePendingScans", () => {
  it("promotes known ISBNs, marks unknown ones, skips no-match scans and quick captures", async () => {
    const repo = await setup();
    const asked: string[] = [];
    const r = await resolvePendingScans(repo, {
      byIsbn: async (isbn) => {
        asked.push(isbn);
        return isbn.endsWith("1") ? match(isbn, "Found") : null;
      },
    });
    expect(asked).toEqual(["9780000000001", "9780000000002"]);
    expect(r.matched.map((i) => i.id)).toEqual(["a"]);
    expect(r.noMatch).toBe(1);
    const a = (await repo.getItem("a"))!;
    expect(a).toMatchObject({ title: "Found", match_status: "matched", ownership: "owned" });
    expect((await repo.getItem("b"))!.details.no_match).toBe(true);
    expect((await repo.getItem("q"))!.match_status).toBe("unverified");
  });

  it("skips a scan whose lookup failed and goes on with the rest", async () => {
    const repo = await setup();
    const r = await resolvePendingScans(repo, {
      byIsbn: async (isbn) => {
        if (isbn.endsWith("1")) throw new LookupError("unreachable");
        return match(isbn, "Found");
      },
    });
    expect(r).toMatchObject({ failed: 1, interrupted: false });
    expect((await repo.getItem("a"))!.match_status).toBe("pending");
    expect((await repo.getItem("b"))!.match_status).toBe("matched");
  });

  it("stops when the connection drops and leaves the rest pending", async () => {
    const repo = await setup();
    const r = await resolvePendingScans(repo, {
      byIsbn: async () => {
        throw new LookupError("offline");
      },
    });
    expect(r).toEqual({ matched: [], noMatch: 0, failed: 0, interrupted: true });
    expect((await repo.getItem("a"))!.match_status).toBe("pending");
    expect((await repo.getItem("b"))!.details.no_match).toBeUndefined();
  });
});
