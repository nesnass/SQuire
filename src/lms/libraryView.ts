import { computed, ref } from 'vue'
import { lmsQuery } from './client'

// LMS's library views ("virtual libraries"): named parts of the collection, such as one person's albums.
// The choice is kept per device, so each phone can open on its owner's music
export interface LibraryView {
  id: string
  name: string
}

const KEY = 'squire.libraryView'

function readSaved(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export const libraryViews = ref<LibraryView[]>([])
// Null is the whole collection
export const libraryViewId = ref<string | null>(readSaved())
export const libraryViewName = computed(() => libraryViews.value.find((v) => v.id === libraryViewId.value)?.name ?? null)

export function chooseLibraryView(id: string | null) {
  libraryViewId.value = id
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable (private mode); the choice lasts until the page closes
  }
}

export async function loadLibraryViews(): Promise<void> {
  const res = await lmsQuery<{ folder_loop?: LibraryView[] }>('', ['libraries'])
  libraryViews.value = [...(res.folder_loop ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  // A view deleted in LMS would otherwise leave this device stuck on it, with no way to switch
  if (libraryViewId.value && !libraryViews.value.some((v) => v.id === libraryViewId.value)) chooseLibraryView(null)
}
