import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useOpenAdd } from "../app/addSheet";
import { parseShare } from "../domain/share";

/** Target of the Android share sheet: opens Quick capture filled in, headed for the Inbox. */
export function ShareScreen() {
  const [params] = useSearchParams();
  const openAdd = useOpenAdd();
  const nav = useNavigate();
  useEffect(() => {
    const shared = parseShare(params);
    nav("/inbox", { replace: true });
    openAdd({ destination: "inbox", mode: "quick", prefill: { title: shared.title, creator: shared.creator, note: shared.note, url: shared.url, isbn: shared.isbn, source: "Shared link" } });
  }, [params, openAdd, nav]);
  return null;
}
