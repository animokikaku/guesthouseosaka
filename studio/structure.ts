import { CheckmarkCircleIcon } from '@sanity/icons/CheckmarkCircle'
import { CogIcon } from '@sanity/icons/Cog'
import { ComponentIcon } from '@sanity/icons/Component'
import { DocumentsIcon } from '@sanity/icons/Documents'
import { EnvelopeIcon } from '@sanity/icons/Envelope'
import { HelpCircleIcon } from '@sanity/icons/HelpCircle'
import { HomeIcon } from '@sanity/icons/Home'
import { ImagesIcon } from '@sanity/icons/Images'
import { LockIcon } from '@sanity/icons/Lock'
import { TagIcon } from '@sanity/icons/Tag'
import { orderableDocumentListDeskItem } from '@sanity/orderable-document-list'
import type { ComponentType } from 'react'
import type { StructureBuilder, StructureResolver } from 'sanity/structure'

interface Item {
  title: string
  icon: ComponentType
  type: string
}

/** A singleton, opened directly: its ID is its type, but for the legal notice. */
const singleton = (S: StructureBuilder, { title, icon, type, id = type }: Item & { id?: string }) =>
  S.listItem().title(title).icon(icon).child(S.document().schemaType(type).documentId(id))

/** Documents ordered by hand, for the site's navigation, FAQ and forms. */
const ordered = (S: StructureBuilder, item: Item & { createIntent?: false }) =>
  orderableDocumentListDeskItem({ ...item, S, context: S.context })

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      singleton(S, { title: 'Site Settings', icon: CogIcon, type: 'settings' }),
      S.divider(),
      S.listItem()
        .title('Pages')
        .icon(DocumentsIcon)
        .child(
          S.list()
            .title('Pages')
            .items([
              singleton(S, { title: 'Home Page', icon: HomeIcon, type: 'homePage' }),
              singleton(S, { title: 'FAQ Page', icon: HelpCircleIcon, type: 'faqPage' }),
              singleton(S, { title: 'Contact Page', icon: EnvelopeIcon, type: 'contactPage' }),
              singleton(S, {
                title: 'Legal Notice',
                icon: LockIcon,
                type: 'legalNotice',
                id: '194fe0df-1789-48fd-9d6c-43e02b92c654'
              })
            ])
        ),
      ordered(S, { type: 'house', title: 'Houses', icon: HomeIcon, createIntent: false }),
      ordered(S, { type: 'faqQuestion', title: 'FAQ', icon: HelpCircleIcon }),
      S.listItem()
        .title('Amenities')
        .icon(CheckmarkCircleIcon)
        .child(S.documentTypeList('amenity').title('Amenities')),
      ordered(S, { type: 'contactType', title: 'Contact', icon: EnvelopeIcon }),
      S.listItem()
        .title('Categories')
        .icon(TagIcon)
        .child(
          S.list()
            .title('Categories')
            .items([
              ordered(S, {
                type: 'galleryCategory',
                title: 'Gallery Categories',
                icon: ImagesIcon
              }),
              ordered(S, {
                type: 'amenityCategory',
                title: 'Amenity Categories',
                icon: ComponentIcon
              }),
              ordered(S, { type: 'pricingCategory', title: 'Pricing Categories', icon: TagIcon })
            ])
        )
    ])
