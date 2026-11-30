"use client";

import { usePathname } from "next/navigation";
import { setLocale } from "./locale-actions";
import type { Locale } from "@/lib/i18n";

// FR / EN pill — the same gold toggle as the sign-in page.
export default function LocaleSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname();

  return (
    <form action={setLocale} className="locale-pill">
      <input type="hidden" name="returnTo" value={pathname} />
      <button type="submit" name="locale" value="fr" className={locale === "fr" ? "on" : ""} aria-pressed={locale === "fr"}>
        FR
      </button>
      <button type="submit" name="locale" value="en" className={locale === "en" ? "on" : ""} aria-pressed={locale === "en"}>
        EN
      </button>
    </form>
  );
}
