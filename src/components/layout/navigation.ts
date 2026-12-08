import {
  BarChart3,
  CalendarCheck,
  LayoutDashboard,
  Map,
  Medal,
  Settings,
  Sparkles,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  description: string;
  phaseLabel: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    path: '/',
    label: 'Dashboard',
    description: 'Overview of your campaign rank, daily streak, recent runs, and quick play.',
    phaseLabel: 'Phase 05',
    icon: LayoutDashboard,
  },
  {
    path: '/levels',
    label: 'Campaign',
    description: '25 progressive levels across 5 stages with server-validated boss encounters.',
    phaseLabel: 'Phase 07',
    icon: Map,
  },
  {
    path: '/ai',
    label: 'AI Arena',
    description: 'My Choice, AI Choice, Custom Writing, and Adaptive Difficulty powered by Gemini.',
    phaseLabel: 'Phase 08',
    icon: Sparkles,
  },
  {
    path: '/daily',
    label: 'Daily Challenge',
    description: 'Daily UTC typing challenge with verified streak rewards.',
    phaseLabel: 'Phase 10',
    icon: CalendarCheck,
  },
  {
    path: '/statistics',
    label: 'Statistics',
    description: 'Longitudinal WPM, accuracy trends, and verified performance receipts.',
    phaseLabel: 'Phase 11',
    icon: BarChart3,
  },
  {
    path: '/achievements',
    label: 'Achievements',
    description: 'Unlockable competitive badges and milestone XP rewards.',
    phaseLabel: 'Phase 09',
    icon: Trophy,
  },
  {
    path: '/leaderboard',
    label: 'Leaderboard',
    description: 'Global player rankings sorted by XP, best WPM, and completed levels.',
    phaseLabel: 'Phase 12',
    icon: Medal,
  },
  {
    path: '/settings',
    label: 'Settings',
    description: 'Manage Light/Dark appearance, audio preferences, and player profile.',
    phaseLabel: 'Phase 14',
    icon: Settings,
  },
];

export function getNavItemByPath(pathname: string): NavItem {
  if (pathname.startsWith('/play/')) {
    return NAV_ITEMS.find((item) => item.path === '/levels') ?? NAV_ITEMS[0]!;
  }
  return NAV_ITEMS.find((item) => item.path === pathname) ?? NAV_ITEMS[0]!;
}
