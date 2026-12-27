// Display model for immutable, self-contained source fragments. A future adapter
// must provide the exact revision and allowed uses. No third-party image requests.
export type SourceMaterial = {
  id: string
  version: string
  attribution: string
  allowed: readonly ('view' | 'assign' | 'print' | 'keys')[]
  expectedParts: number
  parts: readonly { image: string; alt: string }[]
}

export function sourceReady(source: SourceMaterial, action: SourceMaterial['allowed'][number]) {
  return !!(
    source.id.trim() &&
    source.version.trim() &&
    source.attribution.trim() &&
    source.allowed.includes('view') &&
    source.allowed.includes(action) &&
    source.expectedParts > 0 &&
    source.parts.length === source.expectedParts &&
    source.parts.every(
      (p) =>
        p.alt.trim() && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.image),
    )
  )
}

export async function decodeSource(source: SourceMaterial, action: 'assign' | 'print') {
  if (!sourceReady(source, action)) throw new Error('Материал недоступен для этого действия.')
  return Promise.all(
    source.parts.map(async (part) => {
      const img = new Image()
      img.src = part.image
      await img.decode()
      if (!img.naturalWidth || !img.naturalHeight)
        throw new Error('Не удалось прочитать изображение.')
      return img
    }),
  )
}
