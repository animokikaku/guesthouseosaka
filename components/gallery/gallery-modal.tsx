import type { HouseIdentifier } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { useNavigate } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { useLocale, useTranslations } from 'use-intl'

const fadeClass =
  'fixed inset-0 z-60 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0'

/** The gallery as a full-screen dialog over the house page; closing it returns there. */
export function GalleryModal({
  house,
  title,
  children
}: {
  house: HouseIdentifier
  title: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const locale = useLocale()
  const t = useTranslations('Gallery')
  // Closes with the exit animation, then leaves the route.
  const [isOpen, setIsOpen] = useState(true)

  return (
    <DialogPrimitive.Root
      open={isOpen}
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(open) => {
        if (open) return
        // The dialog has already animated out.
        void navigate({
          to: '/$locale/$house',
          params: { locale, house },
          resetScroll: false,
          viewTransition: false
        })
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className={cn(fadeClass, 'bg-background backdrop-blur-2xl')} />
        <DialogPrimitive.Popup
          className={cn(fadeClass, 'bg-background text-foreground flex flex-col outline-none')}
        >
          <DialogPrimitive.Title className="sr-only">{t('title')}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {t('description', { title })}
          </DialogPrimitive.Description>
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
