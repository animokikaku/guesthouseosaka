import { isHouseIdentifier, type HouseIdentifier } from '@/lib/types'

const THEMES: Record<HouseIdentifier, string> = {
  orange: 'orange',
  apple: 'red',
  lemon: 'yellow'
}

/** The `theme-*` class suffix for a route's house, `default` outside one. */
export function getHouseTheme(house: string | undefined) {
  return isHouseIdentifier(house) ? THEMES[house] : 'default'
}

type Classes<K extends string> = Record<HouseIdentifier, Record<K, string>>

export const HOUSE_COLORS: Classes<'divider' | 'accent' | 'text' | 'activeText'> = {
  apple: {
    divider: 'bg-red-600 dark:bg-red-500',
    accent: 'bg-red-600/50',
    text: 'text-red-600',
    activeText: 'data-[active=true]:text-red-600 dark:data-[active=true]:text-red-500'
  },
  lemon: {
    divider: 'bg-yellow-400 dark:bg-yellow-500',
    accent: 'bg-yellow-600/50',
    text: 'text-yellow-600',
    activeText: 'data-[active=true]:text-yellow-400 dark:data-[active=true]:text-yellow-500'
  },
  orange: {
    divider: 'bg-orange-500 dark:bg-orange-600',
    accent: 'bg-orange-600/50',
    text: 'text-orange-600',
    activeText: 'data-[active=true]:text-orange-600 dark:data-[active=true]:text-orange-500'
  }
}

export const HOUSE_CARD_STYLES: Classes<'text' | 'headerBg' | 'border'> = {
  orange: {
    text: 'text-orange-700 dark:text-orange-400',
    headerBg:
      'bg-gradient-to-r from-orange-50 to-orange-100/50 dark:from-orange-950/40 dark:to-orange-900/20',
    border: 'border-orange-200 dark:border-orange-800/50'
  },
  apple: {
    text: 'text-red-700 dark:text-red-400',
    headerBg: 'bg-gradient-to-r from-red-50 to-red-100/50 dark:from-red-950/40 dark:to-red-900/20',
    border: 'border-red-200 dark:border-red-800/50'
  },
  lemon: {
    text: 'text-yellow-700 dark:text-yellow-400',
    headerBg:
      'bg-gradient-to-r from-yellow-50 to-amber-100/50 dark:from-yellow-950/40 dark:to-amber-900/20',
    border: 'border-yellow-200 dark:border-yellow-800/50'
  }
}
