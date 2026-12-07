import { ContactForm } from '@/components/forms/contact-form'
import { PageEmptyState } from '@/components/page-empty-state'
import { canonicalLink } from '@/lib/metadata'
import { toContactFormConfig } from '@/lib/transforms/form'
import { isContactType, isHouseIdentifier, type HouseIdentifier } from '@/lib/types'
import { getContactType } from '@/sanity/lib/loaders.functions'
import { createFileRoute, getRouteApi } from '@tanstack/react-router'

export const Route = createFileRoute('/$locale/contact/_form/$slug')({
  // An unknown contact type doesn't match, so the locale layout's 404 renders.
  params: {
    parse: ({ slug }) => (isContactType(slug) ? { slug } : false),
    stringify: ({ slug }) => ({ slug })
  },
  // `?room=orange-208` (see `roomKey`): the room a house page's link asks to
  // move into. The move-in form checks it against the rooms on offer.
  // `?house=lemon`: the house a fully booked house's page asks about, chosen
  // from the start in the general inquiry form.
  validateSearch: (
    search: Record<string, unknown>
  ): { room?: string; house?: HouseIdentifier } => ({
    ...(typeof search.room === 'string' && { room: search.room }),
    ...(isHouseIdentifier(search.house) && { house: search.house })
  }),
  loader: ({ params: { locale, slug } }) => getContactType({ data: { locale, slug } }),
  head: ({ params: { locale, slug } }) => ({
    links: [canonicalLink({ to: '/$locale/contact/$slug', params: { slug } }, locale)]
  }),
  component: ContactTypePage
})

const localeRoute = getRouteApi('/$locale')

function ContactTypePage() {
  const { slug } = Route.useParams()
  const { room, house } = Route.useSearch()
  const { contactType, rooms } = Route.useLoaderData()
  const { houses: houseTitles, settings } = localeRoute.useLoaderData()

  if (!contactType || houseTitles.length === 0) {
    return <PageEmptyState />
  }

  const form = { ...toContactFormConfig(contactType), houseTitles }
  // Keyed by tab: each tab starts its own form, not the last tab's values and errors.
  switch (slug) {
    case 'tour':
      return <ContactForm key={slug} {...form} kind="tour" />
    case 'move-in':
      return (
        <ContactForm
          key={slug}
          {...form}
          kind="move-in"
          // Site Settings' Room Availability field, which draft mode previews.
          rooms={settings?.roomAvailability === true ? rooms : null}
          room={room}
        />
      )
    case 'other':
      return <ContactForm key={slug} {...form} kind="other" house={house} />
  }
}
