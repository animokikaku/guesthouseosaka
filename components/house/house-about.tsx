import { HouseSection, houseListItems, type House } from '@/components/house/house-section'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { stegaClean } from '@sanity/client/stega'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import { Link } from '@tanstack/react-router'
import { BedDoubleIcon, LayersIcon, type LucideIcon } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'use-intl'

const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => (
      <p className="text-foreground text-base leading-relaxed">{children}</p>
    )
  },
  list: {
    bullet: ({ children }) => <ul className="mt-4 space-y-2">{children}</ul>,
    number: ({ children }) => (
      <ol className="text-foreground mt-4 list-decimal space-y-2 pl-5">{children}</ol>
    )
  },
  listItem: houseListItems
}

type AboutProps = {
  house: Pick<House, '_id' | '_type' | 'slug' | 'title' | 'about' | 'building' | 'pricing'>
}

/** The house's name and building figures, then its description. */
export function HouseAbout({ house }: AboutProps) {
  const t = useTranslations('HouseAbout')

  return (
    <HouseSection id="about" title={t('heading', { house: stegaClean(house.title) ?? '' })}>
      <div className="space-y-4">
        <BuildingFigures house={house} />
        {house.about && <PortableText value={house.about} components={components} />}
      </div>
    </HouseSection>
  )
}

function BuildingFigures({ house }: { house: AboutProps['house'] }) {
  const t = useTranslations('HouseBuilding')
  const formatter = useFormatter()
  const locale = useLocale()
  const field = createDataAttribute({ id: house._id, type: house._type })
  const { rooms, floors, startingPrice } = house.building ?? {
    rooms: 0,
    floors: 0,
    startingPrice: 0
  }
  const startingRent = (
    <Figure
      label={t('min_rent_label')}
      value={formatter.number(startingPrice, 'currency')}
      data-sanity={field('building.startingPrice')}
    />
  )

  return (
    <div className="text-muted-foreground grid grid-cols-3 gap-2 text-center text-xs">
      <Figure
        label={t('rooms_label')}
        value={formatter.number(rooms)}
        Icon={BedDoubleIcon}
        data-sanity={field('building.rooms')}
      />
      <Figure
        label={t('floors_label')}
        value={formatter.number(floors)}
        Icon={LayersIcon}
        data-sanity={field('building.floors')}
      />
      {/* `HousePricing` renders nothing without rows. */}
      {(house.pricing?.length ?? 0) > 0 ? (
        <Link to="/$locale/$house" params={{ locale, house: house.slug }} hash="pricing">
          {startingRent}
        </Link>
      ) : (
        startingRent
      )}
    </div>
  )
}

function Figure({
  label,
  value,
  Icon,
  'data-sanity': dataSanity
}: {
  label: string
  value: string
  Icon?: LucideIcon
  'data-sanity': string
}) {
  return (
    <div
      className="border-border/60 bg-muted/40 rounded-lg border px-2 py-3"
      data-sanity={dataSanity}
    >
      <div className="text-foreground flex items-center justify-center gap-1 text-sm font-semibold">
        {Icon && <Icon className="text-primary size-4" />}
        {value}
      </div>
      <span className="text-muted-foreground block pt-1 text-[11px] font-medium tracking-wide uppercase">
        {label}
      </span>
    </div>
  )
}
