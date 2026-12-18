import { useEffect, useMemo, useState } from 'react'

import { BadgeCatalogDrawer } from '@/components/gamification/BadgeCatalogDrawer'
import { BadgeUnlockOverlay } from '@/components/gamification/BadgeUnlockOverlay'
import { UnlockedBadgesRow } from '@/components/gamification/UnlockedBadgesRow'
import { WorkoutStreakIcon } from '@/components/schedule/WorkoutStreakIcon'
import { NutritionStreakPill } from '@/components/nutrition/NutritionStreakPill'
import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useBadgeCatalog } from '@/hooks/useBadgeCatalog'
import {
  buildBadgeShelfItems,
  useMyBadges,
  useSyncMyBadges,
} from '@/hooks/useBadges'
import { useNutritionStreak } from '@/hooks/useNutritionStreak'
import { useMyProfile } from '@/hooks/useProfile'
import { useWorkoutWeeklyStreak } from '@/hooks/useWorkouts'
import { shouldShowStreaks } from '@/lib/app/athlete-first-run'
import type { BadgeDefinition } from '@/lib/gamification/badges'

export function ProfileIdentitySection() {
  const { data: profile } = useMyProfile()
  const { data: badges = [], isLoading: badgesLoading } = useMyBadges()
  const { data: catalog = [] } = useBadgeCatalog()
  const syncBadges = useSyncMyBadges()
  const { streak: workoutStreak } = useWorkoutWeeklyStreak()
  const { streak: nutritionStreak } = useNutritionStreak()
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [newBadges, setNewBadges] = useState<BadgeDefinition[]>([])

  const badgeItems = useMemo(
    () => buildBadgeShelfItems(badges, catalog),
    [badges, catalog],
  )

  useEffect(() => {
    void syncBadges.mutateAsync().then((result) => {
      if (result.definitions.length > 0) {
        setNewBadges(result.definitions)
        setOverlayOpen(true)
      }
    })
    // Sync once when opening the profile hub.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!profile) {
    return (
      <section className="rounded-[20px] bg-surface p-5">
        <p className="text-sm text-text2">Chargement du profil…</p>
      </section>
    )
  }

  return (
    <>
      <section className="rounded-[20px] bg-surface p-5">
        <header className="flex items-start gap-3.5">
          <UserAvatar
            displayName={profile.display_name}
            avatarUrl={profile.avatar_url}
            isPremium={profile.is_premium ?? false}
            size="xl"
          />

          <div className="min-w-0 flex-1 pt-0.5">
            <h2 className="truncate text-xl font-bold leading-tight">
              {profile.display_name}
            </h2>
            {shouldShowStreaks({ workoutStreak, nutritionStreak }) ? (
              <div className="mt-2 flex flex-wrap gap-1.5" data-testid="profile-streaks">
                <Pill tone="default" className="gap-1 py-0.5 text-[10px]">
                  <WorkoutStreakIcon className="size-3" />
                  {workoutStreak} sem.
                </Pill>
                <NutritionStreakPill
                  streak={nutritionStreak}
                  format="compact"
                  className="gap-1 py-0.5 text-[10px]"
                />
              </div>
            ) : null}
          </div>
        </header>

        <div className="mt-5">
          <UnlockedBadgesRow
            items={badgeItems}
            isLoading={badgesLoading}
            whenEmpty="placeholders"
          />
        </div>

        <Button
          type="button"
          variant="soft"
          className="mt-4 w-full"
          onClick={() => setCatalogOpen(true)}
        >
          Voir les badges
        </Button>
      </section>

      <BadgeCatalogDrawer
        open={catalogOpen}
        onOpenChange={setCatalogOpen}
        items={badgeItems}
      />

      <BadgeUnlockOverlay
        badges={newBadges}
        open={overlayOpen}
        onClose={() => setOverlayOpen(false)}
      />
    </>
  )
}
