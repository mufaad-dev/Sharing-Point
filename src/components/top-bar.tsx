import Link from "next/link";
import { SiteName } from "./brand";
import { InstallApp } from "./install-app";
import { ThemeToggle } from "./theme-toggle";

export function TopBar() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
      <Link href="/" className="min-w-0">
        <SiteName />
      </Link>
      <div className="flex shrink-0 items-center">
        <InstallApp />
        <ThemeToggle />
      </div>
    </header>
  );
}
