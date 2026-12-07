import { GalleryPageContent } from '@/components/gallery/gallery-page-content'
import { createGalleryCategory } from '@/lib/transforms/__tests__/mocks'
import { render, screen } from '@testing-library/react'

vi.mock('@/components/image', () => import('@/components/__tests__/mocks/image'))
// The category nav scrolls its active category into view, which jsdom can't.
Element.prototype.scrollIntoView = vi.fn()

describe('GalleryPageContent', () => {
  it("links the gallery page back to the house's page", () => {
    render(
      <GalleryPageContent
        view="page"
        house="orange"
        gallery={{
          _id: 'house-orange',
          _type: 'house',
          title: 'Orange House',
          description: null,
          galleryCategories: [createGalleryCategory()]
        }}
        photo={undefined}
        onPhotoNavigate={() => {}}
      />
    )

    expect(screen.getByRole('link', { name: 'Close gallery' })).toHaveAttribute(
      'href',
      '/en/orange'
    )
  })
})
