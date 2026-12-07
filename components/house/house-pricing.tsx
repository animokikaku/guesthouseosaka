import { HouseSection, type House } from '@/components/house/house-section'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { useTranslations } from 'use-intl'

const list = 'text-foreground/70 marker:text-muted-foreground space-y-1 pl-3 text-sm'
const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => (
      <p className="text-foreground/70 max-w-prose text-sm whitespace-pre-line">{children}</p>
    )
  },
  list: {
    bullet: ({ children }) => <ul className={`${list} list-disc`}>{children}</ul>,
    number: ({ children }) => <ol className={`${list} list-decimal`}>{children}</ol>
  },
  listItem: ({ children }) => <li>{children}</li>
}

/** The house's pricing table; nothing without rows. */
export function HousePricing({ pricing }: Pick<House, 'pricing'>) {
  const t = useTranslations('HousePricing')
  if (pricing === null || pricing.length === 0) return null

  return (
    <HouseSection id="pricing" title={t('heading')} className="pb-8">
      <div className="border-border overflow-hidden rounded-lg border">
        {pricing.map((row) => (
          <div
            key={row._key}
            className="border-border/50 flex flex-col border-b last:border-b-0 md:flex-row"
          >
            <div className="bg-muted/50 border-border/50 border-b px-6 py-4 md:w-1/3 md:shrink-0 md:border-r md:border-b-0">
              <h3 className="text-foreground font-medium">{row.label}</h3>
            </div>
            <div className="space-y-1 px-6 py-4 md:flex-1">
              {row.content && <PortableText value={row.content} components={components} />}
            </div>
          </div>
        ))}
      </div>
    </HouseSection>
  )
}
