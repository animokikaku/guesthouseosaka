import { MainNav } from '@/components/main-nav'
import messages from '@/messages/en.json'
import { houses } from '@/playwright/gallery/nav-items'
import { IntlProvider } from 'use-intl'

function Header({ children }: { children: React.ReactNode }) {
  return (
    <IntlProvider locale="en" messages={messages}>
      <header className="p-6">{children}</header>
    </IntlProvider>
  )
}

export function Houses() {
  return (
    <Header>
      <MainNav houses={houses} aria-label="Main navigation" />
    </Header>
  )
}

export function NoHouses() {
  return (
    <Header>
      <MainNav houses={[]} aria-label="Main navigation" />
    </Header>
  )
}
