import {
  Apple,
  ChartNoAxesColumn,
  Dumbbell,
  LayoutDashboard,
  Target,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** Shorter label for the mobile tab bar. */
  short: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/workouts", label: "Workouts", short: "Train", icon: Dumbbell },
  { href: "/nutrition", label: "Nutrition", short: "Eat", icon: Apple },
  { href: "/analytics", label: "Analytics", short: "Stats", icon: ChartNoAxesColumn },
  { href: "/goals", label: "Goals", short: "Goals", icon: Target },
  { href: "/profile", label: "Profile", short: "You", icon: User },
];

/** The five that fit a thumb-reachable tab bar. */
export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.href !== "/goals");

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
