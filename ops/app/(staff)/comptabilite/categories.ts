import type { IconName } from "../ModuleIcons";

// The folders of one month's accounting file. "sales" is read straight from Invoicing; the others
// are AccountingEntry rows filed by category.
export const ENTRY_CATEGORIES = ["purchase", "mission", "bank", "tax", "misc"] as const;
export const FOLDERS: { key: "sales" | (typeof ENTRY_CATEGORIES)[number]; icon: IconName; accent: string }[] = [
  { key: "sales", icon: "receipt", accent: "87, 211, 154" },
  { key: "purchase", icon: "cart", accent: "245, 160, 80" },
  { key: "mission", icon: "car", accent: "176, 140, 255" },
  { key: "bank", icon: "bank", accent: "95, 201, 214" },
  { key: "tax", icon: "landmark", accent: "239, 125, 108" },
  { key: "misc", icon: "folder", accent: "110, 168, 255" },
];
// Month folder tiles cycle through these accents, like the coloured month cards of the reference.
export const MONTH_ACCENTS = ["110, 168, 255", "176, 140, 255", "95, 201, 214", "87, 211, 154", "245, 160, 80", "240, 120, 170", "239, 125, 108", "110, 168, 255", "226, 194, 98", "95, 201, 214", "176, 140, 255", "239, 125, 108"];
