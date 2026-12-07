import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from '@/components/ui/drawer'
import { useIsMobile } from '@/hooks/use-mobile'
import type { LegalNoticeQueryResult } from '@/sanity.types'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { createContext, use, type ReactNode } from 'react'
import { useFormatter, useTranslations } from 'use-intl'

const legalContentComponents: PortableTextComponents = {
  block: {
    h3: ({ children }) => <h3 className="mt-6 mb-3 text-base font-semibold">{children}</h3>,
    normal: ({ children }) => <p>{children}</p>
  },
  list: {
    bullet: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
    number: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>
  },
  listItem: {
    bullet: ({ children }) => <li>{children}</li>,
    number: ({ children }) => <li>{children}</li>
  }
}

/** The legal notice the contact forms link to, provided by their layout. */
export const LegalNoticeContext = createContext<LegalNoticeQueryResult>(null)

export function LegalNoticeDialog({
  children,
  onAgree
}: {
  children: ReactNode
  onAgree?: () => void
}) {
  const t = useTranslations('LegalNoticeDialog')
  const formatter = useFormatter()
  const data = use(LegalNoticeContext)
  const isMobile = useIsMobile()
  const cmsTitle = data?.title ?? ''
  const title = cmsTitle === '' ? t('title_fallback') : cmsTitle
  const lastUpdatedText = t('last_updated', {
    // The policy's first publication, until the CMS says otherwise.
    date: formatter.dateTime(new Date(data?.lastUpdated ?? '2025-12-04T00:00:00Z'), {
      dateStyle: 'long'
    })
  })

  const trigger = (
    <Button variant="link" size="sm" className="h-auto px-0 font-medium underline-offset-4">
      {children}
    </Button>
  )

  const content = (
    <div className="space-y-6 text-sm leading-6">
      {data?.content && (
        <div className="space-y-2">
          <PortableText value={data.content} components={legalContentComponents} />
        </div>
      )}
    </div>
  )

  if (isMobile) {
    return (
      <Drawer>
        <DrawerTrigger render={trigger} />
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{lastUpdatedText}</DrawerDescription>
          </DrawerHeader>
          <DrawerBody>{content}</DrawerBody>
          {onAgree && (
            <DrawerFooter>
              <DrawerClose render={<Button onClick={onAgree} className="w-full" />}>
                {t('agree_button')}
              </DrawerClose>
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="md:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{lastUpdatedText}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] overflow-y-auto">{content}</div>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>{t('close_button')}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
