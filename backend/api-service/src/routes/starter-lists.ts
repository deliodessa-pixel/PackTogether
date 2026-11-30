/**
 * Starter packing suggestions. Generic on purpose: no names, places, dates or season.
 * Every suggestion is inserted unpacked and not marked for shopping; the family decides.
 */

export type Kind = 'adult' | 'child' | 'baby'
export type Starter = 'basic' | 'personal' | 'empty'
type Entry = [category: string, name: string, qty: number]

export const KINDS: Kind[] = ['adult', 'child', 'baby']
export const STARTERS: Starter[] = ['basic', 'personal', 'empty']

/** Age in whole years on a given day, from YYYY-MM-DD. Null when unknown or invalid. */
export function ageOn(birthDate: string | null | undefined, on: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number]
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : new Date().toISOString().slice(0, 10)
  const [y, m, d] = ref.split('-').map(Number) as [number, number, number]
  let age = y - by
  if (m < bm || (m === bm && d < bd)) age -= 1
  return age >= 0 && age <= 120 ? age : null
}

const BASIC: Record<Kind, Entry[]> = {
  adult: [
    ['documents', 'Passport or ID', 1],
    ['clothes', 'Everyday tops', 4],
    ['clothes', 'Trousers or shorts', 2],
    ['clothes', 'Underwear', 5],
    ['clothes', 'Socks', 5],
    ['clothes', 'Pajamas', 1],
    ['clothes', 'Comfortable shoes', 1],
    ['toiletries', 'Toothbrush and toothpaste', 1],
    ['toiletries', 'Deodorant', 1],
    ['medicine', 'Personal medication', 1],
    ['electronics', 'Phone charger', 1],
  ],
  child: [
    ['documents', 'Passport or ID', 1],
    ['clothes', 'Everyday tops', 5],
    ['clothes', 'Trousers or shorts', 3],
    ['clothes', 'Underwear', 6],
    ['clothes', 'Socks', 6],
    ['clothes', 'Pajamas', 2],
    ['clothes', 'Shoes', 1],
    ['toiletries', 'Toothbrush and kids toothpaste', 1],
    ['other', 'Favourite toy or book', 1],
  ],
  baby: [
    ['documents', 'Passport or ID', 1],
    ['clothes', 'Bodysuits', 6],
    ['clothes', 'Sleepsuits', 3],
    ['clothes', 'Hat', 1],
    ['baby', 'Nappies', 1],
    ['baby', 'Wipes', 2],
    ['baby', 'Nappy cream', 1],
    ['baby', 'Bottles or feeding set', 1],
    ['baby', 'Muslin cloths', 3],
  ],
}

/** Suggestions by age band. Used when the family chose "personalized" and the age is known. */
function byAge(kind: Kind, age: number | null): Entry[] {
  const band =
    kind === 'baby' || (age !== null && age < 2) ? 'baby'
    : age === null ? kind
    : age < 5 ? 'toddler'
    : age < 13 ? 'child'
    : age < 18 ? 'teen'
    : age >= 65 ? 'senior'
    : 'adult'

  switch (band) {
    case 'baby':
      return [
        ...BASIC.baby,
        ['baby', 'Baby food or formula', 1],
        ['baby', 'Dummy / pacifier', 2],
        ['baby', 'Changing mat', 1],
        ['baby', 'Baby carrier or sling', 1],
        ['medicine', 'Baby fever medicine', 1],
        ['medicine', 'Thermometer', 1],
        ['other', 'Comfort blanket', 1],
      ]
    case 'toddler':
      return [
        ['documents', 'Passport or ID', 1],
        ['clothes', 'Everyday outfits', 6],
        ['clothes', 'Pajamas', 2],
        ['clothes', 'Shoes', 1],
        ['baby', 'Nappies or pull-ups', 1],
        ['baby', 'Wipes', 2],
        ['baby', 'Snacks and sippy cup', 1],
        ['toiletries', 'Toddler toothbrush', 1],
        ['medicine', 'Kids fever medicine', 1],
        ['other', 'Favourite toy', 1],
        ['other', 'Books or quiet games for the journey', 1],
      ]
    case 'child':
      return [
        ...BASIC.child,
        ['medicine', 'Kids fever medicine', 1],
        ['other', 'Water bottle', 1],
        ['other', 'Activity book and pencils', 1],
        ['electronics', 'Headphones', 1],
      ]
    case 'teen':
      return [
        ['documents', 'Passport or ID', 1],
        ['clothes', 'Everyday tops', 5],
        ['clothes', 'Trousers or shorts', 3],
        ['clothes', 'Underwear', 6],
        ['clothes', 'Socks', 6],
        ['clothes', 'Pajamas', 1],
        ['clothes', 'Shoes', 1],
        ['toiletries', 'Toothbrush and toothpaste', 1],
        ['toiletries', 'Deodorant', 1],
        ['electronics', 'Phone charger', 1],
        ['electronics', 'Headphones', 1],
        ['other', 'Book or game for the journey', 1],
      ]
    case 'senior':
      return [
        ...BASIC.adult,
        ['medicine', 'Prescriptions and a copy of them', 1],
        ['other', 'Reading glasses', 1],
        ['other', 'Light layer for the journey', 1],
      ]
    case 'adult':
      return [
        ...BASIC.adult,
        ['documents', 'Bank card and some cash', 1],
        ['documents', 'Travel insurance details', 1],
        ['electronics', 'Power adapter', 1],
        ['medicine', 'Painkillers and plasters', 1],
      ]
  }
}

/** The suggestions for one traveler. Empty for "empty". */
export function starterFor(starter: Starter, kind: Kind, age: number | null): Entry[] {
  if (starter === 'empty') return []
  if (starter === 'basic') return BASIC[kind]
  return byAge(kind, age)
}
