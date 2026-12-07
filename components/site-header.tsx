import { LanguageSwitcher } from '@/components/language-switcher'
import { MainNav } from '@/components/main-nav'
import { MobileNav } from '@/components/mobile-nav'
import { ModeSwitcher } from '@/components/mode-switcher'
import { buttonVariants } from '@/components/ui/button'
import type { HouseNavItem } from '@/lib/transforms/nav'
import { cn } from '@/lib/utils'
import { Link } from '@tanstack/react-router'
import { useLocale, useTranslations } from 'use-intl'

export function SiteHeader({ houses }: { houses: HouseNavItem[] }) {
  const t = useTranslations('SiteHeader')
  const locale = useLocale()

  return (
    <header
      className={cn(
        // Named so page transitions leave it in place rather than crossfading it.
        'bg-background fixed inset-x-0 top-0 z-50 w-full [view-transition-name:site-header]',
        // Fixed, so outside the body's notch padding.
        'pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]',
        'sm:supports-backdrop-filter:bg-background/60 sm:backdrop-blur'
      )}
    >
      <div className="container-wrapper px-6">
        <div className="flex h-(--header-height) items-center gap-2 **:data-[slot=separator]:h-4!">
          <MobileNav houses={houses} className="flex lg:hidden" />
          <Link
            to="/$locale"
            params={{ locale }}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'icon' }),
              'hidden size-8 bg-transparent lg:flex'
            )}
          >
            <svg aria-hidden="true" viewBox="0 0 256 256" className="size-5">
              <path
                d="M208 128 128 208M192 40 40 192"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="32"
              />
            </svg>
            <span className="sr-only">{t('logo_label')}</span>
          </Link>
          <MainNav houses={houses} aria-label={t('navigation_label')} className="hidden lg:flex" />
          <div className="ml-auto flex items-center gap-2 md:flex-1 md:justify-end">
            <LanguageSwitcher />
            <ModeSwitcher />
          </div>
        </div>
      </div>
    </header>
  )
}
