import { OptimisticArray } from '@/components/optimistic-array'
import {
  PageActions,
  PageHeader,
  PageHeaderDescription,
  PageHeaderHeading
} from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { intlConfig } from '@/i18n/messages'
import { localeToPrefix } from '@/i18n/routing'
import { assets } from '@/lib/assets'
import { Icon } from '@/lib/icons'
import { getLocaleHeadData, pageMeta } from '@/lib/metadata'
import type { FaqPageQueryResult } from '@/sanity.types'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { stegaClean } from '@sanity/client/stega'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import { useLocation, useNavigate } from '@tanstack/react-router'
import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { createTranslator, useLocale, type Locale } from 'use-intl'

const headerComponents: PortableTextComponents = {
  block: {
    h1: ({ children }) => <PageHeaderHeading>{children}</PageHeaderHeading>,
    normal: ({ children }) => <PageHeaderDescription>{children}</PageHeaderDescription>
  }
}

type PageAction = NonNullable<NonNullable<FaqPageQueryResult>['actions']>[number]

type CmsPage = {
  _id: string
  _type: string
  header: ComponentProps<typeof PortableText>['value'] | null
  actions: PageAction[] | null
}

/**
 * Layout for the CMS-driven FAQ and contact sections: the page's Sanity header
 * and actions above a narrow content column.
 */
export function CmsPageLayout({ page, children }: { page: CmsPage | null; children: ReactNode }) {
  return (
    <>
      <PageHeader>
        {page?.header && <PortableText value={page.header} components={headerComponents} />}
        {page && (
          <DynamicPageActions
            documentId={page._id}
            documentType={page._type}
            actions={page.actions}
          />
        )}
      </PageHeader>
      <div className="container-wrapper flex-1 md:pb-12">
        <div className="sm:container">
          <div className="mx-auto w-full max-w-2xl">{children}</div>
        </div>
      </div>
    </>
  )
}

/** Title, description and social cards for a {@link CmsPageLayout} section's `head()`. */
export function cmsPageHead({
  section,
  locale,
  meta,
  matches
}: {
  section: 'faq' | 'contact'
  locale: Locale
  meta: { metaTitle: string | null; metaDescription: string | null } | null | undefined
  matches: ReadonlyArray<{ routeId: string }>
}) {
  const { siteName, messages } = getLocaleHeadData(matches)
  const page = stegaClean(meta)
  const fallbackTitle =
    messages &&
    createTranslator({ locale, messages, namespace: 'Metadata', ...intlConfig })(`${section}_title`)
  return pageMeta({
    locale,
    siteName,
    title: page?.metaTitle ?? fallbackTitle,
    description: page?.metaDescription,
    image: assets.openGraph[section]
  })
}

/**
 * Where a CMS page action points. Editors enter an absolute URL or an
 * unlocalized internal path, optionally with a hash (`/faq#phone`, or just
 * `#phone` for the page the action sits on).
 */
function resolveHref(href: string, currentPathname: string, localePrefix: string) {
  if (/^https?:\/\//.test(href)) return { external: true, href }
  const hashAt = href.includes('#') ? href.indexOf('#') : href.length
  const pathname = href.slice(0, hashAt)
  const localized =
    pathname === '' ? currentPathname : `/${localePrefix}${pathname === '/' ? '' : pathname}`
  return { external: false, href: localized + href.slice(hashAt) }
}

/** Whether a click should be left to the browser (new tab, download, …). */
function isModifiedClick(event: MouseEvent) {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

type DynamicPageActionsProps = {
  documentId: string
  documentType: string
  actions: PageAction[] | null
}

/** The page's CMS actions as buttons, the first one primary. */
export function DynamicPageActions(props: DynamicPageActionsProps) {
  return (
    <OptimisticArray
      documentId={props.documentId}
      value={props.actions}
      select={(document: { actions?: PageAction[] }) => document.actions}
    >
      {(actions) => <PageActionLinks {...props} actions={actions ?? []} />}
    </OptimisticArray>
  )
}

function PageActionLinks({
  actions,
  documentId,
  documentType
}: DynamicPageActionsProps & { actions: PageAction[] }) {
  const currentPathname = useLocation({ select: (location) => location.pathname })
  const localePrefix = localeToPrefix(useLocale())
  const navigate = useNavigate()

  if (actions.length === 0) return null

  const dataAttribute = createDataAttribute({ id: documentId, type: documentType })

  return (
    <PageActions data-sanity={dataAttribute('actions')}>
      {actions.map(({ _key, icon, href, label }, index) => {
        const target = resolveHref(href, currentPathname, localePrefix)
        // CMS paths are only known at runtime, so they can't be typed `Link`
        // targets; internal ones navigate client-side by `href` instead.
        const linkProps = target.external
          ? { target: '_blank', rel: 'noopener noreferrer' }
          : {
              onClick: (event: MouseEvent) => {
                if (event.defaultPrevented || isModifiedClick(event)) return
                event.preventDefault()
                void navigate({ href: target.href })
              }
            }

        return (
          <a
            key={_key}
            href={target.href}
            {...linkProps}
            className={buttonVariants({ variant: index === 0 ? 'default' : 'ghost', size: 'sm' })}
            data-sanity={dataAttribute(`actions[_key=="${_key}"]`)}
          >
            <Icon name={icon} aria-hidden="true" />
            {stegaClean(label)}
          </a>
        )
      })}
    </PageActions>
  )
}
