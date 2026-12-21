import type { MarketingFaqItem } from '@/content/marketing/pages'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

type MarketingFaqProps = {
  items: MarketingFaqItem[]
  title?: string
  id?: string
}

export function MarketingFaq({ items, title = 'Questions fréquentes', id }: MarketingFaqProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <section id={id} className="mx-auto max-w-3xl scroll-mt-24 px-5 py-16 md:py-24">
      <MarketingReveal variant="up">
        <h2 className="text-center font-display text-3xl font-bold text-foreground">{title}</h2>
      </MarketingReveal>
      <MarketingReveal variant="up" delayMs={80}>
        <Accordion type="single" collapsible className="mt-8">
          {items.map((item, index) => (
            <AccordionItem key={item.question} value={`faq-${index}`}>
              <AccordionTrigger className="text-left text-base font-semibold">{item.question}</AccordionTrigger>
              <AccordionContent className="text-base text-muted-foreground">{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </MarketingReveal>
    </section>
  )
}
