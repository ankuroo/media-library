import { describe, expect, it } from "vitest";
import game from "./fixtures/rawg-game-hollow.json";
import search from "./fixtures/rawg-search-hollow.json";
import { GameLookupError, Rawg, shortPlatform } from "./rawg";
import type { Fetcher } from "./types";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function fake(answer: (url: string) => Response | Promise<Response>): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    return answer(url);
  }) as Fetcher & { calls: string[] };
  f.calls = calls;
  return f;
}

describe("RAWG", () => {
  it("searches with the key and turns results into game matches", async () => {
    const f = fake(() => json(search));
    const r = new Rawg(f, () => "abc123", () => true);
    const [hk, silk] = await r.search("hollow  knight");
    expect(f.calls[0]).toBe("https://api.rawg.io/api/games?search=hollow%20knight&search_precise=true&page_size=10&key=abc123");
    expect(hk).toMatchObject({
      rawg_id: 9767,
      slug: "hollow-knight",
      title: "Hollow Knight",
      released: 2017,
      available_on: ["PC", "PS4", "Switch", "Xbox One", "Linux", "macOS"],
      genres: ["Action", "Indie", "Platformer"],
      tags: ["Singleplayer", "Story Rich"],
      image_url: "https://media.rawg.io/media/games/4cf/4cfc6b7f1850590a4634b08bfab308ab.jpg",
      screenshots: ["https://media.rawg.io/media/screenshots/ca4/ca4909c2379c114977b8b3309244e52a.jpg"],
      playtime: 7,
    });
    expect(silk.image_url).toBeUndefined();
    expect(silk.playtime).toBeUndefined();
  });

  it("fills in the developer, description and extra artwork", async () => {
    const f = fake((url) => json(url.includes("/games/9767") ? game : search));
    const r = new Rawg(f, () => "k", () => true);
    const [hk] = await r.search("hollow knight");
    const full = await r.details(hk);
    expect(full.developer).toBe("Team Cherry");
    expect(full.description).toMatch(/Metroidvania/);
    expect(full.screenshots[0]).toBe("https://media.rawg.io/media/screenshots/f3d/extra.jpg");
    expect(full.screenshots).toContain("https://media.rawg.io/media/screenshots/ca4/ca4909c2379c114977b8b3309244e52a.jpg");
  });

  it("says plainly what went wrong", async () => {
    const err = async (r: Rawg) => (await r.search("x").catch((e: GameLookupError) => e)) as GameLookupError;
    expect((await err(new Rawg(fake(() => json(search)), () => "", () => true))).reason).toBe("no-key");
    expect((await err(new Rawg(fake(() => json(search)), () => "k", () => false))).reason).toBe("offline");
    expect((await err(new Rawg(fake(() => json({}, 401)), () => "k", () => true))).reason).toBe("bad-key");
    expect((await err(new Rawg(fake(() => json({}, 500)), () => "k", () => true))).reason).toBe("unreachable");
    expect((await err(new Rawg(fake(() => Promise.reject(new TypeError("net"))), () => "k", () => true))).reason).toBe("unreachable");
  });

  it("shortens platform names for chips", () => {
    expect(shortPlatform("PlayStation 5")).toBe("PS5");
    expect(shortPlatform("Nintendo Switch")).toBe("Switch");
    expect(shortPlatform("Xbox Series S/X")).toBe("Xbox Series");
  });
});
