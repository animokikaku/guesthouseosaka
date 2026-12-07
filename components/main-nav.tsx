import { Image } from '@/components/image'
import { PageEmptyState } from '@/components/page-empty-state'
import { SanityImage } from '@/components/sanity-image'
import {
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle
} from '@/components/ui/navigation-menu'
import type { HouseNavItem } from '@/lib/transforms/nav'
import { cn } from '@/lib/utils'
import { NavigationMenu as NavigationMenuPrimitive } from '@base-ui/react/navigation-menu'
import { stegaClean } from '@sanity/client/stega'
import { Link, useMatchRoute, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useLocale, useTranslations } from 'use-intl'

/** The header's page links, after the houses, on desktop and mobile. */
export const NAV_LINKS = [
  { to: '/$locale/faq', label: 'faq' },
  { to: '/$locale/contact', label: 'contact' }
] as const

export function MainNav({
  houses,
  className,
  ...props
}: NavigationMenuPrimitive.Root.Props & { houses: HouseNavItem[] }) {
  const t = useTranslations('SiteHeader.navigation')
  const locale = useLocale()
  const matchRoute = useMatchRoute()

  return (
    <NavigationMenuPrimitive.Root
      data-slot="navigation-menu"
      className={cn(
        'group/navigation-menu relative flex max-w-max flex-1 items-center justify-center',
        className
      )}
      {...props}
    >
      <NavigationMenuList className="flex-wrap gap-1">
        <NavigationMenuItem>
          <NavigationMenuTrigger className="bg-transparent">
            {t('share_houses')}
          </NavigationMenuTrigger>
          <NavigationMenuContent>
            {houses.length === 0 ? (
              <PageEmptyState variant="nav" className="w-75 border-none" />
            ) : (
              <HousesMenu houses={houses} />
            )}
          </NavigationMenuContent>
        </NavigationMenuItem>
        {NAV_LINKS.map(({ to, label }) => (
          <NavigationMenuItem key={to}>
            <NavigationMenuLink
              render={<Link to={to} params={{ locale }} />}
              // Fuzzy, so a section stays active on its subpages.
              data-active={matchRoute({ to, params: { locale }, fuzzy: true }) !== false}
              className={cn(navigationMenuTriggerStyle(), 'bg-transparent')}
            >
              {t(label)}
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
      <NavigationMenuPrimitive.Portal>
        <NavigationMenuPrimitive.Positioner
          side="bottom"
          sideOffset={8}
          align="start"
          disableAnchorTracking
          positionMethod="fixed"
          className="isolate z-50 h-(--positioner-height) w-(--positioner-width) max-w-(--available-width) data-[side=bottom]:before:-top-2.5 data-[side=bottom]:before:right-0 data-[side=bottom]:before:left-0"
        >
          <NavigationMenuPrimitive.Popup className="data-ending-style:ease-out-ui xs:w-(--popup-width) bg-popover text-popover-foreground ring-foreground/10 ease-out-ui relative h-(--popup-height) w-(--popup-width) origin-(--transform-origin) rounded-lg shadow ring-1 transition-[opacity,transform,width,height,scale,translate] duration-200 outline-none data-ending-style:scale-90 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:scale-90 data-starting-style:opacity-0">
            <NavigationMenuPrimitive.Viewport className="relative size-full overflow-hidden" />
          </NavigationMenuPrimitive.Popup>
        </NavigationMenuPrimitive.Positioner>
      </NavigationMenuPrimitive.Portal>
    </NavigationMenuPrimitive.Root>
  )
}

/** The houses beside a preview of the one under the pointer or keyboard focus. */
function HousesMenu({ houses }: { houses: HouseNavItem[] }) {
  const locale = useLocale()
  const { house: current } = useParams({ strict: false })
  const [previewed, setPreviewed] = useState(houses[0]?.slug)

  return (
    <ul className="grid w-125 grid-cols-[1fr_1fr] gap-2">
      <li className="row-span-3">
        <ul className="flex flex-col gap-2">
          {houses.map(({ slug, title, description }) => (
            <li key={slug}>
              <NavigationMenuLink
                data-active={current === slug}
                // The dropdown closes as the page changes, which Safari's
                // view transition snapshots mid-animation.
                render={
                  <Link
                    to="/$locale/$house"
                    params={{ locale, house: slug }}
                    viewTransition={false}
                  />
                }
                onFocus={() => setPreviewed(slug)}
                onMouseEnter={() => setPreviewed(slug)}
                className="flex flex-col items-start gap-1 rounded-md text-left"
              >
                <div className="text-sm leading-none font-medium">{stegaClean(title ?? slug)}</div>
                {description !== null && (
                  <p className="text-muted-foreground line-clamp-2 text-sm leading-snug">
                    {stegaClean(description)}
                  </p>
                )}
              </NavigationMenuLink>
            </li>
          ))}
        </ul>
      </li>
      <li className="row-span-3">
        <div className="group relative h-full w-full overflow-hidden rounded-md">
          {houses.map((house) => (
            <HousePreview key={house.slug} house={house} isActive={house.slug === previewed} />
          ))}
        </div>
      </li>
    </ul>
  )
}

function HousePreview({ house, isActive }: { house: HouseNavItem; isActive: boolean }) {
  const loading = isActive ? 'eager' : 'lazy'
  return (
    <div
      data-active={isActive}
      aria-hidden={!isActive}
      className={cn(
        'absolute inset-0 transition-opacity duration-300',
        isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
      )}
    >
      {house.background && (
        <SanityImage
          src={house.background.src}
          alt={house.background.alt}
          blurHash={house.background.blurHash ?? undefined}
          loading={loading}
          fill
          sizes="250px"
          className="h-full w-full object-cover opacity-90"
        />
      )}
      <div className="absolute inset-0 flex items-center justify-center">
        <Image
          src={house.icon.src}
          alt={house.icon.alt}
          width={40}
          height={40}
          loading={loading}
          className="size-10 object-contain opacity-50 drop-shadow-lg"
        />
      </div>
      {house.caption !== null && (
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/60 to-transparent p-4">
          <p className="text-left text-sm leading-relaxed font-medium text-white/90">
            {house.caption}
          </p>
        </div>
      )}
    </div>
  )
}
