import {
  Activity,
  BarChart2,
  Bell,
  CalendarCheck,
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
  activity: Bell,
  clients: Users,
  reviews: ClipboardCheck,
  programs: CalendarDays,
  classes: CalendarCheck,
  analytics: BarChart2,
  admin: LayoutDashboard,
  renames: Tag,
  roadmap: Map,
}
