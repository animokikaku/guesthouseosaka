import type { FaqHouses, PricingCategories } from '@/components/faq/types'
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { useCarouselIndex } from '@/hooks/use-carousel-index'
import { HOUSE_CARD_STYLES, HOUSE_COLORS } from '@/lib/house-theme'
import { cn } from '@/lib/utils'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { stegaClean } from '@sanity/client/stega'
import { type ReactNode, useState } from 'react'
import { useTranslations } from 'use-intl'

type ExtraCostsProps = { houses: FaqHouses; pricingCategories: PricingCategories }

const ListItem = ({ children }: { children?: ReactNode }) => (
  <li className="wrap-break-word">{children}</li>
)

/** Costs in a card row or a table cell; editors may write a cost as a list. */
function costComponents(normal: PortableTextComponents['block']): PortableTextComponents {
  return {
    block: normal,
    list: {
      bullet: ({ children }) => <ul className="list-none space-y-1">{children}</ul>,
      number: ({ children }) => <ol className="list-none space-y-1">{children}</ol>
    },
    listItem: { bullet: ListItem, number: ListItem }
  }
}

const cardComponents = costComponents({ normal: ({ children }) => <span>{children}</span> })
const tableComponents = costComponents({
  normal: ({ children }) => <p className="leading-relaxed whitespace-pre-line">{children}</p>
})

/** A house's extra cost per pricing category; categories it doesn't list have none. */
function costsByCategory({ extraCosts }: FaqHouses[number]) {
  return new Map((extraCosts ?? []).map(({ categoryId, value }) => [categoryId, value]))
}

/** Cards to swipe through on phones, a table from `md` up. */
export function FAQExtraCosts(props: ExtraCostsProps) {
  if (props.houses.length === 0 || props.pricingCategories.length === 0) return null

  return (
    <>
      <div className="md:hidden">
        <FAQExtraCostsCards {...props} />
      </div>
      <div className="hidden md:block">
        <FAQExtraCostsTable {...props} />
      </div>
    </>
  )
}

export function FAQExtraCostsCards({ houses, pricingCategories }: ExtraCostsProps) {
  const t = useTranslations('FAQ')
  const [api, setApi] = useState<CarouselApi>()
  const current = useCarouselIndex(api)

  return (
    <div className="w-full space-y-4">
      <Carousel setApi={setApi} opts={{ loop: true }}>
        <CarouselContent>
          {houses.map((house) => {
            const styles = HOUSE_CARD_STYLES[house.slug]
            const costs = costsByCategory(house)
            return (
              <CarouselItem key={house._id}>
                <div className={cn('overflow-hidden rounded-xl border', styles.border)}>
                  <div className={cn('px-4 py-3', styles.headerBg)}>
                    <h4 className={cn('text-base font-semibold tracking-tight', styles.text)}>
                      {stegaClean(house.title)}
                    </h4>
                  </div>
                  <div className="divide-border/50 divide-y bg-white dark:bg-zinc-900/50">
                    {pricingCategories.map((category, index) => {
                      const cost = costs.get(category._id)
                      return (
                        <div
                          key={category._id}
                          className={cn(
                            'flex items-center justify-between gap-4 px-4 py-3',
                            index % 2 === 1 && 'bg-muted/30'
                          )}
                        >
                          <span className="text-foreground text-sm font-medium">
                            {category.title}
                          </span>
                          <span className="text-foreground/70 text-right text-sm tabular-nums">
                            {cost ? <PortableText value={cost} components={cardComponents} /> : '–'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CarouselItem>
            )
          })}
        </CarouselContent>
      </Carousel>

      <div className="flex items-center justify-center gap-2">
        {houses.map(({ _id, title }, index) => (
          <button
            key={_id}
            type="button"
            onClick={() => api?.scrollTo(index)}
            className={cn(
              'h-2 rounded-full transition-[background-color,width] duration-300',
              current === index ? 'bg-foreground w-6' : 'bg-muted-foreground/30 w-2'
            )}
            aria-label={t('go_to_house', { house: stegaClean(title) ?? '' })}
          />
        ))}
      </div>
    </div>
  )
}

export function FAQExtraCostsTable({ houses, pricingCategories }: ExtraCostsProps) {
  const columns = houses.map((house) => ({ house, costs: costsByCategory(house) }))

  return (
    <div className="border-border overflow-hidden rounded-xs border">
      <Table className="w-full table-fixed">
        <colgroup>
          <col className="w-36" />
          {houses.map(({ _id }) => (
            <col key={_id} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead className="bg-secondary text-foreground font-semibold" />
            {houses.map(({ _id, title, slug }) => (
              <TableHead
                key={_id}
                className={cn('bg-secondary font-semibold', HOUSE_COLORS[slug].text)}
              >
                {stegaClean(title)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pricingCategories.map((category) => (
            <TableRow key={category._id}>
              <TableCell className="text-foreground font-medium whitespace-nowrap">
                {category.title}
              </TableCell>
              {columns.map(({ house, costs }) => {
                const cost = costs.get(category._id)
                return (
                  <TableCell key={house._id} className="text-foreground/70 overflow-hidden">
                    {cost ? (
                      <PortableText value={cost} components={tableComponents} />
                    ) : (
                      <span className="leading-relaxed">–</span>
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
