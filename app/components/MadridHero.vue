<script setup lang="ts">
import { carrion } from '~/data/granVia'
import { madridScenes as scenes, portraitStadium } from '~/data/madridHero'

const { locale, t } = useI18n()
const localePath = useLocalePath()
const spanish = computed(() => locale.value === 'es')
useHead({
  link: [{ rel: 'preload', as: 'image', href: scenes[0]!.src, fetchpriority: 'high' }],
})
const measured = ref(false)
const root = ref<HTMLElement>()
const stage = ref<HTMLElement>()
const photo = ref<HTMLImageElement>()
const uid = useId()
const index = ref(0)
const portrait = ref(false)
function sceneAt(position: number) {
  const item = scenes[position]!
  if (!item.fitStadium || !portrait.value) return item
  return { ...item, ...portraitStadium, regions: [{ id: 'building', path: portraitStadium.path, hitMap: null }] }
}
const scene = computed(() => sceneAt(index.value))
const granVia = computed(() => scene.value.id === 'gran-via')
const keyboardZone = ref('')
const hovered = ref('')
const pinned = ref('')
const full = ref(false)
const selectedStep = ref(0)
const hoverStep = ref(0)
const lightStep = computed(() => hoverStep.value || selectedStep.value)
const scrollPreview = ref(false)
const activeZone = computed(() => hovered.value || pinned.value || keyboardZone.value || (scrollPreview.value && granVia.value ? carrion : ''))
const neonGroup = computed(() => granVia.value && (full.value || activeZone.value === carrion))
const titleColors: Record<string, string[]> = {
  'cibeles-dorada': ['#f7d69a', '#c8a6ef'],
  'palacio-real': ['#ffe2a3', '#f1b6ff', '#c8a6ef'],
  bernabeu: ['#c8a6ef', '#9acbfa'],
  'plaza-mayor': ['#ffe2a3', '#ff9b91', '#c8a6ef'],
}
const titleColor = computed(() => {
  if (granVia.value && activeZone.value && !neonGroup.value) return '#ffe2a3'
  return titleColors[scene.value.id]?.[lightStep.value - 1] ?? '#ffffff'
})
let hoverTimer: number | undefined

function stopHover() {
  scrollPreview.value = false
  window.clearTimeout(hoverTimer)
  hoverStep.value = 0
}

function startHover() {
  if (hoverStep.value || selectedStep.value) return
  hoverStep.value = 1
  hoverTimer = window.setTimeout(() => {
    hoverStep.value = 2
  }, 5000)
}

const cyclesLight = computed(() => Boolean(scene.value.purple || scene.value.fitStadium || scene.value.plazaLights || scene.value.palaceLights))
const nextLight = computed(() => {
  if (scene.value.palaceLights) {
    return spanish.value
      ? ['Encender en dorado', 'Iluminar arcos en morado', 'Cambiar a morado', 'Volver al blanco y negro'][lightStep.value]
      : ['Light up in gold', 'Light the arches in purple', 'Switch to purple', 'Return to black and white'][lightStep.value]
  }
  if (scene.value.plazaLights) {
    return spanish.value
      ? ['Encender en dorado', 'Cambiar a rojo', 'Cambiar a morado', 'Volver al blanco y negro'][lightStep.value]
      : ['Light up in gold', 'Switch to red', 'Switch to purple', 'Return to black and white'][lightStep.value]
  }
  if (scene.value.fitStadium) {
    return spanish.value
      ? ['Encender en morado', 'Cambiar a azul eléctrico', 'Volver al blanco y negro'][lightStep.value]
      : ['Light up in purple', 'Switch to electric blue', 'Return to black and white'][lightStep.value]
  }
  return spanish.value
    ? ['Encender en amarillo', 'Añadir morado', 'Volver al blanco y negro'][lightStep.value]
    : ['Light up in yellow', 'Add purple', 'Return to black and white'][lightStep.value]
})

function cycleLight() {
  selectedStep.value = (lightStep.value + 1) % (scene.value.plazaLights || scene.value.palaceLights ? 4 : 3)
  stopHover()
}

