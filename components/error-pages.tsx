import { Image } from '@/components/image'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty'
import { assets } from '@/lib/assets'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useLocale, useTranslations } from 'use-intl'

/**
 * A failure outside the locale layout, where there are no translations or
 * site styles: plain English with inline styles.
 */
function GlobalMessage({ title, message }: { title: string; message: string }) {
  return (
    <div
      style={{
        fontFamily: 'system-ui, sans-serif',
        height: '100svh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem'
      }}
    >
      <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 500 }}>{title}</h1>
      <p style={{ margin: 0, paddingLeft: '1.5rem', borderLeft: '1px solid currentColor' }}>
        {message}
      </p>
    </div>
  )
}

/** For a path that matches no locale, like `/unknown.txt`. */
export function GlobalNotFound() {
  return <GlobalMessage title="404" message="This page could not be found." />
}

/** For an error in the locale layout itself, before its translations load. */
export function GlobalError() {
  return <GlobalMessage title="500" message="Something went wrong. Please reload the page." />
}

/** A page's error, rendered inside the locale layout. */
export function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('ErrorPage')

  return (
    <div className="container-wrapper flex flex-1 items-center py-16">
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-semibold text-balance">{t('title')}</h1>
        <p className="text-muted-foreground text-pretty">{t('description')}</p>
        <Button type="button" onClick={reset}>
          {t('retry')}
        </Button>
      </div>
    </div>
  )
}

function ContactLink({ children }: { children: ReactNode }) {
  const locale = useLocale()
  return (
    <Link to="/$locale/contact/$slug" params={{ locale, slug: 'other' }} hash="tabs">
      {children}
    </Link>
  )
}

const contactLink = (chunks: ReactNode) => <ContactLink>{chunks}</ContactLink>

/** The locale layout's 404 page, for any unknown path under a supported locale. */
export function LocaleNotFound() {
  const t = useTranslations('NotFound')
  const locale = useLocale()

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Image preload {...assets.notFound} />
        </EmptyMedia>
        <EmptyTitle className="text-2xl font-semibold tracking-tight sm:text-4xl">
          {t('title')}
        </EmptyTitle>
        <EmptyDescription className="text-base">{t('description')}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link
          to="/$locale"
          params={{ locale }}
          className={buttonVariants({ variant: 'outline', size: 'lg' })}
        >
          {t('back_home')}
        </Link>
        <EmptyDescription>{t.rich('contact_us', { link: contactLink })}</EmptyDescription>
      </EmptyContent>
    </Empty>
  )
}
