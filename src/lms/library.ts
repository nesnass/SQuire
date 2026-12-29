import { lmsCommand, lmsQuery } from './client'
import { libraryViewId } from './libraryView'
import { duplicateIndices } from './queue'
import type {
  Album,
  AlbumsResponse,
  Artist,
  ArtistsResponse,
  Favorite,
  FavoritesResponse,
  Genre,
  GenresResponse,
  LetterIndex,
  LibraryTrack,
  Period,
  Playlist,
  PlaylistsResponse,
  PlaylistTracksResponse,
  PlayTarget,
  TitlesResponse,
  YearsResponse,
} from './types'

export interface Page<T> {
  items: T[]
  count: number
  index?: LetterIndex
}

// LMS's own sort names; 'artistalbum' is artist, then album title, and 'popular' is most played
export type AlbumSort = 'new' | 'album' | 'artistalbum' | 'popular' | 'recentlyplayed'

// Sorted by play history: LMS lists only albums that have been played, up to its browse limit, and keeps the history to itself
export const PLAYED_SORTS: readonly AlbumSort[] = ['popular', 'recentlyplayed']

const ALBUM_TAGS = 'tags:ljaSy'
const TRACK_TAGS = 'tags:tdaliJeu'

function filters(params: Record<string, string | number | undefined>): string[] {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}:${v}`)
}

// Narrows a query to the library view chosen on this device
function viewId(everyone?: boolean): string | undefined {
  return everyone ? undefined : (libraryViewId.value ?? undefined)
}

// Contributor roles that can mean "this is their album": an album with no album-artist tag credits its performer
// as ARTIST. Track artists on compilations are ARTIST too, so pair this with `compilation: 0` for albums.
export const ALBUM_ARTIST_ROLES = 'ALBUMARTIST,ARTIST'

let albumArtistRole: Promise<string> | null = null

// Which role lists album artists. A tagged library has ALBUMARTIST, and ARTIST would add everyone on a
// compilation; a library without album-artist tags only has ARTIST to go on.
export function fetchAlbumArtistRole(): Promise<string> {
  albumArtistRole ??= lmsQuery<ArtistsResponse>('', ['artists', 0, 1, 'role_id:ALBUMARTIST'])
    .then((r) => (r.count > 0 ? 'ALBUMARTIST' : ALBUM_ARTIST_ROLES))
    .catch((e: unknown) => {
      albumArtistRole = null
      throw e
    })
  return albumArtistRole
}

export async function fetchArtists(
  start: number,
  n: number,
  opts: { search?: string; withIndex?: boolean; genreId?: string; roleId?: string } = {},
): Promise<Page<Artist>> {
  const res = await lmsQuery<ArtistsResponse>('', [
    'artists',
    start,
    n,
    ...(opts.withIndex ? ['tags:Z'] : []),
    ...filters({ search: opts.search, genre_id: opts.genreId, role_id: opts.roleId, library_id: viewId() }),
  ])
  return { items: res.artists_loop ?? [], count: res.count, index: res.indexList }
}

export async function fetchAlbums(
  start: number,
  n: number,
  opts: {
    sort?: AlbumSort | 'yearalbum' | 'random'
    artistId?: number
    albumId?: number
    search?: string
    withIndex?: boolean
    // A comma-separated list matches any of them
    genreId?: string
    year?: number
    roleId?: string
    compilation?: 0 | 1
    // Looks past the chosen library view
    everyone?: boolean
  } = {},
): Promise<Page<Album>> {
  const res = await lmsQuery<AlbumsResponse>('', [
    'albums',
    start,
    n,
    opts.withIndex ? `${ALBUM_TAGS}Z` : ALBUM_TAGS,
    ...filters({
      sort: opts.sort,
      artist_id: opts.artistId,
      album_id: opts.albumId,
      search: opts.search,
      genre_id: opts.genreId,
      year: opts.year,
      role_id: opts.roleId,
      compilation: opts.compilation,
      // One album is shown whole, wherever it was opened from
      library_id: viewId(opts.everyone || opts.albumId !== undefined),
    }),
  ])
  return { items: res.albums_loop ?? [], count: res.count, index: res.indexList }
}

// More albums than one year, or one filtered grid, is expected to hold
const WHOLE_LIST = 10000

// LMS filters albums by one year only, so a decade is its years fetched whole and merged
export async function fetchDecadeAlbums(
  decade: number,
  opts: { sort: AlbumSort; genreId?: string; compilation?: 1 },
): Promise<Page<Album>> {
  const inDecade = (a: Album) => (a.year ?? 0) >= decade && (a.year ?? 0) < decade + 10
  // Play history can't be merged across years, so the decade is taken from LMS's ordered (and capped) played list
  if (PLAYED_SORTS.includes(opts.sort)) {
    const items = (await fetchAlbums(0, WHOLE_LIST, opts)).items.filter(inDecade)
    return { items, count: items.length }
  }
  const years = (await fetchYears()).filter((y) => y >= decade && y < decade + 10)
  const pages = await Promise.all(
    years.map((year) => fetchAlbums(0, WHOLE_LIST, { ...opts, year })),
  )
  const items = sortAlbums(pages.flatMap((p) => p.items), opts.sort)
  return { items, count: items.length }
}

// What the album grid is narrowed to; each part left out matches everything
export interface AlbumFilter {
  // A comma-separated list matches any of them
  genreId?: string
  period: Period | null
  compilations: boolean
}

// The tracks behind an album grid as one playlistcontrol target. playlistcontrol matches a year on tracks
// rather than albums and has no compilation filter, so those play the grid's albums by id
export async function libraryTarget(f: AlbumFilter): Promise<PlayTarget | null> {
  const view = viewId()
  const inView = view ? { library_id: view } : {}
  if (f.period || f.compilations) {
    const opts = { sort: 'album' as const, genreId: f.genreId, compilation: f.compilations ? (1 as const) : undefined }
    const page = f.period?.decade
      ? await fetchDecadeAlbums(f.period.value, opts)
      : await fetchAlbums(0, WHOLE_LIST, { ...opts, year: f.period?.value })
    if (!page.items.length) return null
    return { album_id: page.items.map((a) => a.id).join(','), ...(f.genreId ? { genre_id: f.genreId } : {}), ...inView }
  }
  // Every genre stands in for the whole library
  const genreId = f.genreId ?? (await fetchGenres()).map((g) => g.id).join(',')
  return genreId ? { genre_id: genreId, ...inView } : null
}

// "Recently added" has no timestamp to merge on, so the newest years come first instead.
// Play history isn't sent at all, so played sorts keep the order given
export function sortAlbums(albums: Album[], sort: AlbumSort): Album[] {
  if (PLAYED_SORTS.includes(sort)) return albums
  const by = (a: string | undefined, b: string | undefined) => (a ?? '').localeCompare(b ?? '', undefined, { sensitivity: 'base' })
  return [...albums].sort((a, b) => {
    if (sort === 'album') return by(a.album, b.album)
    if (sort === 'artistalbum') return by(a.artist, b.artist) || by(a.album, b.album)
    return (b.year ?? 0) - (a.year ?? 0)
  })
}

export async function fetchTracks(
  start: number,
  n: number,
  opts: { albumId?: number; artistId?: number; search?: string; sort?: 'albumtrack'; everyone?: boolean },
): Promise<Page<LibraryTrack>> {
  const res = await lmsQuery<TitlesResponse>('', [
    'titles',
    start,
    n,
    TRACK_TAGS,
    ...filters({
      album_id: opts.albumId,
      artist_id: opts.artistId,
      search: opts.search,
      sort: opts.albumId ? 'tracknum' : opts.sort,
      library_id: viewId(opts.everyone || opts.albumId !== undefined),
    }),
  ])
  return { items: res.titles_loop ?? [], count: res.count }
}

// Small enough (a few hundred at most) to fetch whole and filter in the client
export async function fetchGenres(): Promise<Genre[]> {
  const res = await lmsQuery<GenresResponse>('', ['genres', 0, 1000, ...filters({ library_id: viewId() })])
  return res.genres_loop ?? []
}

export async function fetchYears(): Promise<number[]> {
  const res = await lmsQuery<YearsResponse>('', ['years', 0, 1000, ...filters({ library_id: viewId() })])
  return (res.years_loop ?? []).map((y) => y.year).filter((y) => y > 0)
}

// Every artist with the given roles, in one request; used where the server can't filter for us
export async function fetchAllArtists(roleId: string): Promise<Artist[]> {
  // textkey is each name's index letter, for the letter rail
  const res = await lmsQuery<ArtistsResponse>('', ['artists', 0, 20000, `role_id:${roleId}`, 'tags:s', ...filters({ library_id: viewId() })])
  return res.artists_loop ?? []
}

export async function canRandomPlay(): Promise<boolean> {
  const res = await lmsQuery<{ _can?: number }>('', ['can', 'randomplay', '?'])
  return res._can === 1
}

export async function fetchPlaylists(start: number, n: number): Promise<Page<Playlist>> {
  const res = await lmsQuery<PlaylistsResponse>('', ['playlists', start, n, 'tags:u'])
  return { items: res.playlists_loop ?? [], count: res.count }
}

export async function fetchPlaylistTracks(start: number, n: number, playlistId: number): Promise<Page<LibraryTrack>> {
  const res = await lmsQuery<PlaylistTracksResponse>('', [
    'playlists',
    'tracks',
    start,
    n,
    `playlist_id:${playlistId}`,
    TRACK_TAGS,
  ])
  return { items: res.playlisttracks_loop ?? [], count: res.count }
}

// folderId lists a favourites folder; omitted lists the top level
export async function fetchFavorites(start: number, n: number, folderId?: string): Promise<Page<Favorite>> {
  const res = await lmsQuery<FavoritesResponse>('', [
    'favorites',
    'items',
    start,
    n,
    'want_url:1',
    ...filters({ item_id: folderId }),
  ])
  return { items: res.loop_loop ?? [], count: res.count }
}

export async function createPlaylist(name: string): Promise<number> {
  const res = await lmsQuery<{ playlist_id?: number; overwritten_playlist_id?: number }>('', [
    'playlists',
    'new',
    `name:${name}`,
  ])
  const id = res.playlist_id ?? res.overwritten_playlist_id
  if (id === undefined) throw new Error(`LMS didn't create playlist ${name}`)
  return id
}

