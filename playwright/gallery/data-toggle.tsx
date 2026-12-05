import { useSyncExternalStore } from 'react'

/*
 * A story's dataset, kept in `?data=` so a reload keeps it: the demo data, or
 * the worst realistic case and its edge states (see the break-ui skill).
 * Gallery chrome only, never shipped.
 */

const EVENT = 'dataset-change'

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

const read = () => new URLSearchParams(window.location.search).get('data')

/** The dataset chosen in the toggle, the first of `states` until one is. */
export function useDataset<const T extends readonly string[]>(states: T): T[number] {
  const value = useSyncExternalStore(subscribe, read)
  return states.find((state) => state === value) ?? states[0]
}

/** A segmented control fixed at the bottom of the viewport that switches the dataset. */
export function DataToggle({ states }: { states: readonly string[] }) {
  const active = useDataset(states)
  const choose = (state: string) => {
    const url = new URL(window.location.href)
    url.searchParams.set('data', state)
    window.history.replaceState(null, '', url)
    window.dispatchEvent(new Event(EVENT))
  }
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        display: 'flex',
        gap: 2,
        padding: 2,
        borderRadius: 8,
        background: '#e5e5e5',
        font: '12px system-ui, sans-serif'
      }}
    >
      {states.map((state) => (
        <button
          key={state}
          type="button"
          onClick={() => choose(state)}
          style={{
            padding: '4px 10px',
            border: 0,
            borderRadius: 6,
            cursor: 'pointer',
            color: '#171717',
            whiteSpace: 'nowrap',
            background: active === state ? '#fff' : 'transparent'
          }}
        >
          {state}
        </button>
      ))}
    </div>
  )
}
