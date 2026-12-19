import {
  Activity,
  BarChart2,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  Map,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react'

import type { CoachNavItemId } from '@/lib/coach/coach-nav'

/** Icônes des entrées coach (partagées par la sidebar et la barre du bas). */
export const COACH_NAV_ICONS: Record<CoachNavItemId, LucideIcon> = {
  dashboard: Activity,
  clients: Users,
  reviews: ClipboardCheck,
  programs: CalendarDays,
  analytics: BarChart2,
  admin: LayoutDashboard,
  renames: Tag,
  roadmap: Map,
}
