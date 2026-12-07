const BREAKPOINTS = {
  xs: 'block sm:hidden',
  sm: 'hidden sm:block md:hidden',
  md: 'hidden md:block lg:hidden',
  lg: 'hidden lg:block xl:hidden',
  xl: 'hidden xl:block 2xl:hidden',
  '2xl': 'hidden 2xl:block'
}

/** The current breakpoint, in development. */
export function TailwindIndicator() {
  if (import.meta.env.PROD) return null

  return (
    <div
      data-tailwind-indicator=""
      className="fixed bottom-1 left-1 z-50 flex size-6 items-center justify-center rounded-full bg-zinc-800 p-3 font-mono text-xs text-white"
    >
      {Object.entries(BREAKPOINTS).map(([name, className]) => (
        <div key={name} className={className}>
          {name}
        </div>
      ))}
    </div>
  )
}
