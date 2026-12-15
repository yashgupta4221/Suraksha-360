import {
  LayoutDashboard,
  User,
  Settings,
  Users,
  ShieldAlert,
  MessageSquareWarning,
  ShieldHalf,
  History,
  Cctv,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  labelKey: string;
  href: string;
  icon: LucideIcon;
  /** Only shown to accounts with the authority role. */
  authorityOnly?: boolean;
}

export const primaryNav: NavItem[] = [
  { labelKey: "nav.dashboard", href: "/dashboard", icon: LayoutDashboard },
  { labelKey: "nav.contacts", href: "/contacts", icon: Users },
  { labelKey: "nav.community", href: "/community", icon: MessageSquareWarning },
  { labelKey: "nav.guardian", href: "/guardian", icon: ShieldHalf },
  { labelKey: "nav.journeys", href: "/journeys", icon: History },
  { labelKey: "nav.alerts", href: "/alerts", icon: ShieldAlert },
  { labelKey: "nav.cctv", href: "/cctv", icon: Cctv, authorityOnly: true },
];

export const secondaryNav: NavItem[] = [
  { labelKey: "nav.profile", href: "/profile", icon: User },
  { labelKey: "nav.settings", href: "/settings", icon: Settings },
];
