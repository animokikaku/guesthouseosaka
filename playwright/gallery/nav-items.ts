import type { HouseNavItem } from '@/lib/transforms/nav'

/** The header's houses as the locale layout loads them, for the desktop and mobile menu stories. */

const photo = (color: string) =>
  `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22250%22 height=%22150%22%3E%3Crect width=%22250%22 height=%22150%22 fill=%22%23${color}%22/%3E%3C/svg%3E`

const icon = (color: string) =>
  `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22%3E%3Ccircle cx=%2220%22 cy=%2220%22 r=%2220%22 fill=%22%23${color}%22/%3E%3C/svg%3E`

export const houses: HouseNavItem[] = [
  {
    slug: 'orange',
    title: 'Orange House',
    roomPricesFrom: false,
    description: 'Lively house near Tsuruhashi',
    caption: 'Rooftop terrace',
    icon: { src: icon('f97316'), width: 76, height: 76, alt: 'Orange house icon' },
    background: { src: photo('fdba74'), alt: 'Orange House living room', blurHash: null }
  },
  {
    slug: 'apple',
    title: 'Apple House',
    roomPricesFrom: false,
    description: 'Quiet rooms by the park',
    caption: null,
    icon: { src: icon('ef4444'), width: 66, height: 83, alt: 'Apple house icon' },
    background: { src: photo('fca5a5'), alt: 'Apple House garden', blurHash: null }
  },
  {
    slug: 'lemon',
    title: 'Lemon House',
    roomPricesFrom: false,
    description: null,
    caption: null,
    icon: { src: icon('eab308'), width: 71, height: 69, alt: 'Lemon house icon' },
    background: { src: photo('fde047'), alt: 'Lemon House kitchen', blurHash: null }
  }
]
