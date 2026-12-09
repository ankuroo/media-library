import { createContext, useContext } from "react";
import type { Ownership } from "../data/types";
import type { AddMode, AddPrefill } from "../screens/AddSheet";

export interface AddRequest {
  /** Book or game; the Scan button on the Games library opens Add a game. */
  kind?: "book" | "game";
  destination?: Extract<Ownership, "inbox" | "wishlist" | "owned">;
  mode?: AddMode;
  prefill?: AddPrefill;
}
export const AddSheetContext = createContext<(req?: AddRequest) => void>(() => {});
export const useOpenAdd = () => useContext(AddSheetContext);
