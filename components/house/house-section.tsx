import type { HouseQueryResult } from '@/sanity.types'
import type { PortableTextComponents } from '@portabletext/react'

export type House = NonNullable<HouseQueryResult>

/** A section of the house page, titled by its `h2`. */
export function HouseSection({
  id,
  title,
  children,
  ...props
}: React.ComponentProps<'section'> & { id: string; title: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} {...props}>
      <h2 id={`${id}-title`} className="mb-6 text-2xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** List items for the house page's rich text: a primary-colored dot for bullets. */
export const houseListItems: PortableTextComponents['listItem'] = {
  bullet: ({ children }) => (
    <li className="flex items-start gap-3">
      <div className="bg-primary mt-2 size-2 shrink-0 rounded-full" />
      <span className="text-foreground">{children}</span>
    </li>
  ),
  number: ({ children }) => <li>{children}</li>
}
