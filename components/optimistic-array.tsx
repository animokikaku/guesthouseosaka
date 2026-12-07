import { createContext, lazy, Suspense, use, type ReactNode } from 'react'

/** Whether the page renders draft content, provided by the locale layout. */
export const DraftModeContext = createContext(false)

const LiveOptimisticArray = lazy(() => import('@/components/optimistic-array.live'))

type Items<TItem> = TItem[] | null | undefined

export type OptimisticArrayProps<TItem extends { _key: string }, TDocument> = {
  documentId: string
  value: Items<TItem>
  // Methods rather than function properties, so the lazily loaded live part,
  // typed for any item, accepts these props whatever their item type.
  /** The array field in the raw document Presentation reports an edit to. */
  select(this: void, document: TDocument): Items<TItem>
  children(this: void, value: Items<TItem>): ReactNode
}

/**
 * Applies a Studio edit to an array field: the incoming order wins, while items
 * already resolved by the query (references expanded, strings localized) are
 * reused by `_key` instead of their raw document form. Edits to other
 * documents, or ones that don't touch the field, leave it as it is.
 */
export function reduceOptimisticArray<TItem extends { _key: string }, TDocument>(
  documentId: string,
  select: (document: TDocument) => Items<TItem>
) {
  return (current: Items<TItem>, { id, document }: { id: string; document: TDocument }) => {
    const incoming = id === documentId ? select(document) : null
    if (!incoming) return current
    return incoming.map((item) => current?.find((c) => c._key === item._key) ?? item)
  }
}

/**
 * False for a category the Studio just added: it arrives raw, without `items`, until the query
 * refetches. The queries drop empty categories too.
 */
export const hasItems = (category: { items?: unknown }) => Array.isArray(category.items)

/**
 * Renders an array field, applying Studio edits to it as they happen while the
 * page is open in Presentation. Outside draft mode it renders the value as is,
 * so regular visitors never load Visual Editing's optimistic-update machinery.
 */
export function OptimisticArray<TItem extends { _key: string }, TDocument>(
  props: OptimisticArrayProps<TItem, TDocument>
) {
  if (!use(DraftModeContext)) return props.children(props.value)

  return (
    <Suspense fallback={props.children(props.value)}>
      <LiveOptimisticArray {...props} />
    </Suspense>
  )
}
