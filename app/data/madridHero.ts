import { granViaRegions } from './granVia'
import originals from './madrid-scenes.json'

const framing: Record<string, { baseline: number, focus?: number, showBase?: boolean, fitStadium?: boolean }> = {
  'cibeles-dorada': { baseline: 306, showBase: true },
  'palacio-real': { baseline: 457 },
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
  const palace = id === 'palacio-real' ? '/Madridluz/Palacio-Real-Cursor%20(2)/palacio-real/' : null
  const plaza = id === 'plaza-mayor' ? '/Madridluz/Plaza-Mayor-Cursor/' : null
  const cibeles = id === 'cibeles-dorada' ? '/Madridluz/Cibeles-Cursor/cibeles/' : null
  return {
    id, title, viewBox, path,
    name: title.toLowerCase().replace(/(^| )\S/g, letter => letter.toUpperCase()),
    palaceLights: palace ? ['01-dorado.png', '02-arcos-morados.png', '03-morado.png'].map(file => palace + file) : null,
    plazaLights: plaza ? ['01-dorada.png', '02-roja.png', '03-morada.png'].map(file => plaza + file) : null,
    src: id === 'gran-via' ? '/Gran-Via-Despejada/gran-via/gran-via.png' : palace || plaza ? (palace ?? plaza) + '00-bn.png' : id === 'bernabeu'
      ? '/Madridluz/Bernabeu-Neon-Cursor/bernabeu/bernabeu-azul.png'
      : cibeles ? cibeles + image : base + '.webp',
    purple: cibeles ? cibeles + 'cibeles-morada.png' : null,
    thumb: base + '-small.webp',
    showBase: frame?.showBase ?? false,
    fitStadium: frame?.fitStadium ?? false,
    focus: frame?.focus ?? 0.5,
    baseline: frame?.baseline ?? 420,
    // A region can be split into independently interactive floors.
    regions: id === 'gran-via' ? granViaRegions : cibeles || plaza || palace ? [] : [{ id: 'building', path, hitMap: colorHitTest ? base + '-hit.png' : null }],
  }
})