const viewportHeight = ref(800)
const ratio = ref(1.6)
const hitMaps = new Map<string, CanvasRenderingContext2D>()
const paths = new Map<string, Path2D>()
let context: CanvasRenderingContext2D | null
let observer: ResizeObserver
let request = 0

// The photo, SVG and pointer all use the same cover crop in source pixels.
const frame = computed(() => {
  const { viewBox, focus, baseline, showBase, fitStadium } = scene.value
  const [, , width, height] = viewBox.split(' ').map(Number) as [number, number, number, number]
  // The portrait photos share one frame. SVG slice matches object-fit: cover.
  if (portrait.value && !granVia.value) {
    const photoHeight = 0.59
    const aspect = ratio.value / photoHeight
    const w = Math.min(width, height * aspect)
    const h = w / aspect
    const left = (width - w) / 2
    const top = (height - h) / 2
    return {
      width, height, w, h, left, top, y: baseline,
      size: fitStadium ? 156 : Math.min(290, w * 0.26),
      style: { width: '100%', height: photoHeight * 100 + '%', left: '0', top: '22%' },
    }
  }
  const stadiumWidth = Math.min(width, ratio.value * height)
  const h = fitStadium
    ? stadiumWidth / ratio.value
    : showBase ? Math.max(width / ratio.value, height / 0.81)
    : Math.min(height, width / ratio.value)
  const w = h * ratio.value
  const left = (width - w) * (w < width ? focus : 0.5)
  const top = showBase ? -h * 0.012
    : (height - h) * (fitStadium ? 0.36 : 0.14)
  const y = Math.max(top + h * 0.32, Math.min(baseline, top + h * 0.59))
  return {
    width, height, w, h, left, top, y: fitStadium ? baseline : y,
    size: fitStadium ? 175 : Math.min((y - top - Math.max(h * 0.13, Math.min(h * 0.19, 84 * h / viewportHeight.value))) / 0.74, w * 0.46, h * 0.39),
    style: { width: width / w * 100 + '%', height: height / h * 100 + '%',
      left: -left / w * 100 + '%', top: -top / h * 100 + '%' },
  }
})

function prepareMaps(item: typeof scene.value) {
  for (const { hitMap } of item.regions) {
    if (!hitMap || hitMaps.has(hitMap)) continue
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(img, 0, 0)
      hitMaps.set(hitMap, ctx)
    }
    img.src = hitMap
  }
}

function hit(event: PointerEvent) {
  const rect = photo.value?.getBoundingClientRect()
  if (!rect || !context) return ''
  const x = Math.floor((event.clientX - rect.left) * frame.value.width / rect.width)
  const y = Math.floor((event.clientY - rect.top) * frame.value.height / rect.height)
  return scene.value.regions.find(({ path, hitMap }) => {
    const map = hitMap && hitMaps.get(hitMap)
    if (map) return map.getImageData(x, y, 1, 1).data[0]! > 0
    if (!paths.has(path)) paths.set(path, new Path2D(path))
    return context!.isPointInPath(paths.get(path)!, x, y)
  })?.id ?? ''
}

let lastScrollY = 0
let touchLayout: MediaQueryList
function onScroll() {
  const y = Math.max(0, window.scrollY)
  const down = y > lastScrollY
  lastScrollY = y
  if (!root.value || !touchLayout.matches) return
  const { top, bottom } = root.value.getBoundingClientRect()
  if (top >= 0 || bottom <= 0) {
    if (scrollPreview.value) stopHover()
    return
  }
  // Manual selections and the five-second timer survive subsequent scroll events.
  if (!down || scrollPreview.value || lightStep.value || full.value || activeZone.value) return
  scrollPreview.value = true
  if (cyclesLight.value) startHover()
}

let pointer: PointerEvent | undefined

function trackPointer(event?: PointerEvent, newScene = false) {
  const entering = (newScene || !pointer) && event?.pointerType === 'mouse'
  pointer = event?.pointerType === 'mouse' ? event : undefined
  if (pointer && scrollPreview.value) stopHover()
  if (!pointer && !scrollPreview.value) stopHover()
  else if (entering && cyclesLight.value) startHover()
  if (granVia.value && pointer) keyboardZone.value = pinned.value = ''
  hovered.value = pointer && !cyclesLight.value ? hit(pointer) : ''
}

