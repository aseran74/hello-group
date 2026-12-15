import { getDb } from './db'

type CatalogOpts = {
  publishedOnly?: boolean
  id?: string
  slug?: string
}

function nestImages<T extends { sort_order?: number }>(rows: T[]) {
  return rows.slice().sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
}

export async function fetchHousesCatalog(opts: CatalogOpts = {}) {
  const sql = getDb()
  const publishedOnly = opts.publishedOnly ?? false

  const houses = opts.id
    ? await sql`select * from houses where id = ${opts.id} limit 1`
    : opts.slug
      ? await sql`select * from houses where slug = ${opts.slug} limit 1`
      : publishedOnly
        ? await sql`select * from houses where published = true order by sort_order asc`
        : await sql`select * from houses order by sort_order asc`

  if (!houses.length) return []

  const ids = houses.map((h: { id: string }) => h.id)

  const [houseImages, rooms, apartments] = await Promise.all([
    sql`select * from house_images where house_id = any(${ids}) order by sort_order asc`,
    sql`select * from rooms where house_id = any(${ids}) order by sort_order asc`,
    sql`select * from apartments where house_id = any(${ids}) order by sort_order asc`,
  ])

  const roomIds = rooms.map((r: { id: string }) => r.id)
  const apartmentIds = apartments.map((a: { id: string }) => a.id)

  const [roomImages, apartmentImages] = await Promise.all([
    roomIds.length
      ? sql`select * from room_images where room_id = any(${roomIds}) order by sort_order asc`
      : Promise.resolve([]),
    apartmentIds.length
      ? sql`select * from apartment_images where apartment_id = any(${apartmentIds}) order by sort_order asc`
      : Promise.resolve([]),
  ])

  const roomImagesByRoom = groupBy(roomImages as { room_id: string }[], 'room_id')
  const apartmentImagesByApt = groupBy(apartmentImages as { apartment_id: string }[], 'apartment_id')
  const houseImagesByHouse = groupBy(houseImages as { house_id: string }[], 'house_id')
  const roomsByHouse = groupBy(rooms as { house_id: string }[], 'house_id')
  const apartmentsByHouse = groupBy(apartments as { house_id: string }[], 'house_id')

  return houses.map((house: { id: string }) => {
    const houseRooms = (roomsByHouse[house.id] || []).map((room: { id: string }) => ({
      ...room,
      room_images: nestImages(roomImagesByRoom[room.id] || []),
    }))
    const houseApartments = (apartmentsByHouse[house.id] || []).map((apt: { id: string }) => ({
      ...apt,
      apartment_images: nestImages(apartmentImagesByApt[apt.id] || []),
    }))
    return {
      ...house,
      house_images: nestImages(houseImagesByHouse[house.id] || []),
      rooms: houseRooms,
      apartments: houseApartments,
    }
  })
}

export async function fetchFaqsCatalog(opts: { publishedOnly?: boolean; id?: string } = {}) {
  const sql = getDb()
  if (opts.id) {
    return await sql`select * from faqs where id = ${opts.id} limit 1`
  }
  if (opts.publishedOnly) {
    return await sql`select * from faqs where published = true order by sort_order asc`
  }
  return await sql`select * from faqs order by sort_order asc`
}

function groupBy<T extends Record<string, unknown>>(rows: T[], key: keyof T & string) {
  const map: Record<string, T[]> = {}
  for (const row of rows) {
    const k = String(row[key])
    if (!map[k]) map[k] = []
    map[k].push(row)
  }
  return map
}
