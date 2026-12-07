import type { FaqHouses } from '@/components/faq/types'
import { SanityImage } from '@/components/sanity-image'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle
} from '@/components/ui/item'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { toGalleryImageProps } from '@/lib/gallery-image'
import { cn } from '@/lib/utils'
import type { FaqPageQueryResult } from '@/sanity.types'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { stegaClean } from '@sanity/client/stega'
import { Phone } from 'lucide-react'
import { useTranslations } from 'use-intl'

const components: PortableTextComponents = {
  block: {
    h2: ({ children }) => <h2 className="text-2xl font-semibold">{children}</h2>,
    normal: ({ children }) => <p className="text-muted-foreground text-sm">{children}</p>
  }
}

type FAQCardProps = {
  page: Pick<NonNullable<FaqPageQueryResult>, 'contactSection' | 'contactNote'> | null
  houses: FaqHouses
}

/** The CMS contact section over every house's phone numbers. */
export function FAQCard({ page, houses }: FAQCardProps) {
  const contactNote = page?.contactNote ?? ''
  return (
    <Card>
      <CardHeader className="text-center">
        {page?.contactSection && (
          <PortableText value={page.contactSection} components={components} />
        )}
      </CardHeader>
      <CardContent>
        <div className="flex justify-center">
          <div id="phone" className="w-full sm:w-auto">
            <PhoneCards houses={houses} />
            <PhoneTable houses={houses} />
          </div>
        </div>
      </CardContent>
      {contactNote !== '' && (
        <CardFooter className="flex items-center justify-center">
          <div className="text-muted-foreground text-sm">{contactNote}</div>
        </CardFooter>
      )}
    </Card>
  )
}

/** Phones: one card per house, dialling the international number, which works from anywhere. */
function PhoneCards({ houses }: { houses: FaqHouses }) {
  return (
    <ItemGroup role="presentation" className="w-full gap-2 sm:hidden">
      {houses.map(({ _id, title, phone, image }) => {
        // Rendered in a `size-12` (48px) slot; the loader adds the 2x candidate.
        const imageProps = toGalleryImageProps(image, { width: 48, height: 48 })
        return (
          <Item
            key={_id}
            variant="outline"
            render={
              <a href={`tel:${phone.international}`}>
                <ItemMedia variant="image" className="size-12 rounded-sm">
                  {imageProps && <SanityImage {...imageProps} className="size-full object-cover" />}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{stegaClean(title)}</ItemTitle>
                  <ItemDescription className="font-mono">{phone.international}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <span
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'icon' }),
                      'pointer-events-none rounded-full'
                    )}
                    aria-hidden="true"
                  >
                    <Phone />
                  </span>
                </ItemActions>
              </a>
            }
            className="gap-3 p-3"
          />
        )
      })}
    </ItemGroup>
  )
}

/** From `sm` up: both numbers per house. */
function PhoneTable({ houses }: { houses: FaqHouses }) {
  const t = useTranslations('FAQ')
  const link = (number: string) => (
    <TableCell className="text-center">
      <a href={`tel:${number}`} className="text-foreground hover:text-primary">
        {number}
      </a>
    </TableCell>
  )

  return (
    <div className="hidden sm:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead aria-label={t('house')} />
            <TableHead className="text-muted-foreground text-center font-medium">
              {t('within_japan')}
            </TableHead>
            <TableHead className="text-muted-foreground text-center font-medium">
              {t('from_overseas')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="font-mono">
          {houses.map(({ _id, title, phone }) => (
            <TableRow className="border-none" key={_id}>
              <TableCell className="text-muted-foreground text-right font-sans">
                {stegaClean(title)}
              </TableCell>
              {link(phone.domestic)}
              {link(phone.international)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
