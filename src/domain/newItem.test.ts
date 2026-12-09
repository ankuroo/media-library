import { describe, expect, it } from "vitest";
import { applyFields, fieldsFrom } from "../ui/ItemForm";
import { blankItem, findDuplicate, fromQuickCapture, withDestination } from "./newItem";

describe("new items", () => {
  it("quick capture saves as unverified with where it came from", () => {
    const i = fromQuickCapture(
      { title: " Our Wives Under the Sea ", source: "Recommended", recommended_by: "Priya", note: "Unsettling", destination: "inbox" },
      "x",
    );
    expect(i).toMatchObject({
      title: "Our Wives Under the Sea",
      creator: "",
      ownership: "inbox",
      status: "unread",
      match_status: "unverified",
      source: "Recommended",
      recommended_by: "Priya",
      notes: "Unsettling",
    });
  });

  it("manual entry fills details from the form and sets the destination", () => {
    const f = { ...fieldsFrom(), title: "Dust", creator: "Hugh Howey", pages: "460", series: "Silo", position: "3", isbn: "978-1-4767-3", tags: "sci-fi, silo, sci-fi" };
    const i = withDestination(applyFields(blankItem("y"), f), "owned");
    expect(i).toMatchObject({ title: "Dust", ownership: "owned", match_status: "matched", tags: ["sci-fi", "silo"] });
    expect(i.details).toEqual({ pages: 460, series: "Silo", position: 3, isbn: "978147673", publisher: undefined });
    expect(i.track_mode).toBeUndefined();
  });

  it("a manual collection takes a tracking mode", () => {
    const f = { ...fieldsFrom(), title: "Verne", form: "collection" as const };
    expect(withDestination(applyFields(blankItem("z"), f), "owned", "each_story").track_mode).toBe("each_story");
  });

  it("finds duplicates by title, and author when both are known", () => {
    const items = [{ ...blankItem("a"), title: "Hooked", creator: "Asako Yuzuki", ownership: "passed" as const }];
    expect(findDuplicate(items, "hooked")?.id).toBe("a");
    expect(findDuplicate(items, "Hooked", "asako yuzuki")?.id).toBe("a");
    expect(findDuplicate(items, "Hooked", "Someone Else")).toBeUndefined();
    expect(findDuplicate(items, "")).toBeUndefined();
  });
});
