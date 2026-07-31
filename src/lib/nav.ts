import {
  Apple,
  ChartNoAxesColumn,
  Dumbbell,
  LayoutDashboard,
  Target,
  User,
  type LucideIcon,
} from "lucide-react";

/** Message key under the `nav` namespace; also the stable id for this item. */
export type NavKey =
  | "dashboard"
  | "workouts"
  | "nutrition"
  | "analytics"
  | "goals"
  | "profile";

export interface NavItem {
  key: NavKey;
  href: string;
  /**
   * English fallback. The rendered label comes from `t(\`nav.${key}\`)`; this
   * stays so the module is readable and so anything outside a translation
   * context still has a sensible string.
   */
  label: string;
  /** Shorter label for the mobile tab bar. */
  short: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { key: "workouts", href: "/workouts", label: "Workouts", short: "Train", icon: Dumbbell },
  { key: "nutrition", href: "/nutrition", label: "Nutrition", short: "Eat", icon: Apple },
  { key: "analytics", href: "/analytics", label: "Analytics", short: "Stats", icon: ChartNoAxesColumn },
  { key: "goals", href: "/goals", label: "Goals", short: "Goals", icon: Target },
  { key: "profile", href: "/profile", label: "Profile", short: "You", icon: User },
];

/** The five that fit a thumb-reachable tab bar. */
export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.href !== "/goals");

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
