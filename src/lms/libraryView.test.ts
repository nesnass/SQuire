import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbums, fetchGenres, fetchPlaylists, fetchTracks, libraryTarget } from './library'
import { chooseLibraryView, libraryViewId, libraryViewName, loadLibraryViews } from './libraryView'

const sent: unknown[][] = []
let views: { id: string; name: string }[] = []
vi.mock('./client', () => ({
  lmsCommand: async () => undefined,
  lmsQuery: async (_player: string, command: unknown[]) => {
    sent.push(command)
    if (command[0] === 'libraries') return views.length ? { folder_loop: views } : {}
    if (command[0] === 'genres') return { genres_loop: [{ id: 1, genre: 'Jazz' }, { id: 2, genre: 'Folk' }] }
    return { count: 0 }
  },
}))

beforeEach(() => {
  sent.length = 0
  views = [{ id: 'b', name: 'Sam' }, { id: 'a', name: 'Ada' }]
  chooseLibraryView(null)
})

it('narrows browsing to the chosen view', async () => {
  chooseLibraryView('a')
  await fetchAlbums(0, 10)
  await fetchTracks(0, 10, { search: 'x' })
  await fetchGenres()
  expect(sent.every((c) => c.includes('library_id:a'))).toBe(true)
})

it('leaves one album whole, playlists alone, and everything alone with no view', async () => {
  await fetchAlbums(0, 10)
  chooseLibraryView('a')
  await fetchAlbums(0, 1, { albumId: 3 })
  await fetchTracks(0, 10, { albumId: 3 })
  await fetchPlaylists(0, 10)
  await fetchAlbums(0, 10, { everyone: true })
  expect(sent.flat().filter((p) => String(p).startsWith('library_id'))).toEqual([])
})

it('plays only the view when the whole library is played', async () => {
  chooseLibraryView('a')
  expect(await libraryTarget({ period: null, compilations: false })).toEqual({ genre_id: '1,2', library_id: 'a' })
})

it('lists views by name and forgets one LMS no longer has', async () => {
  chooseLibraryView('a')
  await loadLibraryViews()
  expect(libraryViewName.value).toBe('Ada')
  views = [{ id: 'b', name: 'Sam' }]
  await loadLibraryViews()
  expect(libraryViewId.value).toBeNull()
})
