<script setup lang="ts">
import { bookingUrlForHouse } from '~/data/booking-urls'

const route = useRoute()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const { fetchHouseBySlug } = useHouses()

const slug = computed(() => String(route.params.slug))

const { data: house } = await useAsyncData(
  () => `house-${slug.value}`,
  () => fetchHouseBySlug(slug.value),
  { watch: [slug] },
)

if (!house.value) {
  throw createError({ statusCode: 404, statusMessage: 'House not found' })
}

const bookingUrl = computed(() =>
  bookingUrlForHouse(slug.value, locale.value, house.value?.booking_url),
)

/** Hello Madrid Feria: mostrar 3 apartamentos (no habitaciones) solo en front. */
const isMadridFeria = computed(() => /feria|ifema/i.test(slug.value))

const displayDescription = computed(() =>
  isMadridFeria.value ? t('homes.feriaDescription') : (house.value?.description || ''),
)

const displayUnitsLabel = computed(() =>
  isMadridFeria.value ? t('homes.apartments') : t('homes.specBedrooms'),
)

const displayUnitsValue = computed(() => {
  const n = house.value?.bedrooms ?? 0
  return isMadridFeria.value
    ? t('homes.apartmentsCount', { n })
    : t('homes.bedrooms', { n })
})

const displayActivities = computed(() => {
  const list = house.value?.activities || []
  if (!isMadridFeria.value) return list
  const seen = new Set<string>()
  return list.filter((item) => {
    if (seen.has(item.key)) return false
    seen.add(item.key)
    return true
  })
})

const specs = computed(() => {
  const h = house.value!
  const rows = [
    { label: t('homes.specType'), value: h.property_type },
    { label: t('homes.specSize'), value: h.size_m2 ? `${h.size_m2} m²` : '—' },
    { label: displayUnitsLabel.value, value: displayUnitsValue.value },
    { label: t('homes.specBathrooms'), value: t('homes.bathrooms', { n: h.bathrooms }) },
    { label: t('homes.specGuests'), value: t('homes.capacity', { n: h.capacity }) },
  ]
  if (h.garage) {
    rows.push({ label: t('homes.specGarage'), value: t('homes.garageYes') })
  }
  rows.push({ label: t('homes.specPrice'), value: h.price_label })
  return rows
})

