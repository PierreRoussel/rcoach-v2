import { createFileRoute, Link } from '@tanstack/react-router'

import { LegalDocumentLayout } from '@/components/legal/LegalDocumentLayout'
import {
  ACCOUNT_DELETION_APP_PATH,
  ACCOUNT_DELETION_EMAIL_SUBJECT,
  accountDeletionDocument,
} from '@/content/legal/account-deletion'
import { Button } from '@/components/ui/button'
import { LEGAL_PATHS, SUPPORT_EMAIL, supportMailto } from '@/lib/legal/config'

export const Route = createFileRoute('/legal/suppression-compte')({
  component: AccountDeletionPage,
})

function AccountDeletionPage() {
  return (
    <LegalDocumentLayout document={accountDeletionDocument} path={LEGAL_PATHS.accountDeletion}>
      <div className="space-y-8">
        <section
          aria-labelledby="suppression-actions"
          className="rounded-2xl border border-border bg-card p-6"
        >
          <h2 id="suppression-actions" className="font-display text-lg font-bold">
            Supprimer mon compte maintenant
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Connectez-vous : vous arrivez sur l’écran de suppression de votre compte.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/auth/login" search={{ returnTo: ACCOUNT_DELETION_APP_PATH }}>
                Me connecter pour supprimer mon compte
              </Link>
            </Button>
            <Button variant="soft" asChild>
              <a href={supportMailto(ACCOUNT_DELETION_EMAIL_SUBJECT)}>
                Demander la suppression par email
              </a>
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Email du support : {SUPPORT_EMAIL}
          </p>
        </section>

        {accountDeletionDocument.sections.map((section) => (
          <section key={section.id ?? section.title} id={section.id}>
            <h2 className="mb-3 font-display text-lg font-bold">{section.title}</h2>
            <div className="space-y-3 text-sm leading-relaxed text-foreground/90">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </LegalDocumentLayout>
  )
}
