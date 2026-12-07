import { MobileNav } from '@/components/mobile-nav'
import messages from '@/messages/en.json'
import { houses } from '@/playwright/gallery/nav-items'
import { IntlProvider } from 'use-intl'

function Header({ children }: { children: React.ReactNode }) {
  return (
    <IntlProvider locale="en" messages={messages}>
      <header className="flex h-(--header-height) items-center px-6">{children}</header>
    </IntlProvider>
  )
}

export function Houses() {
  return (
    <Header>
      <MobileNav houses={houses} className="flex" />
    </Header>
  )
}

export function NoHouses() {
  return (
    <Header>
      <MobileNav houses={[]} className="flex" />
    </Header>
  )
}
