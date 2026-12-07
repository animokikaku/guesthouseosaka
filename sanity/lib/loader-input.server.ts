import { routing } from '@/i18n/routing'
import { ContactTypeValues, HouseIdentifierValues } from '@/lib/types'
import { z } from '@/lib/zod'

/** What the loaders in `loaders.functions.ts` accept, checked on the server. */
const locale = z.enum(routing.locales)

export const byLocale = z.object({ locale })
export const byHouse = z.object({ locale, house: z.enum(HouseIdentifierValues) })
export const byContactType = z.object({ locale, slug: z.enum(ContactTypeValues) })
