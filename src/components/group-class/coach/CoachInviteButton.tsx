import { InviteButton } from '@/components/group-class/invite/InviteButton'
import { useMyCoachProfile } from '@/hooks/useCoachProfile'
import { useMyProfile } from '@/hooks/useProfile'
import type { CoachSession } from '@/lib/group-class/types'

/** Invitation signée du même nom que la page publique du cours. */
export function CoachInviteButton({
  session,
  title,
  token,
  className,
}: {
  session: CoachSession
  title: string
  token: string
  className?: string
}) {
  const pro = useMyCoachProfile()
  const profile = useMyProfile()
  return (
    <InviteButton
      className={className}
      invite={{
        title,
        coachName: pro.data?.display_name_pro?.trim() || profile.data?.display_name?.trim() || '',
        token,
        sessionId: session.id,
        from: 'coach',
        slot: { ...session, online: session.online_url !== null },
      }}
    />
  )
}
