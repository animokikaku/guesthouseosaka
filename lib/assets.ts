import { ASSETS_URL } from '@/lib/config'

/** Absolute URL of a file in the R2 assets bucket. */
const url = (path: string) => new URL(path, ASSETS_URL).toString()

export const assets = {
  notFound: { src: url('404.svg'), width: 750, height: 500, alt: 'Not found' },
  openGraph: {
    home: url('opengraph/home.jpg'),
    apple: url('opengraph/apple.jpg'),
    orange: url('opengraph/orange.jpg'),
    lemon: url('opengraph/lemon.jpg'),
    contact: url('opengraph/contact.jpg'),
    faq: url('opengraph/faq.jpg')
  },
  logo: {
    sho: url('logo.png'),
    orange: url('logo/orange.png'),
    apple: url('logo/apple.png'),
    lemon: url('logo/lemon.png')
  },
  apple: { icon: { src: url('icon_apple.webp'), width: 66, height: 83, alt: 'Apple house icon' } },
  lemon: { icon: { src: url('icon_lemon.webp'), width: 71, height: 69, alt: 'Lemon house icon' } },
  orange: {
    icon: { src: url('icon_orange.webp'), width: 76, height: 76, alt: 'Orange house icon' }
  }
} as const
