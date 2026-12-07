import './gallery.css'

import { StrictMode, type ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'

type Story = ComponentType<Record<string, unknown>>
const isStory = (value: unknown): value is Story => typeof value === 'function'

const storyModules: Partial<Record<string, () => Promise<unknown>>> = import.meta.glob([
  '../../app/**/*.story.tsx',
  '../../components/**/*.story.tsx'
])

const rootElement = document.querySelector('#root')
if (!(rootElement instanceof HTMLElement)) {
  throw new Error('The component gallery requires a #root element.')
}

let root: Root | undefined

/** Mounts `<path>/<Export>`, the story `Export` of `<path>.story.tsx`. */
window.mount = async ({ story, props = {} }) => {
  const separatorIndex = story.lastIndexOf('/')
  const load = storyModules[`../../${story.slice(0, separatorIndex)}.story.tsx`]
  if (load === undefined) throw new Error(`Unknown component story: ${story}`)

  const storyModule = await load()
  const Story: unknown =
    typeof storyModule === 'object' && storyModule !== null
      ? Object.getOwnPropertyDescriptor(storyModule, story.slice(separatorIndex + 1))?.value
      : undefined
  if (!isStory(Story)) throw new Error(`Unknown component story export: ${story}`)

  root ??= createRoot(rootElement)
  flushSync(() => {
    root?.render(
      <StrictMode>
        <Story {...props} />
      </StrictMode>
    )
  })
}

window.unmount = async () => {
  root?.unmount()
  root = undefined
}

// Opening the gallery with `?story=<id>` mounts that story for a person to look at.
// Tests load the page without it and call `window.mount` themselves.
const requestedStory = new URLSearchParams(window.location.search).get('story')
if (requestedStory !== null) {
  window.mount({ story: requestedStory }).catch((error: unknown) => {
    rootElement.textContent = error instanceof Error ? error.message : String(error)
  })
}
