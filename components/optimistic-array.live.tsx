import { reduceOptimisticArray, type OptimisticArrayProps } from '@/components/optimistic-array'
import { useOptimistic } from '@sanity/visual-editing/react'

/** `OptimisticArray` in draft mode, in its own chunk with Visual Editing's mutator. */
export default function LiveOptimisticArray<TItem extends { _key: string }, TDocument>({
  documentId,
  value,
  select,
  children
}: OptimisticArrayProps<TItem, TDocument>) {
  return children(useOptimistic(value, reduceOptimisticArray(documentId, select)))
}
