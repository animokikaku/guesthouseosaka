import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { cn } from '@/lib/utils'
import { FileWarningIcon } from 'lucide-react'
import { useTranslations } from 'use-intl'

/**
 * For a page or nav dropdown whose Sanity content is missing, asking editors
 * to add it.
 */
export function PageEmptyState({
  variant = 'page',
  className
}: {
  variant?: 'page' | 'nav'
  className?: string
}) {
  const t = useTranslations('PageEmptyState')
  const isNav = variant === 'nav'

  return (
    <Empty
      className={cn(
        isNav
          ? 'gap-3 p-6'
          : 'min-h-[300px] rounded-xl border border-dashed border-amber-400/50 bg-amber-50/50 dark:border-amber-600/30 dark:bg-amber-950/20',
        className
      )}
    >
      <EmptyHeader className={cn(isNav && 'gap-1')}>
        <EmptyMedia variant="warning">
          <FileWarningIcon />
        </EmptyMedia>
        <EmptyTitle className={cn(isNav && 'text-sm')}>{t('title')}</EmptyTitle>
        <EmptyDescription>{t('description')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** {@link PageEmptyState} laid out as a route's whole content, for pages whose document is missing. */
export function PageEmptyStateSection() {
  return (
    <div className="container-wrapper flex-1 pb-12">
      <div className="mx-auto w-full max-w-2xl">
        <PageEmptyState />
      </div>
    </div>
  )
}
