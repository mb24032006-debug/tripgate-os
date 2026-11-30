// Line icons for the module launcher and module sidebars — one consistent 24px, 1.6-stroke family,
// drawn in currentColor so they take the gold of whatever surface they sit on. Pure SVG (no hooks),
// so both server pages and the client sidebar can render them.
export type IconName =
  | "home" | "plane" | "users" | "receipt" | "calculator" | "idcard" | "wallet" | "folder" | "chart"
  | "lifebuoy" | "book" | "gear" | "shield" | "help" | "plus" | "file" | "calendar" | "clock" | "bank"
  | "landmark" | "car" | "inbox" | "bell" | "archive" | "box" | "building" | "list" | "coins" | "user"
  | "lock" | "eye" | "login" | "refresh" | "cart" | "star" | "target" | "pulse" | "print" | "mail" | "undo" | "pen";

const PATHS: Record<IconName, React.ReactNode> = {
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5h4v5" /></>,
  plane: <><path d="M10.5 20.5 12 15l-6.5 1.5L4 15l7-4.5V5a1.5 1.5 0 0 1 3 0v5.5l7 4.5-1.5 1.5L13 15l1.5 5.5L12 19.5Z" /></>,
  users: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5" /><circle cx="17" cy="9.5" r="2.4" /><path d="M16.5 14.6c2.3.2 4 1.7 4.5 4.4" /></>,
  receipt: <><path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z" /><path d="M9 8h6M9 11.5h6M9 15h4" /></>,
  calculator: <><rect x="5" y="3" width="14" height="18" rx="2.2" /><rect x="8" y="6" width="8" height="3.2" rx=".6" /><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" strokeWidth={2.4} /></>,
  idcard: <><rect x="3" y="5" width="18" height="14" rx="2.2" /><circle cx="9" cy="11" r="2.2" /><path d="M5.8 16.2c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4" /><path d="M14.5 10h4M14.5 13.5h3" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><rect x="4" y="7.5" width="16.5" height="12" rx="2.2" /><path d="M20.5 12h-4a1.8 1.8 0 0 0 0 3.6h4" /></>,
  folder: <><path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" /></>,
  chart: <><path d="M4 20h16" /><rect x="5.5" y="11" width="3" height="6.5" rx=".6" /><rect x="10.5" y="6.5" width="3" height="11" rx=".6" /><rect x="15.5" y="13.5" width="3" height="4" rx=".6" /></>,
  lifebuoy: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="m6 6 3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5" /></>,
  book: <><path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v13H7.5A2.5 2.5 0 0 1 5 17.5Z" /><path d="M5 17.5A2.5 2.5 0 0 1 7.5 15H18" /><path d="M9 8.5h5" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" /></>,
  shield: <><path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.7 9.5a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1.1.9-1.1 1.6v.5" /><path d="M12 16.8h.01" strokeWidth={2.4} /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  file: <><path d="M7 3.5h7l4.5 4.5v12.5H7Z" /><path d="M14 3.5V8h4.5M9.5 12.5h6M9.5 16h4" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="2.2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  bank: <><path d="M3.5 9 12 4.5 20.5 9" /><path d="M5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 19.5h17" /></>,
  landmark: <><path d="M4 20h16M6 17h12M7 17v-6M12 17v-6M17 17v-6M4.5 9.5 12 5l7.5 4.5Z" /></>,
  car: <><path d="M5 16.5V12l2-4.5h10L19 12v4.5" /><path d="M4 16.5h16" /><circle cx="8" cy="17.5" r="1.6" /><circle cx="16" cy="17.5" r="1.6" /><path d="M5 12h14" /></>,
  inbox: <><path d="M4 13.5 6.5 5h11l2.5 8.5V19H4Z" /><path d="M4 13.5h4.5l1 2h5l1-2H20" /></>,
  bell: <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5Z" /><path d="M10 20h4" /></>,
  archive: <><rect x="3.5" y="4.5" width="17" height="4" rx="1" /><path d="M5 8.5V19h14V8.5M10 12h4" /></>,
  box: <><path d="m12 3.5 8 4.2v8.6L12 20.5l-8-4.2V7.7Z" /><path d="m4 7.7 8 4.3 8-4.3M12 12v8.5" /></>,
  building: <><rect x="5" y="3.5" width="10" height="17" rx="1" /><path d="M15 9h4v11.5h-4M8 7.5h4M8 11h4M8 14.5h4M9.5 20.5V18h1" /></>,
  list: <><path d="M9 7h11M9 12h11M9 17h11" /><path d="M4.5 7h.01M4.5 12h.01M4.5 17h.01" strokeWidth={2.6} /></>,
  coins: <><ellipse cx="9" cy="7" rx="5" ry="2.5" /><path d="M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7" /><path d="M10 15.5c.7 1.1 2.6 2 5 2 2.8 0 5-1.1 5-2.5v-4c0-1.2-1.6-2.2-4-2.4" /></>,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></>,
  login: <><path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4" /><path d="M4 12h10M10.5 8.5 14 12l-3.5 3.5" /></>,
  refresh: <><path d="M19.5 12A7.5 7.5 0 1 1 17 6.4" /><path d="M19.5 4v4.5H15" /></>,
  cart: <><path d="M3.5 4.5h2.5l2 10.5h10l2-7.5H7" /><circle cx="9.5" cy="18.5" r="1.4" /><circle cx="16.5" cy="18.5" r="1.4" /></>,
  star: <><path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7Z" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>,
  pulse: <><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></>,
  print: <><path d="M7 9V4h10v5" /><rect x="4" y="9" width="16" height="7.5" rx="1.8" /><path d="M7 14h10v6H7Z" /></>,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  undo: <><path d="M9 7 5 11l4 4" /><path d="M5 11h9a5 5 0 0 1 0 10h-2" /></>,
  pen: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></>,
};

export function Icon({ name, size = 18, className, style }: { name: IconName; size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
