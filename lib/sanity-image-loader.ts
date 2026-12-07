import type { ImageLoader } from '@/components/image'

/**
 * Builds each `srcset` candidate on Sanity's CDN. The `w`/`h` on the source
 * only pin the crop aspect ratio, so both are recomputed per candidate; `dpr`
 * is dropped because the candidate widths already cover device pixel ratio.
 */
export const sanityImageLoader: ImageLoader = ({ src, width, quality = 75 }) => {
  const url = new URL(src)
  const [baseWidth, baseHeight] = ['w', 'h'].map((key) => Number(url.searchParams.get(key)))
  url.searchParams.set('w', String(width))
  if (baseWidth > 0 && baseHeight > 0) {
    url.searchParams.set('h', String(Math.round((width * baseHeight) / baseWidth)))
  }
  url.searchParams.delete('dpr')
  url.searchParams.set('auto', 'format')
  url.searchParams.set('q', String(quality))
  return url.toString()
}

const isSize = (size: number[]) => size.length === 2 && size.every((n) => n > 0)

/**
 * How wide Sanity can serve `src` without scaling it up, or `undefined` for a
 * URL that doesn't say. Asset file names end in their pixel size
 * (`…-663x1000.jpg`), `rect` narrows it to the hotspot or Studio crop, and a
 * `fit=crop` to another aspect ratio only uses the part of that area it fills.
 */
export function sanitySourceWidth(src: string): number | undefined {
  let url: URL
  try {
    url = new URL(src)
  } catch {
    return undefined
  }
  const params = url.searchParams
  const rect = (params.get('rect') ?? '').split(',').slice(2).map(Number)
  const file = (/-(\d+)x(\d+)\.\w+$/.exec(url.pathname) ?? []).slice(1).map(Number)
  const source = isSize(rect) ? rect : file
  if (!isSize(source)) return undefined

  const [sourceWidth, sourceHeight] = source
  const crop = [Number(params.get('w')), Number(params.get('h'))]
  if (params.get('fit') !== 'crop' || !isSize(crop)) return sourceWidth
  return Math.min(sourceWidth, Math.round((sourceHeight * crop[0]) / crop[1]))
}
