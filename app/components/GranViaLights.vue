<script setup lang="ts">
import { carrion, granViaRegions } from '~/data/granVia'

const props = defineProps<{
  src: string
  measured: boolean
  active: string
  full: boolean
  frame: { left: number, w: number, y: number, size: number }
}>()
const emit = defineEmits<{ activate: [id: string], leaveKeyboard: [] }>()
const { locale } = useI18n()
const uid = useId()
const neon = computed(() => props.full || props.active === carrion)
const warm = computed(() => !neon.value && !!props.active)
const palette = ['#000000', '#47301B', '#99612A', '#FFB347', '#FFD580', '#FFF1CD', '#FFFFFF']
const channels = [1, 3, 5].map(offset =>
  palette.map(hex => parseInt(hex.slice(offset, offset + 2), 16) / 255).join(' '))

// Skip buildings outside the visible crop in the keyboard tab order.
const bounds = ref<Record<string, DOMRect>>({})
const layer = ref<SVGGElement>()
onMounted(() => {
  layer.value?.querySelectorAll<SVGPathElement>('[data-zone]').forEach(path => {
    bounds.value[path.dataset.zone!] = path.getBBox()
  })
})
function visible(id: string) {
  const box = bounds.value[id]
  return !!box && box.x < props.frame.left + props.frame.w && box.x + box.width > props.frame.left
}
</script>

<template>
  <g ref="layer">
    <defs>
      <filter :id="uid + '-gold'" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncR type="table" :tableValues="channels[0]" />
          <feFuncG type="table" :tableValues="channels[1]" />
          <feFuncB type="table" :tableValues="channels[2]" />
        </feComponentTransfer>
      </filter>
      <pattern v-for="kind in ['warm', 'original']" :id="uid + kind" :key="kind"
        patternUnits="userSpaceOnUse" width="1672" height="941">
        <image :href="src" width="1672" height="941"
          :filter="kind === 'warm' ? 'url(#' + uid + '-gold)' : undefined" />
      </pattern>
      <mask :id="uid + '-sky'" maskUnits="userSpaceOnUse" x="0" y="0" width="1672" height="941">
        <rect width="1672" height="941" fill="white" />
        <path v-for="region in granViaRegions" :key="region.id" :d="region.path" fill="black" />
      </mask>
      <linearGradient :id="uid + '-neon'">
        <stop stop-color="#f6a0ad" />
        <stop offset=".23" stop-color="#ffdc8a" />
        <stop offset=".48" stop-color="#a1e5c4" />
        <stop offset=".72" stop-color="#98ceff" />
        <stop offset="1" stop-color="#f2acd9" />
      </linearGradient>
      <g :id="uid + '-title'">
        <text v-if="frame.w < 941" :x="frame.left + frame.w / 2" :y="frame.y" :font-size="frame.size"
          text-anchor="middle" :textLength="frame.w * .95" lengthAdjust="spacingAndGlyphs">GRAN VÍA</text>
        <g v-else :font-size="frame.size">
          <text :x="frame.left + frame.w * .08" :y="frame.y"
            :textLength="559 - frame.left - frame.w * .08" lengthAdjust="spacingAndGlyphs">GR</text>
          <text x="682" :y="frame.y"
            :textLength="frame.left + frame.w * .92 - 682" lengthAdjust="spacingAndGlyphs">AN VÍA</text>
        </g>
      </g>
    </defs>
    <path v-for="(region, i) in granViaRegions" :key="region.id" :data-zone="region.id"
      :d="region.path" :fill="'url(#' + uid + (region.id === carrion ? 'original' : 'warm') + ')'"
      role="button" :tabindex="visible(region.id) ? 0 : -1"
      :aria-label="region.id === carrion ? 'Carrión · Schweppes' : (locale === 'es' ? 'Fachada ' : 'Building ') + (i + 1)"
      :aria-pressed="full || active === region.id" :class="{ on: full || active === region.id }"
      @keydown.enter.prevent="emit('activate', region.id)" @keydown.space.prevent="emit('activate', region.id)"
      @focus="emit('activate', region.id)" @blur="emit('leaveKeyboard')" />
    <g v-if="measured" :mask="'url(#' + uid + '-sky)'" aria-hidden="true">
      <use :href="'#' + uid + '-title'" fill="white" opacity=".21" />
      <use :href="'#' + uid + '-title'" class="glow" :class="{ on: warm }" fill="#ffe2a3" />
      <use :href="'#' + uid + '-title'" class="glow" :class="{ on: neon }" :fill="'url(#' + uid + '-neon)'" />
    </g>
  </g>
</template>

<style scoped>
text { font-family:'Arial Black',Arial,sans-serif; font-weight:1000; stroke:none }
[data-zone],.glow { opacity:0 }
[data-zone].on { opacity:1 }
[data-zone]:focus-visible { outline:none }
.glow { filter:drop-shadow(0 0 24px #fff3) }
.glow.on { opacity:.42 }
@media(prefers-reduced-motion:no-preference) {
  [data-zone],.glow { transition:opacity .7s ease-in-out }
  .on { transition-duration:.4s }
}
</style>
