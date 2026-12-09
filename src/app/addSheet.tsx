import { createContext, useContext } from "react";
import type { Ownership } from "../data/types";

export interface AddRequest {
  destination?: Extract<Ownership, "inbox" | "wishlist" | "owned">;
}
export const AddSheetContext = createContext<(req?: AddRequest) => void>(() => {});
export const useOpenAdd = () => useContext(AddSheetContext);
