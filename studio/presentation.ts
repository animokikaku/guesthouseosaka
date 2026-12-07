import { isContactType } from '@/lib/types'
import { defineLocations, type PresentationPluginOptions } from 'sanity/presentation'

const home = { title: 'Home', href: '/' }
const faq = { title: 'FAQ', href: '/faq' }
const contact = { title: 'Contact', href: '/contact' }

const always = (...locations: Array<{ title: string; href: string }>) =>
  defineLocations({ select: {}, resolve: () => ({ locations }) })

/** Where each document shows on the site; settings show on every page (header, footer). */
export const resolve: PresentationPluginOptions['resolve'] = {
  locations: {
    homePage: always(home),
    house: defineLocations({
      select: { slug: 'slug' },
      resolve: (house) => ({
        locations: [home, { title: 'House', href: `/${String(house?.slug)}` }]
      })
    }),
    faqPage: always(faq),
    contactPage: always(contact),
    contactType: defineLocations({
      select: { slug: 'slug' },
      resolve: (form) => ({
        locations: isContactType(form?.slug)
          ? [contact, { title: 'Contact Form', href: `/contact/${form.slug}` }]
          : [contact]
      })
    }),
    settings: always(home, faq, contact)
  }
}
