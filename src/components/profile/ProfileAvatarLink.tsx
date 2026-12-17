import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'

import { UserAvatar } from '@/components/profile/UserAvatar'

type ProfileAvatarLinkProps = Omit<ComponentProps<typeof UserAvatar>, 'className'>

/** Avatar de l'utilisateur connecté : point d'entrée du profil depuis les en-têtes de page. */
export function ProfileAvatarLink({ size = 'lg', ...avatarProps }: ProfileAvatarLinkProps) {
  return (
    <Link
      to="/app/profile"
      aria-label="Ouvrir mon profil"
      data-testid="profile-avatar-link"
      className="inline-flex shrink-0 rounded-full transition-transform active:scale-[.97] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ring"
    >
      <UserAvatar size={size} {...avatarProps} />
    </Link>
  )
}
