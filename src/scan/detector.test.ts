import { describe, expect, it } from "vitest";
import { isbnsFrom } from "./detector";

describe("isbnsFrom", () => {
  it("keeps valid book barcodes only", () => {
    expect(isbnsFrom(["9781635575637", "5012345678900", "9781635575630", "978163557563"])).toEqual(["9781635575637"]);
  });
});
