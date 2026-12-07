import { FAQExtraCosts } from '@/components/faq/faq-extra-costs'
import type { FaqHouses, PricingCategories } from '@/components/faq/types'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import type { FaqQuestionsQueryResult } from '@/sanity.types'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { stegaClean } from '@sanity/client/stega'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import type { ReactNode } from 'react'
import { useFormatter, useTranslations } from 'use-intl'

const components: PortableTextComponents = {
  block: { normal: ({ children }) => <p>{children}</p> },
  marks: { strong: ({ children }) => <strong>{children}</strong> }
}

function sanitySpan(chunks: ReactNode, dataSanity: string) {
  return <span data-sanity={dataSanity}>{chunks}</span>
}

type FaqQuestion = FaqQuestionsQueryResult[number]

type FAQAccordionProps = {
  faqQuestions: FaqQuestion[]
  pricingCategories: PricingCategories
  housesBuilding: FaqHouses
}

function FloorsAndRooms({ houses }: { houses: FaqHouses }) {
  const t = useTranslations('FAQ')
  const formatter = useFormatter()

  return (
    <ul className="text-muted-foreground list-disc space-y-2">
      {houses.map(({ _id, _type, slug, title, building }) => {
        if (!building) return null
        const dataAttr = createDataAttribute({ id: _id, type: _type })
        return (
          <li key={`floors-and-rooms-${slug}`}>
            <strong>{stegaClean(title)}: </strong>
            {t.rich('floors_and_rooms.format', {
              floors: formatter.number(building.floors),
              rooms: formatter.number(building.rooms),
              floorsTag: (chunks) => sanitySpan(chunks, dataAttr('building.floors')),
              roomsTag: (chunks) => sanitySpan(chunks, dataAttr('building.rooms'))
            })}
          </li>
        )
      })}
    </ul>
  )
}

/** An answer the CMS writes, or one it hands to code through `componentKey`. */
function Answer({
  question: { answer, componentKey },
  pricingCategories,
  housesBuilding
}: Omit<FAQAccordionProps, 'faqQuestions'> & { question: FaqQuestion }) {
  switch (stegaClean(componentKey)) {
    case 'floors-and-rooms':
      return <FloorsAndRooms houses={housesBuilding} />
    case 'extra-costs':
      return <FAQExtraCosts pricingCategories={pricingCategories} houses={housesBuilding} />
    case null:
      return answer && <PortableText value={answer} components={components} />
  }
}

export function FAQAccordion({ faqQuestions, ...data }: FAQAccordionProps) {
  return (
    <Accordion multiple>
      {faqQuestions.map((question) => (
        <AccordionItem key={question._id} value={question._id}>
          <AccordionTrigger className="text-base sm:text-lg">{question.question}</AccordionTrigger>
          <AccordionContent className="text-muted-foreground flex flex-col gap-4 text-sm sm:text-base">
            <Answer question={question} {...data} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
