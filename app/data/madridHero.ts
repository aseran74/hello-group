import { granViaRegions } from './granVia'
import originals from './madrid-scenes.json'

declare const __HERO_VERSIONS__: Record<string, string>

function webp(name: string) {
  const file = name + '.webp'
  return '/madrid-hero/' + file + '?v=' + __HERO_VERSIONS__[file]
}

export const portraitStadium = {
  src: webp('bernabeu-movil'),
  viewBox: '0 0 941 1672',
  baseline: 672,
  path: 'M130 811Q141 767 182 728Q225 690 341 651Q406 629 614 656Q769 677 827 721Q849 736 816 820L714 947Q658 1021 524 991L166 888Q143 883 139 834Z',
}

const framing: Record<string, { baseline: number, focus?: number, showBase?: boolean, fitStadium?: boolean }> = {
  'cibeles-dorada': { baseline: 306, showBase: true },
  'palacio-real': { baseline: 457 },
  bernabeu: { baseline: 188, fitStadium: true },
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
  return {
    id, title, viewBox, path,
    name: title.toLowerCase().replace(/(^| )\S/g, letter => letter.toUpperCase()),
    palaceLights: palace ? ['palacio-dorado', 'palacio-real', 'palacio-morado'].map(webp) : null,
    plazaLights: plaza ? ['plaza-dorada', 'plaza-mayor', 'plaza-morada'].map(webp) : null,
    src: webp(palace ? 'palacio-bn' : plaza ? 'plaza-bn' : id),
    purple: cibeles ? webp('cibeles-morada') : null,
    thumb: webp(id + '-small'),
    showBase: frame?.showBase ?? false,
    fitStadium: frame?.fitStadium ?? false,
    focus: frame?.focus ?? 0.5,
    baseline: frame?.baseline ?? 420,
    // A region can be split into independently interactive floors.
    regions: id === 'gran-via' ? granViaRegions : cibeles || plaza || palace ? [] : [{ id: 'building', path, hitMap: colorHitTest ? base + '-hit.png' : null }],
  }
})
