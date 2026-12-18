import originals from './madrid-scenes.json'

const framing: Record<string, { baseline: number, focus?: number, showBase?: boolean, fitStadium?: boolean }> = {
  'cibeles-dorada': { baseline: 306, showBase: true },
  'palacio-real': { baseline: 437 },
  bernabeu: { baseline: 437, fitStadium: true, focus: 0.94 },
  'plaza-mayor': { baseline: 451 },
  'gran-via': { baseline: 333, focus: 0.37 },
}

const orderedScenes = [
  ...originals.filter(scene => scene.image === 'gran-via.png'),
  ...originals.filter(scene => scene.image !== 'gran-via.png'),
]

export const madridScenes = orderedScenes.map(({ image, title, viewBox, path, colorHitTest }) => {
  const id = image.replace(/\.png$/, '')
  const base = `/madrid-hero/${id}`
  const frame = framing[id]
  const cibeles = id === 'cibeles-dorada' ? '/Madridluz/Cibeles-Cursor/cibeles/' : null
  return {
    id, title, viewBox, path,
    name: title.toLowerCase().replace(/(^| )\S/g, letter => letter.toUpperCase()),
    src: id === 'bernabeu'
      ? '/Madridluz/Bernabeu-Neon-Cursor/bernabeu/bernabeu-azul.png'
      : cibeles ? cibeles + image : base + '.webp',
    purple: cibeles ? cibeles + 'cibeles-morada.png' : null,
    thumb: base + '-small.webp',
    showBase: frame?.showBase ?? false,
    fitStadium: frame?.fitStadium ?? false,
    focus: frame?.focus ?? 0.5,
    baseline: frame?.baseline ?? 420,
    // A region can be split into independently interactive floors.
    regions: cibeles ? [] : [{ id: 'building', path, hitMap: colorHitTest ? base + '-hit.png' : null }],
  }
})
