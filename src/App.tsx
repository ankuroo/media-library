import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./app/Layout";
import { UpdatePrompt } from "./app/UpdatePrompt";
import { BookDetailScreen } from "./screens/BookDetailScreen";
import { InboxScreen } from "./screens/InboxScreen";
import { LibraryScreen } from "./screens/LibraryScreen";
import { QueueScreen } from "./screens/QueueScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { TasteScreen } from "./screens/TasteScreen";
import { Placeholder } from "./screens/Placeholder";
import { ShareScreen } from "./screens/ShareScreen";
import { ToastProvider } from "./ui/toast";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <ScrollToTop />
        <UpdatePrompt />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LibraryScreen />} />
            <Route path="queue" element={<QueueScreen />} />
            <Route path="taste" element={<TasteScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
            <Route path="inbox" element={<InboxScreen />} />
            <Route path="book/:id" element={<BookDetailScreen />} />
            <Route path="share" element={<ShareScreen />} />
            <Route path="*" element={<Placeholder title="Not found" back />} />
          </Route>
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
