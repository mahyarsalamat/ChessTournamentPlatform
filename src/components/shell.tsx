import { ChessKnight } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { SITE_NAME } from "@/lib/site";
import type { Calendar } from "@/lib/dates";
import { HeaderAuth } from "./header-auth";
import { Navigation } from "./navigation";
import { Preferences } from "./preferences";

export function Header({ calendar }: { calendar: Calendar }) {
  return (
    <header className="checkerboard border-b bg-card">
      <div className="shell flex min-h-18 items-center justify-between gap-2 lg:min-h-21">
        <Link href="/" className="flex items-center gap-3 rounded-md font-bold sm:text-xl" aria-label={SITE_NAME}>
          <span className="grid size-11 place-items-center rounded-md bg-primary text-primary-foreground">
            <ChessKnight size={27} aria-hidden />
          </span>
          <span className="hidden sm:block">{SITE_NAME}</span>
        </Link>
        <Navigation />
        <div className="flex items-center gap-2 sm:gap-4">
          <Preferences calendar={calendar} />
          <span className="hidden h-6 border-s sm:block" aria-hidden />
          <HeaderAuth />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t bg-card text-sm text-muted-foreground">
      <div className="shell flex min-h-18 items-center justify-center">
        <span className="flex items-center gap-2 font-bold">
          <ChessKnight size={21} aria-hidden />{SITE_NAME}
        </span>
      </div>
    </footer>
  );
}
