import { Popover as PopoverPrimitive } from '@base-ui/react/popover'

import { NAV_LINKS } from '@/components/main-nav'
import { PageEmptyState } from '@/components/page-empty-state'
import { Button } from '@/components/ui/button'
import type { HouseNavItem } from '@/lib/transforms/nav'
import { cn } from '@/lib/utils'
import { Link, type LinkComponentProps } from '@tanstack/react-router'
import { useLocale, useTranslations } from 'use-intl'
import { useState } from 'react'

const linkClass =
  'focus-visible:ring-ring/50 rounded-sm text-2xl font-medium text-wrap hover:text-primary focus-visible:ring-2 focus-visible:outline-none'
const barClass =
  'bg-foreground absolute left-0 block h-0.5 w-4 transition-[top,rotate] duration-100'
const sectionLabelClass = 'text-muted-foreground text-sm font-medium'

export function MobileNav({ houses, className }: { houses: HouseNavItem[]; className: string }) {
  const [open, setOpen] = useState(false)
  const t = useTranslations('MobileNav')

  return (
    <PopoverPrimitive.Root data-slot="mobile-nav" open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        data-slot="mobile-nav-trigger"
        render={
          <Button
            variant="ghost"
            aria-expanded={open}
            className={cn(
              'extend-touch-target h-8 touch-manipulation items-center justify-start gap-2.5 rounded-sm p-0! hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-2 active:bg-transparent aria-expanded:bg-transparent aria-expanded:text-foreground dark:hover:bg-transparent dark:aria-expanded:bg-transparent',
              className
            )}
          >
            <div className="relative flex h-8 w-4 items-center justify-center">
              <div className="relative size-4">
                <span className={cn(barClass, open ? 'top-[0.4rem] -rotate-45' : 'top-1')} />
                <span className={cn(barClass, open ? 'top-[0.4rem] rotate-45' : 'top-2.5')} />
              </div>
              <span className="sr-only">{t('toggle_menu')}</span>
            </div>
            <span className="flex h-8 items-center text-lg leading-none font-medium">
              {t('menu_label')}
            </span>
          </Button>
        }
      />
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          className="fixed! inset-x-0! top-(--header-height)! bottom-0! z-40! h-auto! w-screen! transform-none!"
          align="start"
          side="bottom"
          sideOffset={0}
        >
          <PopoverPrimitive.Popup
            data-slot="mobile-nav-content"
            className="bg-background/90 no-scrollbar data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 h-full w-full max-w-none overflow-y-auto overscroll-contain rounded-none border-none p-0 shadow-none ring-0 backdrop-blur duration-100 outline-none"
          >
            <MenuLinks houses={houses} onNavigate={() => setOpen(false)} />
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

function MenuLinks({ houses, onNavigate }: { houses: HouseNavItem[]; onNavigate: () => void }) {
  const t = useTranslations('MobileNav')
  const tNav = useTranslations('SiteHeader.navigation')
  const locale = useLocale()
  // The menu closes as the page changes, and Safari's view transition
  // snapshots it mid-animation, so these links navigate without one.
  const linkProps = {
    className: linkClass,
    viewTransition: false,
    onClick: onNavigate
  } satisfies LinkComponentProps

  return (
    <div className="flex flex-col gap-12 p-6 pr-[calc(1.5rem+env(safe-area-inset-right,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pl-[calc(1.5rem+env(safe-area-inset-left,0px))]">
      <div className="flex flex-col gap-4">
        <div className={sectionLabelClass}>{t('menu_label')}</div>
        <div className="flex flex-col gap-3">
          <Link to="/$locale" params={{ locale }} {...linkProps}>
            {t('home_label')}
          </Link>
          {NAV_LINKS.map(({ to, label }) => (
            <Link key={to} to={to} params={{ locale }} {...linkProps}>
              {tNav(label)}
            </Link>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className={sectionLabelClass}>{tNav('share_houses')}</div>
        {houses.length === 0 ? (
          <PageEmptyState
            variant="nav"
            className="rounded-lg border border-dashed border-amber-400/50 bg-amber-50/50 dark:border-amber-600/30 dark:bg-amber-950/20"
          />
        ) : (
          <div className="flex flex-col gap-3">
            {houses.map(({ slug, title }) => (
              <Link key={slug} to="/$locale/$house" params={{ locale, house: slug }} {...linkProps}>
                {title ?? slug}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