const mapLink = computed(() => {
  const h = house.value
  if (!h) return null
  if (h.map_url) return h.map_url
  if (h.lat != null && h.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}`
  }
  return null
})

const shareCopied = ref(false)

async function shareListing() {
  const url = typeof window !== 'undefined' ? window.location.href : ''
  const title = house.value?.name || 'Hello Group'
  try {
    if (navigator.share) {
      await navigator.share({ title, url })
      return
    }
  } catch {
    /* fall through to clipboard */
  }
  try {
    await navigator.clipboard.writeText(url)
    shareCopied.value = true
    setTimeout(() => {
      shareCopied.value = false
    }, 2000)
  } catch {
    /* ignore */
  }
}

useSeoMeta({
  title: () => `${house.value?.name || ''} · Hello Group`,
  description: () => displayDescription.value,
})
</script>

<template>
  <div v-if="house">
    <!-- Cabecera tipo Booking -->
    <section class="mx-auto w-full max-w-[90rem] px-5 pb-5 pt-28 md:px-8 md:pb-6 md:pt-32">
      <NuxtLink
        :to="localePath('/casas')"
        class="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-mute transition hover:text-ink"
      >
        <span aria-hidden="true">←</span>
        {{ t('homes.back') }}
      </NuxtLink>

      <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div class="min-w-0">
          <h1 class="font-display text-3xl font-bold tracking-tight text-ink md:text-5xl">
            {{ house.name }}
          </h1>
          <p class="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mute md:text-base">
            <span class="inline-flex items-center gap-1.5">
              <svg class="size-4 shrink-0 text-mute" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z" stroke="currentColor" stroke-width="1.75" />
                <circle cx="12" cy="10" r="2.25" stroke="currentColor" stroke-width="1.75" />
              </svg>
              <span>{{ house.address }}</span>
            </span>
            <a
              v-if="mapLink"
              :href="mapLink"
              target="_blank"
              rel="noopener noreferrer"
              class="font-semibold text-ink underline-offset-4 hover:underline"
            >
              {{ t('homes.viewMap') }}
            </a>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <NuxtLink
            :to="localePath({ path: '/contacto', query: { casa: house.slug, reserva: '1' } })"
            class="btn-primary"
          >
            {{ t('nav.book') }}
          </NuxtLink>
        </div>
      </div>
    </section>

    <!-- Galería 75% + mapa 25% -->
    <section class="mx-auto w-full max-w-[90rem] px-5 md:px-8">
      <div class="grid gap-3 lg:grid-cols-[3fr_1fr] lg:gap-4 lg:items-start">
        <HouseGallery
          :name="house.name"
          :cover="house.cover_image_url"
          :images="house.images"
        />
        <div class="flex flex-col gap-3">
          <HouseSideMap
            :name="house.name"
            :address="house.address"
            :location="house.location"
            :lat="house.lat"
            :lng="house.lng"
            :map-url="house.map_url"
          />
          <HouseDistances
            :lat="house.lat"
            :lng="house.lng"
          />
        </div>
      </div>

      <!-- Acciones: compartir / contacto / fechas -->
      <div class="mt-5 flex flex-wrap gap-2 md:mt-6 md:gap-3">
        <button
          type="button"
          class="btn-secondary"
          @click="shareListing"
        >
          {{ shareCopied ? t('homes.shareDone') : t('homes.share') }}
        </button>
        <NuxtLink
          :to="localePath({ path: '/contacto', query: { casa: house.slug } })"
          class="btn-secondary"
        >
          {{ t('homes.contactCta') }}
        </NuxtLink>
        <a
          v-if="bookingUrl"
          :href="bookingUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-primary"
        >
          {{ t('nav.book') }}
        </a>
        <NuxtLink
          v-else
          :to="localePath({ path: '/contacto', query: { casa: house.slug, reserva: '1' } })"
          class="btn-primary"
        >
          {{ t('homes.seeDates') }}
        </NuxtLink>
      </div>

      <div v-if="bookingUrl" class="mt-8 md:mt-10">
        <RoomRaccoonSlot
          variant="panel"
          :booking-url="bookingUrl"
          :house-name="house.name"
        />
      </div>
    </section>

    <!-- Chips -->
    <section class="page-shell px-5 pt-8 md:px-8">
      <div class="flex flex-wrap gap-2 md:gap-3">
        <div
          v-for="spec in specs"
          :key="spec.label"
          class="rounded-full border border-line bg-paper-elevated px-4 py-2 text-sm"
        >
          <span class="text-mute">{{ spec.label }}</span>
          <span class="ml-2 font-semibold text-ink">{{ spec.value }}</span>
        </div>
      </div>
    </section>

    <section class="section-pad !pt-10">
      <div class="page-shell grid gap-12 lg:grid-cols-[1.35fr_0.75fr] lg:gap-14">
        <div class="space-y-12">
          <div>
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.description') }}
            </h2>
            <p class="mt-4 max-w-2xl text-lg leading-relaxed text-mute">
              {{ displayDescription }}
            </p>
          </div>

          <div v-if="house.apartments.length">
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.apartments') }}
            </h2>
            <p class="mt-2 text-sm text-mute">{{ t('homes.apartmentsSub') }}</p>
            <div class="mt-5 grid gap-4 sm:grid-cols-2">
              <article
                v-for="apt in house.apartments"
                :key="apt.id"
                class="overflow-hidden rounded-2xl border border-line bg-paper-elevated"
              >
                <img
                  v-if="apt.cover_image_url || apt.images[0]"
                  :src="apt.cover_image_url || apt.images[0]?.url"
                  :alt="apt.name"
                  class="aspect-[4/3] w-full object-cover"
                >
                <div class="p-4">
                  <h3 class="font-display text-lg font-semibold text-ink">{{ apt.name }}</h3>
                  <p class="mt-1 text-sm text-mute">
                    {{ t('homes.capacity', { n: apt.capacity }) }}
                    · {{ t('homes.bedrooms', { n: apt.bedrooms }) }}
                    · {{ t('homes.bathrooms', { n: apt.bathrooms }) }}
                  </p>
                  <p v-if="apt.description" class="mt-2 text-sm leading-relaxed text-ink/80">
                    {{ apt.description }}
                  </p>
                  <div v-if="apt.images.length > 1" class="mt-3 flex gap-2 overflow-x-auto">
                    <img
                      v-for="img in apt.images.slice(0, 4)"
                      :key="img.id"
                      :src="img.url"
                      :alt="img.alt"
                      class="h-16 w-20 shrink-0 object-cover"
                    >
                  </div>
                  <a
                    v-if="apt.booking_url"
                    :href="apt.booking_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn-secondary mt-4 inline-flex w-full justify-center text-center"
                  >
                    {{ t('nav.book') }}
                  </a>
                </div>
              </article>
            </div>
          </div>

          <div v-if="house.rooms.length && !isMadridFeria">
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.rooms') }}
            </h2>
            <p class="mt-2 text-sm text-mute">{{ t('homes.roomsSub') }}</p>
            <div class="mt-5 grid gap-4 sm:grid-cols-2">
              <article
                v-for="room in house.rooms"
                :key="room.id"
                class="overflow-hidden rounded-2xl border border-line bg-paper-elevated"
              >
                <img
                  v-if="room.cover_image_url || room.images[0]"
                  :src="room.cover_image_url || room.images[0]?.url"
                  :alt="room.name"
                  class="aspect-[4/3] w-full object-cover"
                >
                <div class="p-4">
                  <h3 class="font-display text-lg font-semibold text-ink">{{ room.name }}</h3>
                  <p class="mt-1 text-sm text-mute">
                    {{ room.room_type_label }} · {{ room.bathroom_label }}
                    · {{ t('homes.capacity', { n: room.capacity }) }}
                  </p>
                  <p v-if="room.description" class="mt-2 text-sm leading-relaxed text-ink/80">
                    {{ room.description }}
                  </p>
                  <div v-if="room.images.length > 1" class="mt-3 flex gap-2 overflow-x-auto">
                    <img
                      v-for="img in room.images.slice(0, 4)"
                      :key="img.id"
                      :src="img.url"
                      :alt="img.alt"
                      class="h-16 w-20 shrink-0 object-cover"
                    >
                  </div>
                  <a
                    v-if="room.booking_url"
                    :href="room.booking_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn-secondary mt-4 inline-flex w-full justify-center text-center"
                  >
                    {{ t('nav.book') }}
                  </a>
                </div>
              </article>
            </div>
          </div>

          <div>
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.features') }}
            </h2>
            <dl class="mt-5 divide-y divide-line border-y border-line">
              <div
                v-for="spec in specs"
                :key="`row-${spec.label}`"
                class="grid grid-cols-[1fr_auto] gap-4 py-3.5 text-sm md:text-base"
              >
                <dt class="text-mute">{{ spec.label }}</dt>
                <dd class="font-semibold text-ink">{{ spec.value }}</dd>
              </div>
              <div class="grid grid-cols-[1fr_auto] gap-4 py-3.5 text-sm md:text-base">
                <dt class="text-mute">{{ t('homes.location') }}</dt>
                <dd class="max-w-[18rem] text-right font-semibold text-ink">{{ house.address }}</dd>
              </div>
            </dl>
          </div>

          <div v-if="house.amenities.length">
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.amenities') }}
            </h2>
            <ul class="mt-5 grid gap-3 sm:grid-cols-2">
              <li
                v-for="item in house.amenities"
                :key="item.key"
                class="flex items-center gap-3 rounded-2xl border border-line bg-paper-elevated px-4 py-3 text-ink"
              >
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-mist" aria-hidden="true">
                  <FeatureIcon :name="item.key" />
                </span>
                {{ item.label }}
              </li>
            </ul>
          </div>

          <div v-if="displayActivities.length || isMadridFeria">
            <h2 class="font-display text-2xl font-bold tracking-tight text-ink">
              {{ t('homes.nearbyServices') }}
            </h2>
            <p class="mt-2 text-sm text-mute">{{ t('homes.nearbyServicesSub') }}</p>

            <div
              v-if="isMadridFeria"
              class="mt-5 rounded-2xl border border-line bg-paper-elevated px-5 py-5"
            >
              <div class="flex items-start gap-3">
                <img
                  src="/brand/metro-madrid.svg"
                  alt="Metro de Madrid"
                  class="h-12 w-12 shrink-0 rounded-xl"
                  width="48"
                  height="48"
                  loading="lazy"
                  decoding="async"
                >
                <div class="min-w-0 flex-1">
                  <h3 class="font-display text-xl font-bold tracking-tight text-ink md:text-2xl">
                    {{ t('homes.feriaMetroTitle') }}
                  </h3>
                  <p class="mt-2 text-base leading-relaxed text-mute md:text-lg">
                    {{ t('homes.feriaMetroStops') }}
                  </p>
                  <div class="mt-4 flex flex-wrap gap-2">
                    <a
                      href="https://www.metromadrid.es/es/linea/linea-4#estacion-419"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-white transition duration-200 hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CF7700]"
                      style="background-color: #CF7700"
                      :aria-label="t('homes.feriaMetroSanLorenzoAria')"
                    >
                      {{ t('homes.feriaMetroSanLorenzo') }}
                    </a>
                    <a
                      href="https://www.metromadrid.es/es/linea/linea-8#estacion-418"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-white transition duration-200 hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EBA6C9]"
                      style="background-color: #EBA6C9"
                      :aria-label="t('homes.feriaMetroMarCristalAria')"
                    >
                      {{ t('homes.feriaMetroMarCristal') }}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <ul v-if="displayActivities.length" class="mt-5 grid gap-3 sm:grid-cols-2">
              <li
                v-for="item in displayActivities"
                :key="`${item.key}-${item.label}`"
                class="flex items-start gap-3 rounded-2xl border border-line bg-paper-elevated px-4 py-4 text-ink"
              >
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-mist">
                  <FeatureIcon :name="item.key" />
                </span>
                <span>
                  <span class="block font-semibold">{{ item.label }}</span>
                  <span v-if="item.detail" class="mt-0.5 block text-sm text-mute">{{ item.detail }}</span>
                </span>
              </li>
            </ul>
          </div>

        </div>

        <aside class="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div class="rounded-[1.75rem] border border-line bg-paper-elevated p-6 md:p-7">
            <p class="eyebrow">{{ house.name }}</p>
            <p class="mt-3 font-display text-3xl font-bold text-ink">{{ house.price_label }}</p>
            <p class="mt-2 text-sm text-mute">
              {{ house.size_m2 ? `${house.size_m2} m²` : '' }}
              <template v-if="house.size_m2"> · </template>
              {{ displayUnitsValue }}
              <template v-if="house.garage"> · {{ t('homes.garageYes') }}</template>
            </p>
            <NuxtLink
              :to="localePath({ path: '/contacto', query: { casa: house.slug } })"
              class="btn-primary mt-7 w-full"
            >
              {{ t('homes.ask') }}
            </NuxtLink>
            <a
              v-if="bookingUrl"
              :href="bookingUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-secondary mt-3 w-full text-center"
            >
              {{ t('nav.book') }}
            </a>
            <NuxtLink
              v-else
              :to="localePath({ path: '/contacto', query: { casa: house.slug, reserva: '1' } })"
              class="btn-secondary mt-3 w-full"
            >
              {{ t('nav.book') }}
            </NuxtLink>
          </div>
          <RoomRaccoonSlot
            variant="sidebar"
            :booking-url="bookingUrl"
            :house-name="house.name"
          />
        </aside>
      </div>
    </section>
  </div>
</template>
