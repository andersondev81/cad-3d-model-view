export type ReviewStatus = "approved" | "changes"

export type ReviewDraft = {
  model: string
  part: string
  status: ReviewStatus
  note: string
}

export type Review = ReviewDraft & { id: string; createdAt: string }

export interface ReviewBackend {
  readonly label: string
  readonly simulated: boolean
  submit(draft: ReviewDraft): Promise<Review>
  list(model: string): Promise<Review[]>
}

const STORE_KEY = "preview-lab:reviews"
const MOCK_DELAY_MS = 650

function readStore(): Review[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Review[]
  } catch {
    return []
  }
}

function writeStore(reviews: Review[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(reviews))
  } catch {
    return
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const mockBackend: ReviewBackend = {
  label: "Simulated (stored in this browser)",
  simulated: true,
  async submit(draft) {
    await wait(MOCK_DELAY_MS)
    validate(draft)
    const review: Review = {
      ...draft,
      note: draft.note.trim(),
      id: `rev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    }
    writeStore([...readStore(), review])
    return review
  },
  async list(model) {
    await wait(MOCK_DELAY_MS / 3)
    return readStore().filter((r) => r.model === model)
  },
}

export function httpBackend(baseUrl: string): ReviewBackend {
  const root = baseUrl.replace(/\/+$/, "")
  const call = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(root + path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    })
    if (!response.ok) {
      const text = await response.text().catch(() => "")
      throw new Error(`HTTP ${response.status}${text ? ` — ${text.slice(0, 160)}` : ""}`)
    }
    return (await response.json()) as T
  }
  return {
    label: root,
    simulated: false,
    async submit(draft) {
      validate(draft)
      return call<Review>("/reviews", { method: "POST", body: JSON.stringify({ ...draft, note: draft.note.trim() }) })
    },
    list(model) {
      return call<Review[]>(`/reviews?model=${encodeURIComponent(model)}`)
    },
  }
}

export function validate(draft: ReviewDraft) {
  if (draft.status === "changes" && !draft.note.trim()) {
    throw new Error("Describe the change you want for this part.")
  }
  if (draft.note.length > 1000) throw new Error("Keep the note under 1000 characters.")
}

const apiUrl = import.meta.env.VITE_REVIEW_API_URL as string | undefined

export const reviewBackend: ReviewBackend = apiUrl ? httpBackend(apiUrl) : mockBackend