function photoReady(event?: Event) {
  if (event && event.target !== photo.value) return
  trackPointer(pointer, true)
}
function clearLight() {
  selectedStep.value = 0
  stopHover()
  keyboardZone.value = hovered.value = pinned.value = ''
  full.value = false
}

let target = 0
async function select(next: number) {
  target = (next + scenes.length) % scenes.length
  const token = ++request
  const item = sceneAt(target)
  prepareMaps(item)
  const img = new Image()
  img.src = item.src
  try { await img.decode() }
  catch { if (token === request) target = index.value; return }
  if (token !== request) return
  clearLight()
  index.value = target
}

let start: { x: number, y: number } | undefined
function release(event: PointerEvent) {
  if (!start || !event.isPrimary) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  start = undefined
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
    select(target + (dx < 0 ? 1 : -1))
  } else if (Math.hypot(dx, dy) < 12) {
    if (cyclesLight.value) return cycleLight()
    if (granVia.value && event.pointerType === 'mouse') {
      full.value = false
      trackPointer(event)
      return
    }
    if (granVia.value) keyboardZone.value = hovered.value = ''
    const id = hit(event)
    const previous = activeZone.value
    stopHover()
    pinned.value = id === previous ? '' : id
    full.value = false
  }
}

function activateVia(id: string) {
  clearLight()
  keyboardZone.value = id
}

function keyboard(event: KeyboardEvent) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return
  if (!root.value || root.value.getBoundingClientRect().bottom < innerHeight / 2) return
  if (event.target !== document.body && !root.value.contains(event.target as Node)) return
  if (event.key === 'Escape') clearLight()
  if (cyclesLight.value && event.target === document.body && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    if (!event.repeat) cycleLight()
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    select(target + (event.key === 'ArrowLeft' ? -1 : 1))
  }
}

onMounted(() => {
  context = document.createElement('canvas').getContext('2d')
  prepareMaps(scene.value)
  observer = new ResizeObserver(([entry]) => {
    if (!entry?.contentRect.height) return
    portrait.value = window.innerHeight > window.innerWidth
    viewportHeight.value = entry.contentRect.height
    ratio.value = entry.contentRect.width / entry.contentRect.height
    measured.value = true
  })
  observer.observe(stage.value!)
  if (photo.value?.naturalWidth) photoReady()
  lastScrollY = window.scrollY
  touchLayout = window.matchMedia('(max-width: 1024px), (pointer: coarse)')
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', keyboard)
})
onBeforeUnmount(() => {
  stopHover()
  request++
  observer.disconnect()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', keyboard)
})
</script>