async function playlistCount(playlistId: number): Promise<number> {
  return (await fetchPlaylistTracks(0, 0, playlistId)).count
}

// Positions of the songs that already appear earlier in the playlist
export async function findPlaylistDuplicates(playlistId: number): Promise<number[]> {
  const { items } = await fetchPlaylistTracks(0, await playlistCount(playlistId), playlistId)
  return duplicateIndices(items.map((t) => t.id))
}

// One command per song, in order, so the playlist keeps the order they were given in.
// LMS skips songs already in the playlist, so the count is compared to report what was added
export async function addToPlaylist(playlistId: number, urls: string[]): Promise<number> {
  const before = await playlistCount(playlistId)
  for (const url of urls) {
    await lmsCommand('', ['playlists', 'edit', `playlist_id:${playlistId}`, 'cmd:add', `url:${url}`])
  }
  return (await playlistCount(playlistId)) - before
}

export function removeFromPlaylist(playlistId: number, index: number): Promise<void> {
  return lmsCommand('', ['playlists', 'edit', `playlist_id:${playlistId}`, 'cmd:delete', `index:${index}`])
}

export function movePlaylistTrack(playlistId: number, from: number, to: number): Promise<void> {
  return lmsCommand('', ['playlists', 'edit', `playlist_id:${playlistId}`, 'cmd:move', `index:${from}`, `toindex:${to}`])
}

export function deletePlaylist(playlistId: number): Promise<void> {
  return lmsCommand('', ['playlists', 'delete', `playlist_id:${playlistId}`])
}

// LMS renames over an existing playlist of that name, so a dry run checks first. Returns false if the name is taken
export async function renamePlaylist(playlistId: number, name: string): Promise<boolean> {
  const check = await lmsQuery<{ overwritten_playlist_id?: number }>('', [
    'playlists',
    'rename',
    `playlist_id:${playlistId}`,
    `newname:${name}`,
    'dry_run:1',
  ])
  if (check.overwritten_playlist_id !== undefined && check.overwritten_playlist_id !== playlistId) return false
  await lmsCommand('', ['playlists', 'rename', `playlist_id:${playlistId}`, `newname:${name}`])
  return true
}

export async function saveQueueAsPlaylist(playerId: string, name: string): Promise<number | undefined> {
  const res = await lmsQuery<{ __playlist_id?: number }>(playerId, ['playlist', 'save', name, 'silent:1'])
  return res.__playlist_id
}
