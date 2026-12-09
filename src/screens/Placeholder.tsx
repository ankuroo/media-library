import { BackButton, TopBar } from "../ui/TopBar";

export function Placeholder({ title, back }: { title: string; back?: boolean }) {
  return (
    <main className="screen">
      <TopBar left={back ? <BackButton /> : undefined} />
      <h1 className="h1 page-head">{title}</h1>
    </main>
  );
}
