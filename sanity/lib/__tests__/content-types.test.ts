// @vitest-environment node
import { typesToPurge } from '../content-types'

describe('typesToPurge', () => {
  it.each([
    ['a type pages read', { _id: 'faq-1', _type: 'faqQuestion' }, ['faqQuestion']],
    ['an asset', { _id: 'image-abc-1x1-jpg', _type: 'sanity.imageAsset' }, null],
    ['a type no loader lists', { _id: 'x', _type: 'newType' }, 'all'],
    ['a body without a type', { _id: 'x' }, 'all']
  ])('purges for %s', (_, body, expected) => {
    expect(typesToPurge(JSON.stringify(body))).toEqual(expected)
  })

  it('purges everything for a body it cannot read', () => {
    expect(typesToPurge('not json')).toBe('all')
  })
})
