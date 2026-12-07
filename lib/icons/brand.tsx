import { siFacebook, siInstagram } from 'simple-icons'

type SvgProps = React.SVGProps<SVGSVGElement>
export type IconComponent = React.ComponentType<SvgProps>

/**
 * Simple Icons (CC0-1.0) is the source for brand marks so a restyle arrives
 * with a version bump rather than a hand-copied path. The package is one
 * barrel; tree-shaking drops the other icons, but keep this import to the
 * glyphs the footer renders.
 */
function brandIcon({ title, path }: { title: string; path: string }): IconComponent {
  return function BrandMark(props) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" role="img" aria-label={title} {...props}>
        <path d={path} />
      </svg>
    )
  }
}

/**
 * Brand marks, kept out of the main registry: the footer renders on every page
 * and `socialLink` allows only these, so importing the full map there would
 * put every amenity glyph in the shared client chunk.
 */
export const brandIconMap: Record<string, IconComponent> = {
  facebook: brandIcon(siFacebook),
  instagram: brandIcon(siInstagram)
}

/**
 * A component rendering an icon of `map` by its persisted Sanity name, or
 * nothing for an unknown one. Own-property check: `map['toString']` resolves
 * up the prototype chain to a function React would try to render.
 */
export function iconRenderer(map: Record<string, IconComponent>) {
  return function NamedIcon({ name, ...props }: SvgProps & { name: string }) {
    if (!Object.hasOwn(map, name)) return null
    const Component = map[name]
    return <Component {...props} />
  }
}

export const BrandIcon = iconRenderer(brandIconMap)
