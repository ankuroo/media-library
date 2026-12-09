import type { Item, Ownership, ReadStatus } from "../data/types";
import { collectionTally, tallyLabel } from "../domain/collections";

export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  inbox: "Inbox",
  wishlist: "Wishlist",
  owned: "Owned",
  borrowed: "Borrowed",
  passed: "Passed",
};
export const STATUS_LABEL: Record<ReadStatus, string> = {
  unread: "Unread",
  in_progress: "In progress",
  finished: "Finished",
  dropped: "Dropped",
};

export function OwnershipPill({ ownership }: { ownership: Ownership }) {
  return <span className={`pill pill--${ownership}`}>{OWNERSHIP_LABEL[ownership]}</span>;
}
export function StatusPill({ status }: { status: ReadStatus }) {
  return <span className={`pill pill--${status}`}>{STATUS_LABEL[status]}</span>;
}

/** Ownership and reading status as separate pills; a tally for each-story collections. */
export function ItemPills({ item, status, contents = [] }: { item: Item; status: ReadStatus; contents?: Item[] }) {
  const undecided = item.ownership === "inbox" || item.ownership === "passed";
  return (
    <div className="pills">
      {!item.parent_id && <OwnershipPill ownership={item.ownership} />}
      {!undecided &&
        (item.track_mode === "each_story" && (contents.length > 0 || item.contents_count) ? (
          <span className={`pill pill--${status === "finished" ? "finished" : "in_progress"}`}>
            {tallyLabel(collectionTally(contents, item.contents_count))}
          </span>
        ) : (
          <StatusPill status={status} />
        ))}
      {item.match_status === "unverified" && <span className="pill pill--pending">Needs details</span>}
      {item.match_status === "pending" && <span className="pill pill--pending">Pending</span>}
      {item.details.example && <span className="pill pill--example">Example</span>}
    </div>
  );
}
