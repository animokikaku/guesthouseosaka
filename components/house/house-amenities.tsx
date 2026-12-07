import { HouseSection, type House } from '@/components/house/house-section'
import { hasItems, OptimisticArray } from '@/components/optimistic-array'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ResponsiveModal } from '@/components/ui/responsive-modal'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { stegaClean } from '@sanity/client/stega'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import { useTranslations } from 'use-intl'

type Amenity = NonNullable<House['featuredAmenities']>[number]
type Category = NonNullable<House['amenityCategories']>[number]
type Props = {
  house: Pick<House, '_id' | '_type' | 'amenityCategories' | 'featuredAmenities'>
}

/** The featured amenities, and every amenity by category in a dialog. */
export function HouseAmenities({ house }: Props) {
  return (
    <OptimisticArray
      documentId={house._id}
      value={house.amenityCategories}
      select={(document: { amenityCategories?: Category[] }) => document.amenityCategories}
    >
      {(categories) => <Amenities house={house} categories={(categories ?? []).filter(hasItems)} />}
    </OptimisticArray>
  )
}

function Amenities({ house, categories }: Props & { categories: Category[] }) {
  const t = useTranslations('HouseAmenities')
  const field = createDataAttribute({ id: house._id, type: house._type })
  const count = categories.reduce((sum, category) => sum + category.items.length, 0)

  return (
    <HouseSection id="amenities" title={t('heading')}>
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {house.featuredAmenities?.map((amenity, index) => (
            <AmenityItem
              key={amenity._key}
              amenity={amenity}
              className={index >= 5 ? 'hidden md:flex' : undefined}
            />
          ))}
        </div>
        {categories.length > 0 && (
          <ResponsiveModal
            title={t('heading')}
            trigger={<Button variant="outline">{t('show_all', { count: `${count}` })}</Button>}
          >
            <div className="space-y-8">
              {categories.map(({ _key, category, items }) => (
                <div key={_key} data-sanity={field(`amenityCategories[_key=="${_key}"].items`)}>
                  <h3 className="text-foreground mb-4 text-lg font-semibold">{category.label}</h3>
                  <div className="grid grid-cols-1 gap-2">
                    {items.map((amenity) => (
                      <AmenityItem
                        key={amenity._key}
                        // The item carries its own data-sanity, so the label's would overlap it.
                        amenity={{
                          ...amenity,
                          label: stegaClean(amenity.label)
                        }}
                        data-sanity={field(
                          `amenityCategories[_key=="${_key}"].items[_key=="${amenity._key}"]`
                        )}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </ResponsiveModal>
        )}
      </div>
    </HouseSection>
  )
}

function AmenityItem({
  amenity: { icon, label, note },
  className,
  ...props
}: {
  amenity: Amenity
  className?: string
  'data-sanity'?: string
}) {
  const t = useTranslations('HouseAmenities.notes')

  return (
    <div className={cn('flex items-center gap-3 py-2', className)} {...props}>
      <div className="text-muted-foreground size-5 shrink-0">
        <Icon name={icon} className="size-5" />
      </div>
      <div className="flex-1">
        <span className="text-foreground">{label}</span>
        {note !== null && (
          // Draft mode tags the note with its source, which would break the lookup.
          <Badge variant="outline" className="ml-2 text-xs">
            {t(stegaClean(note))}
          </Badge>
        )}
      </div>
    </div>
  )
}