<template>
  <section ref="root" class="madrid" :style="{ '--title-color': titleColor }" :class="{ 'stadium-scene': scene.fitStadium, 'framed-scene': !granVia }" aria-label="Madrid">
    <div ref="stage" class="stage" :class="{ over: hovered || cyclesLight }"
      @pointerenter="trackPointer($event)"
      @pointermove="trackPointer($event)"
      @pointerleave="trackPointer(); start = undefined"
      @pointerdown="($event.isPrimary && !$event.button) && (start = { x: $event.clientX, y: $event.clientY })"
      @pointercancel="start = undefined" @pointerup="release">
      <Transition name="fade">
        <div :key="scene.id" class="shot" :data-step="cyclesLight ? lightStep : undefined" :class="{ via: granVia, wide: scene.showBase, stadium: scene.fitStadium, plaza: scene.plazaLights, palace: scene.palaceLights }" :style="granVia ? undefined : frame.style">
          <img ref="photo" :src="scene.src" :class="{ lit: scene.purple && lightStep > 0 }"
            alt="" fetchpriority="high" @load="photoReady">
          <img v-if="scene.purple" :src="scene.purple" alt="" class="purple"
            :class="{ lit: lightStep > 0, visibleLight: lightStep === 2 }">
          <svg v-if="granVia" :viewBox="scene.viewBox" role="group" aria-label="Gran Vía">
            <GranViaLights :measured="measured" :src="scene.src" :frame="frame" :active="activeZone" :full="full"
              @activate="activateVia" @leave-keyboard="keyboardZone = ''" />
          </svg>
          <svg v-else :viewBox="scene.viewBox" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
              <template v-if="scene.fitStadium">
                <linearGradient :id="uid + '-sombra'" x2="0" y2="1"><stop stop-opacity=".85"/><stop offset="1" stop-opacity="0"/></linearGradient>
                <filter :id="uid + '-violeta'" color-interpolation-filters="sRGB">
                  <feColorMatrix type="saturate" values="0"/>
                  <feComponentTransfer>
                    <feFuncR type="table" tableValues="0 .24 .52 .72 .82 .88 .95 .99 1"/>
                    <feFuncG type="table" tableValues="0 .035 .12 .25 .39 .55 .7 .86 1"/>
                    <feFuncB type="table" tableValues="0 .48 .92 1 1 1 1 1 1"/>
                  </feComponentTransfer>
                </filter>
                <filter :id="uid + '-azul'" color-interpolation-filters="sRGB">
                  <feColorMatrix type="saturate" values="0"/>
                  <feComponentTransfer>
                    <feFuncR type="table" tableValues="0 .01 .02 .045 .1 .24 .45 .76 1"/>
                    <feFuncG type="table" tableValues="0 .12 .32 .52 .68 .79 .9 .95 1"/>
                    <feFuncB type="table" tableValues="0 .45 .98 1 1 1 1 1 1"/>
                  </feComponentTransfer>
                </filter>
              </template>
              <mask :id="uid + scene.id" maskUnits="userSpaceOnUse" :x="frame.left" :width="frame.w" :y="frame.top" :height="frame.h">
                <rect :x="frame.left" :width="frame.w" :y="frame.top" :height="frame.h" fill="white" />
                <path :d="scene.path" fill="black" />
              </mask>
              <clipPath v-if="scene.palaceLights" :id="uid + '-palace'">
                <path :d="scene.path" />
              </clipPath>
              <clipPath v-for="region in scene.regions" :id="uid + scene.id + region.id" :key="region.id">
                <path :d="region.path" />
              </clipPath>
            </defs>
            <g v-if="scene.palaceLights" :clip-path="'url(#' + uid + '-palace)'">
              <image v-for="(src, i) in scene.palaceLights" :key="src" :href="src" width="100%" height="100%"
                class="palace-light" :opacity="lightStep === i + 1 ? 1 : 0" />
            </g>
            <PlazaMayorLights v-if="scene.plazaLights" :sources="scene.plazaLights" :step="lightStep" />
            <g v-if="scene.fitStadium">
              <rect :width="frame.width" :height="portrait ? 760 : 290" :fill="'url(#' + uid + '-sombra)'" />
              <g :clip-path="'url(#' + uid + scene.id + 'building)'">
                <image :href="scene.src" width="100%" height="100%" filter="grayscale(1)" />
                <image v-for="(tone, i) in ['violeta', 'azul']" :key="tone" :href="scene.src"
                  width="100%" height="100%" :filter="'url(#' + uid + '-' + tone + ')'"
                  :opacity="Number(lightStep === i + 1)" />
              </g>
            </g>
            <image v-for="region in (scene.fitStadium ? [] : scene.regions)" :key="region.id" :href="scene.src"
              width="100%" height="100%"
              :clip-path="region.hitMap ? undefined : 'url(#' + uid + scene.id + region.id + ')'"
              :opacity="pinned === region.id || hovered === region.id ? 1 : 0" />
            <image v-if="!cyclesLight" :href="scene.src" width="100%" height="100%" :opacity="full ? 1 : 0" />
            <g :mask="'url(#' + uid + scene.id + ')'">
              <text :x="frame.left + frame.w / 2" :y="frame.y" :font-size="frame.size"
                :textLength="scene.fitStadium ? Math.min(841, frame.w * 0.95) : frame.w * 0.95" lengthAdjust="spacingAndGlyphs" text-anchor="middle"
                fill="white" :stroke="cyclesLight ? undefined : 'white'"
                :stroke-width="cyclesLight ? undefined : '.035em'" opacity=".26">{{ scene.title }}</text>
            </g>
          </svg>
        </div>
      </Transition>
    </div>
    <div class="welcome">
      <h1 class="font-display">
        <span>{{ t('home.welcome') }}</span>
        <span class="block font-poppins font-black uppercase">Hello <i class="brand-group" :class="{ neon: neonGroup, via: granVia, unlit: granVia ? !full && !activeZone : lightStep === 0 }">Group</i></span>
      </h1>
      <p class="headline">{{ t('home.headline') }}</p>
      <div class="actions">
        <NuxtLink :to="localePath('/casas')" class="btn-primary bg-white text-ink hover:bg-mist">
          {{ t('home.ctaHomes') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/contacto')" class="btn-ghost hover:bg-accent hover:border-accent">
          {{ t('home.ctaContact') }}
        </NuxtLink>
      </div>
    </div>
    <button v-for="direction in [-1, 1]" :key="direction" type="button"
      class="arrow" :class="{ next: direction === 1 }"
      :aria-label="direction === 1
        ? (spanish ? 'Monumento siguiente' : 'Next landmark')
        : (spanish ? 'Monumento anterior' : 'Previous landmark')"
      @click="select(target + direction)">
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 5 9 16l11 11" />
      </svg>
    </button>
    <div class="controls">
      <span class="sr-only" aria-live="polite">{{ scene.name }}</span>
      <nav :aria-label="spanish ? 'Monumentos' : 'Landmarks'">
        <button v-for="(item, i) in scenes" :key="item.id" :aria-label="item.name"
          :aria-current="i === index" @click="select(i)">
          <img :src="item.thumb" alt="" fetchpriority="low" decoding="async">
        </button>
      </nav>
    </div>
    <button v-if="cyclesLight" type="button" class="color cycle" @click="cycleLight">
      <span /><strong aria-live="polite">{{ nextLight }}</strong>
    </button>
    <button v-else class="color" :aria-pressed="full" @click="stopHover(); pinned = ''; full = !full">
      <span />{{ spanish ? 'Color completo' : 'Full color' }}
    </button>
  </section>
</template>

<style scoped>
/* Keep the photo, SVG and controls stable as mobile browser bars collapse. */
.madrid { position:relative; isolation:isolate; overflow:hidden; width:100vw; max-width:100%; height:120svh; background:#000; color:white }
.stage,.stage::after,.shot,.shot img,svg { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
.stage { pointer-events:auto; touch-action:pan-y pinch-zoom; user-select:none }
.over { cursor:pointer }
.stage::after { content:''; background:linear-gradient(transparent 58%,#000e 98%) }
/* Match the initial cover crop before Vue measures the viewport. */
.shot.via {
  width:max(100%, calc(120svh * 1672 / 941));
  height:auto;
  aspect-ratio:1672 / 941;
  inset:14% auto auto 37%;
  transform:translate(-37%, -14%);
}
.shot img { object-fit:cover; filter:grayscale(1) }
.wide img.lit { filter:none }
.wide .purple { opacity:0 }
.wide .visibleLight { opacity:1 }
.cycle strong { max-width:32vw; font-weight:500; line-height:1.2; text-align:left }
@media(prefers-reduced-motion:no-preference) {
  .wide img { transition:filter .65s ease, opacity .65s ease }
}
@media (min-width: 1024px) and (orientation: landscape) {
  .madrid.stadium-scene { height:140svh }
  .shot.stadium { transform:translateY(7svh) }
}
@media (min-width: 1024px) and (min-aspect-ratio: 2/1) {
  .shot.stadium {
    transform-origin:50% 36%;
    transform:translateY(3svh) scale(.84);
  }
}
@media (max-aspect-ratio: 24/25) {
  .palace { mask-image:linear-gradient(transparent, black 12%, black 86%, transparent) }
}
.wide svg,.stadium svg { overflow:visible }
.stadium img { filter:grayscale(1) brightness(.77) }
.shot[data-step] text {
  fill:var(--title-color);
  opacity:0.17;
  filter:none;
}
.wide[data-step="1"] text {
  opacity:0.59;
  filter:drop-shadow(0 0 32px rgba(255,174,53,0.46));
}
@media(prefers-reduced-motion:no-preference) {
  .palace-light { transition:opacity .7s ease-in-out }
}
.palace[data-step="2"] text {
  opacity:.59;
  filter:drop-shadow(0 0 32px rgba(209,112,255,.46));
}
.palace[data-step="1"] text,
.plaza[data-step="1"] text {
  opacity:.59;
  filter:drop-shadow(0 0 32px rgba(255,195,95,.46));
}
.plaza[data-step="2"] text {
  opacity:.59;
  filter:drop-shadow(0 0 32px rgba(255,88,73,.46));
}
.palace[data-step="3"] text,
.plaza[data-step="3"] text,
.wide[data-step="2"] text,
.stadium[data-step="1"] text {
  opacity:0.59;
  filter:drop-shadow(0 0 32px rgba(151,79,244,0.46));
}
.stadium[data-step="2"] text {
  opacity:0.59;
  filter:drop-shadow(0 0 32px rgba(53,142,255,0.46));
}
@media(prefers-reduced-motion:no-preference) {
  .stadium image {
    transition:opacity 700ms ease-in-out, filter 700ms ease-in-out,
      fill 700ms ease-in-out, stroke 700ms ease-in-out;
  }
  .shot[data-step] text {
    transition:fill 0.7s ease-in-out, opacity 0.7s ease-in-out, filter 0.7s ease-in-out;
  }
}
.stadium img,.stadium svg {
  mask-image:linear-gradient(to bottom,transparent,black 14%,black 92%,transparent),
    linear-gradient(to right,transparent,black 4%,black 96%,transparent);
  mask-composite:intersect;
}
.wide img,.wide image { mask-image:linear-gradient(to bottom,black 94%,transparent 100%) }
@media (min-aspect-ratio: 7/5) {
  .wide img,.wide image {
    mask-image:linear-gradient(to right,transparent,black 9%,black 91%,transparent),
      linear-gradient(to bottom,black 94%,transparent);
    mask-composite:intersect;
  }
}
text { font-family:'Arial Black',Arial,sans-serif; font-weight:1000 }
image,.fade-enter-active { transition:opacity .75s ease }
.fade-enter-from { opacity:0 }
.fade-leave-active { transition:opacity .75s step-end }
.fade-leave-to { opacity:0 }
.controls { position:absolute; inset:auto 2.5vw max(5svh,env(safe-area-inset-bottom)) ; display:flex; justify-content:center; pointer-events:none }
.welcome { position:absolute; left:50%; top:56svh; width:100%; transform:translate(-50%,-50%); text-align:center; white-space:nowrap; pointer-events:none; font-size:clamp(30px,min(6vw,8svh),76px); font-weight:700; line-height:1.02; letter-spacing:-.045em; text-shadow:0 2px 18px #000,0 1px 4px #0009 }
.welcome h1 { font-size:inherit; font-weight:inherit; line-height:inherit }
.headline {
  width:fit-content;
  max-width:min(90vw, 42rem);
  margin:clamp(12px,2.4svh,22px) auto 0;
  padding:.55em .9em;
  border-radius:1rem;
  background:rgb(24 24 24 / 20%);
  backdrop-filter:blur(10px);
  font-size:clamp(16px,1.65vw,24px);
  line-height:1.35;
  letter-spacing:normal;
  font-weight:600;
  white-space:normal;
  text-wrap:balance;
  text-shadow:0 1px 3px #000b;
}
.actions {
  display:flex;
  justify-content:center;
  gap:12px;
  margin-top:clamp(16px,3.5svh,36px);
  letter-spacing:normal;
  line-height:1.4;
  text-shadow:none;
}
.actions a { pointer-events:auto }
@media(max-width:600px) {
  .headline { max-width:min(85vw, 21rem) }
  .actions a { padding-inline:4vw }
}
@media(max-height:520px) and (orientation:landscape) {
  .headline { margin-top:8px; padding:.3em .7em; font-size:14px }
  .actions { margin-top:10px }
}
.brand-group { color:var(--title-color) }
.brand-group.via {
  padding-right:.12em;
  margin-right:-.12em;
  background:linear-gradient(90deg,#f6a0ad,#ffdc8a 23%,#a1e5c4 48%,#98ceff 72%,#f2acd9);
  background-clip:text;
  text-shadow:none;
  filter:drop-shadow(0 1px 4px #0009);
}
.brand-group.unlit { color:#006BC7 }
.brand-group.neon { color:transparent }
@media(prefers-reduced-motion:no-preference) {
  .brand-group { transition:color .7s ease-in-out }
  .brand-group.neon { transition-duration:.4s }
}
.welcome span { display:block }
.welcome span + span { font-size:.94em; margin-top:.08em }
@media (prefers-reduced-motion:no-preference) {
  .welcome span { animation:welcome-in .75s cubic-bezier(.22,1,.36,1) .1s backwards }
  .welcome span + span { animation-delay:.26s }
  .headline,.actions { animation:welcome-in .7s cubic-bezier(.22,1,.36,1) .38s backwards }
  .actions { animation-delay:.48s }
}
@keyframes welcome-in {
  from { opacity:0; transform:translateY(.45em) }
  to { opacity:1; transform:translateY(0) }
}
.arrow { position:absolute; top:50svh; transform:translateY(-50%); left:1.5vw; width:clamp(48px,5vw,76px); aspect-ratio:1; color:white; background:radial-gradient(#0009,transparent 70%) }
.arrow.next { left:auto; right:1.5vw }
.arrow svg { inset:20%; width:60%; height:60%; filter:drop-shadow(0 1px 3px #000) }
.next svg { transform:rotate(180deg) }
.arrow:hover { background:radial-gradient(#000d,transparent 72%) }
nav,.color { display:flex; gap:8px; align-items:center; pointer-events:auto }
nav button { width:clamp(58px,6vw,104px); height:clamp(46px,4.2vw,72px); padding:3px }
nav img { width:100%; height:100%; object-fit:cover; filter:grayscale(1); opacity:.88 }
nav button[aria-current=true] { outline:1px solid white; outline-offset:-1px }
nav button:is([aria-current=true],:hover) img { opacity:1; filter:none }
.color {
  position:absolute;
  right:max(2.5vw, env(safe-area-inset-right));
  top:calc(100svh - max(3svh, env(safe-area-inset-bottom)));
  transform:translateY(-100%);
  min-height:44px;
  padding:0 14px;
  border-radius:999px;
  background:rgb(0 0 0 / 45%);
  backdrop-filter:blur(8px);
  font-size:14px;
}
.color span { width:20px; height:20px; border-radius:50%; background:conic-gradient(#ff6565,#ffd870,#77ebbd,#649fff,#c687fa,#ff6565) }
.color[aria-pressed=true] span { box-shadow:0 0 0 2px black,0 0 0 3px white }
button:focus-visible { outline:2px solid white!important; outline-offset:4px!important }
@media(max-width:850px) {
  .welcome { font-size:min(8.5vw,6svh,48px) }
  .color { font-size:12px }
}
@media(max-height:520px) and (orientation:landscape) {
  .welcome { font-size:6svh }
  .controls { bottom:2svh }
}
@media (max-width:850px), (max-height:520px) and (orientation:landscape) and (pointer:coarse) {
  /* Preserve the photo crop while removing the space formerly used by thumbnails. */
  .madrid { height:100svh }
  .stage { height:120svh }
  .controls nav { display:none }
}
@media (orientation:portrait) {
  .shot:not(.via) { overflow:hidden; mask-image:linear-gradient(transparent, black 10%, black 94%, transparent) }
  .shot.stadium img,.shot.stadium svg,.shot.wide img { mask-image:none }
  .framed-scene .stage::after { background:linear-gradient(transparent 69%, #000b 82%) }
}
@media(prefers-reduced-motion:reduce) {
  image,.fade-enter-active,.fade-leave-active { transition:none }
}
</style>
