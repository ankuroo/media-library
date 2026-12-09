import { Link } from "react-router-dom";
import type { Item, ReadStatus } from "../data/types";
import { Cover } from "./Cover";
import { Icon } from "./Icon";
import { ItemPills } from "./ItemPills";
import { words } from "../domain/games";

export function bookPath(item: Pick<Item, "id">) {
  return `/book/${item.id}`;
}

interface Props {
  item: Item;
  status?: ReadStatus;
  contents?: Item[];
  /** Shown under the author, e.g. "In your Verne collection". */
  context?: string;
}

export function BookRow({ item, status = item.status, contents, context }: Props) {
  return (
    <Link className="row" to={bookPath(item)}>
      <Cover width={44} {...item} />
      <div className="row__main">
        <div className="title">{item.title}</div>
        <div className="meta" style={{ marginTop: 3 }}>
          {item.creator || words(item.type).creatorUnknown}
        </div>
        {context && <div className="note">{context}</div>}
        <div style={{ marginTop: 6 }}>
          <ItemPills item={item} status={status} contents={contents} />
        </div>
      </div>
      <span className="row__chev">
        <Icon name="chev" size={18} />
      </span>
    </Link>
  );
}
