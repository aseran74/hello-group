<script setup lang="ts">
defineProps<{ step: number, sources: string[] }>()
const id = useId()

// Shared cornice in the original 1672 × 941 coordinates, including the arched entrances.
const cornice = 'M0 668L197 638C196 584 243 584 243 632L385 610H812L815 604H829L834 610H1156C1161 563 1221 563 1226 610H1303L1356 615C1358 570 1386 575 1386 621L1672 670'
const facade = cornice + 'V463L1550 473V325H1514V477L1303 490H384L159 478V325H45V453L102 456V466L0 457Z'
const arcades = cornice + 'V775L1460 716L1340 680L1218 680V650L1166 666V680H845L838 642L845 637L833 617H813L806 627L788 614L796 635L806 634L796 680H454L397 661L332 678L264 709L0 775Z'

// Map the warm light in the photograph to a continuous ramp, retaining shadow detail.
const ramp = ['#000000', '#422811', '#96551B', '#FFB347', '#FFD580', '#FFF1CD', '#FFFFFF']
function channel(offset: number) {
  return ramp.map(hex => parseInt(hex.slice(offset, offset + 2), 16) / 255).join(' ')
}
</script>

<template>
  <g class="plaza-lights">
    <defs>
      <clipPath :id="id + '-facade'"><path :d="facade" /></clipPath>
      <clipPath :id="id + '-arcades'"><path :d="arcades" /></clipPath>
      <filter :id="id + '-warm'" color-interpolation-filters="sRGB">
        <!-- Keep neutral pixels transparent so people and stone retain their original greys. -->
        <feColorMatrix type="matrix" values="
          .28 .66 .06 0 0
          .28 .66 .06 0 0
          .28 .66 .06 0 0
          4 0 -4 0 -.16" />
        <feComponentTransfer>
          <feFuncR type="table" :tableValues="channel(1)" />
          <feFuncG type="table" :tableValues="channel(3)" />
          <feFuncB type="table" :tableValues="channel(5)" />
        </feComponentTransfer>
      </filter>
    </defs>
    <g :clip-path="'url(#' + id + '-facade)'">
      <image v-for="(src, i) in sources" :key="src" :href="src" width="100%" height="100%"
        :opacity="step === i + 1 ? 1 : 0" />
    </g>
    <g :clip-path="'url(#' + id + '-arcades)'" :opacity="step ? 1 : 0">
      <image :href="sources[1]" width="100%" height="100%" :filter="'url(#' + id + '-warm)'" />
    </g>
  </g>
</template>

<style scoped>
@media (prefers-reduced-motion:no-preference) {
  image, g[opacity] { transition:opacity .7s ease-in-out }
}
</style>
