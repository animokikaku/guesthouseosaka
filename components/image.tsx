import { blurhashToGradientCssObject } from '@unpic/placeholder'
import type { ComponentProps, CSSProperties } from 'react'
import { preload as preloadResource } from 'react-dom'

/** Builds the URL of one `srcset` candidate. */
export type ImageLoader = (options: { src: string; width: number; quality?: number }) => string

// Widths offered to a `sizes`-driven image, from the small fixed sizes (the
// smallest images are 40–56px icons) up to a full-width desktop slide.
const BREAKPOINTS = [64, 128, 192, 256, 384, 480, 640, 750, 828, 1080, 1200, 1600]

export type ImageProps = Omit<ComponentProps<'img'>, 'src' | 'width' | 'height' | 'loading'> & {
  src: string
  alt: string
  width?: number
  height?: number
  /** Stretches the image over its positioned parent, sized by `sizes`. */
  fill?: boolean
  loader?: ImageLoader
  quality?: number
  /** Painted as a CSS gradient behind the image until it covers it. */
  blurHash?: string | null
  /** The source's width in pixels: a `sizes`-driven image offers no wider candidate. */
  maxWidth?: number
  /** Loads the image eagerly and preloads it from the document head. */
  preload?: boolean
  loading?: 'eager' | 'lazy'
}

const FILL_STYLE: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }

/** The blurhash as CSS gradients; nothing for one that doesn't decode. */
function blurHashStyle(blurHash: string): CSSProperties | undefined {
  try {
    return { ...blurhashToGradientCssObject(blurHash), backgroundRepeat: 'no-repeat' }
  } catch {
    return undefined
  }
}

type Sources = { src: string; srcSet?: string; sizes?: string }

/**
 * A fixed `width` and `height` without `sizes` gets its 1x and 2x candidates;
 * `sizes` or `fill` gets every breakpoint up to `maxWidth`. Inline sources
 * and images without a loader load as they are.
 */
function sources({
  src,
  loader,
  quality,
  width,
  height,
  sizes,
  fill,
  maxWidth
}: ImageProps): Sources {
  if (loader === undefined || /^(?:data|blob):/.test(src)) return { src, sizes }
  const candidate = (w: number) => `${loader({ src, width: w, quality })} ${w}w`
  if (width !== undefined && height !== undefined && sizes === undefined && fill !== true) {
    return {
      src: loader({ src, width, quality }),
      srcSet: [width, width * 2].map(candidate).join(', '),
      sizes: `${width}px`
    }
  }
  const largest = maxWidth ?? BREAKPOINTS[BREAKPOINTS.length - 1]
  const widths = [...BREAKPOINTS.filter((w) => w < largest), largest]
  return {
    src: loader({ src, width: largest, quality }),
    srcSet: widths.map(candidate).join(', '),
    sizes: sizes ?? '100vw'
  }
}

/**
 * `<img>` with a `srcset` built through a `loader` (images come straight from
 * their CDN, resized there), `fill`, a blurhash placeholder, and lazy loading
 * by default.
 */
export function Image(props: ImageProps) {
  const {
    src: _src,
    alt,
    width,
    height,
    fill,
    loader: _loader,
    quality: _quality,
    sizes: _sizes,
    blurHash,
    maxWidth: _maxWidth,
    preload,
    loading = 'lazy',
    fetchPriority,
    style,
    ...imgProps
  } = props
  const resolved = sources(props)
  const box = fill === true ? { style: FILL_STYLE } : { width, height }
  const priority =
    preload === true
      ? ({ loading: 'eager', fetchPriority: 'high' } as const)
      : { loading, fetchPriority }

  if (preload === true) {
    preloadResource(resolved.src, {
      as: 'image',
      imageSrcSet: resolved.srcSet,
      imageSizes: resolved.sizes,
      fetchPriority: 'high'
    })
  }

  return (
    <img
      {...imgProps}
      alt={alt}
      {...resolved}
      width={box.width}
      height={box.height}
      {...priority}
      decoding="async"
      style={{
        color: 'transparent',
        ...box.style,
        ...(typeof blurHash === 'string' ? blurHashStyle(blurHash) : undefined),
        ...style
      }}
    />
  )
}
