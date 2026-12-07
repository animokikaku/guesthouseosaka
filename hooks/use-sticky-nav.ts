import { useEffect, useState, type RefObject } from 'react'

/**
 * Scroll-spy for the gallery category nav: which of the `sectionIds` sections
 * is in view within the scroll container, for the nav to highlight.
 */
export function useStickyNav({
  sectionIds,
  scrollContainerRef
}: {
  sectionIds: string[]
  scrollContainerRef: RefObject<HTMLElement | null>
}) {
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    const root = scrollContainerRef.current
    if (!root) return

    // A callback only carries the sections whose state just changed, so the
    // full picture is kept here: otherwise a section going out of view leaves
    // the highlight on whichever one happened to be in that batch.
    const inView = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) inView.add(target.id)
          else inView.delete(target.id)
        }
        const active = sectionIds.find((id) => inView.has(id))
        if (active !== undefined) setActiveId(active)
      },
      // A band across the middle: a category takes over only once it occupies
      // the centre, not the moment it peeks in.
      { root, rootMargin: '-20% 0px -60% 0px', threshold: 0 }
    )

    for (const id of sectionIds) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [scrollContainerRef, sectionIds])

  return { activeId }
}
