import { Button } from '@/components/ui/button'
import { ButtonGroup, ButtonGroupText } from '@/components/ui/button-group'
import { cn } from '@/lib/utils'
import { client } from '@/sanity/lib/client'
import { getLiveToken } from '@/sanity/lib/draft-mode.functions'
import {
  useVisualEditingEnvironment,
  VisualEditing,
  type HistoryAdapter
} from '@sanity/visual-editing/react'
import { useRouter } from '@tanstack/react-router'
import { LoaderCircle, X } from 'lucide-react'
import { useEffect, useTransition } from 'react'
import { useTranslations } from 'use-intl'

/**
 * Everything draft mode adds to the page, loaded on demand: Visual Editing's
 * overlays, kept in sync with the router, a refresh whenever a draft changes,
 * and the indicator to leave draft mode.
 */
export default function DraftMode() {
  const router = useRouter()

  // Stands in for `<SanityLive includeDrafts />`: reload the route data when
  // any document the Live Content API reports on changes.
  useEffect(() => {
    let subscription: { unsubscribe: () => void } | undefined
    let cancelled = false

    void getLiveToken().then((token) => {
      if (token === null || cancelled) return
      subscription = client
        .withConfig({ token, useCdn: false })
        .live.events({ includeDrafts: true, tag: 'draft-mode' })
        .subscribe((event) => {
          if (event.type === 'message' || event.type === 'restart') void router.invalidate()
        })
    })

    return () => {
      cancelled = true
      subscription?.unsubscribe()
    }
  }, [router])

  const history: HistoryAdapter = {
    subscribe: (navigate) => {
      navigate({ type: 'push', url: router.state.location.href })
      return router.subscribe('onResolved', ({ toLocation }) =>
        navigate({ type: 'push', url: toLocation.href })
      )
    },
    update: ({ type, url }) => {
      if (type === 'pop') return router.history.back()
      void router.navigate({ href: url, replace: type === 'replace' })
    }
  }

  return (
    <>
      <VisualEditing portal history={history} refresh={() => router.invalidate()} />
      <DraftModeIndicator />
    </>
  )
}

/** Leaves draft mode, outside Presentation (which has its own controls). */
function DraftModeIndicator() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const environment = useVisualEditingEnvironment()
  const t = useTranslations('DraftModeIndicator')

  if (environment === 'presentation-iframe' || environment === 'presentation-window') {
    return null
  }

  const handleDisable = () => {
    startTransition(async () => {
      await fetch('/api/draft-mode/disable')
      await router.invalidate()
    })
  }

  return (
    <div className="animate-in fade-in slide-in-from-top-1 ease-out-ui fixed top-3 left-1/2 z-50 -translate-x-1/2 duration-200">
      <ButtonGroup
        className={cn(
          'relative overflow-hidden rounded-full shadow-2xl',
          'bg-zinc-900 ring-1 ring-white/10',
          'before:pointer-events-none before:absolute before:inset-0 before:rounded-full',
          'before:bg-linear-to-r before:from-rose-500/20 before:via-transparent before:via-40% before:to-transparent'
        )}
      >
        <ButtonGroupText className="border-none bg-transparent py-1.5 pr-0.5 pl-3 shadow-none">
          <span className="relative mr-1 flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-rose-500" />
          </span>
          <span className="font-mono text-xs font-medium tracking-widest text-zinc-300">
            {t('preview')}
          </span>
        </ButtonGroupText>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleDisable}
          disabled={isPending}
          aria-busy={isPending}
          className="rounded-l-none rounded-r-full border-none text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:ring-rose-500/50"
        >
          {isPending ? (
            <span aria-hidden="true" className="inline-flex animate-spin">
              <LoaderCircle />
            </span>
          ) : (
            <X aria-hidden="true" />
          )}
          <span className="sr-only">{t('exit')}</span>
        </Button>
      </ButtonGroup>
    </div>
  )
}
