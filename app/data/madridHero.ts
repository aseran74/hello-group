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
  const palace = id === 'palacio-real'
  const plaza = id === 'plaza-mayor'
  const cibeles = id === 'cibeles-dorada'
  const webp = (name: string) => '/madrid-hero/' + name + '.webp'
  return {
    id, title, viewBox, path,
    name: title.toLowerCase().replace(/(^| )\S/g, letter => letter.toUpperCase()),
    palaceLights: palace ? ['palacio-dorado', 'palacio-real', 'palacio-morado'].map(webp) : null,
    plazaLights: plaza ? ['plaza-dorada', 'plaza-mayor', 'plaza-morada'].map(webp) : null,
    src: webp(palace ? 'palacio-bn' : plaza ? 'plaza-bn' : id),
    purple: cibeles ? webp('cibeles-morada') : null,
    thumb: base + '-small.webp',
    showBase: frame?.showBase ?? false,
    fitStadium: frame?.fitStadium ?? false,
    focus: frame?.focus ?? 0.5,
    baseline: frame?.baseline ?? 420,
    // A region can be split into independently interactive floors.
    regions: id === 'gran-via' ? granViaRegions : cibeles || plaza || palace ? [] : [{ id: 'building', path, hitMap: colorHitTest ? base + '-hit.png' : null }],
  }
})
