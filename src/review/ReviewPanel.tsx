import { useEffect, useMemo, useState } from "react"
import { reviewBackend, type Review, type ReviewBackend, type ReviewStatus } from "./reviewApi.ts"
import { useDragWindow } from "../ui/useDragWindow.ts"

type Props = {
  model: string
  part: string
  label: string
  onClose: () => void
  backend?: ReviewBackend

  embedded?: boolean
}

type SendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; review: Review }
  | { kind: "error"; message: string }

const STATUS_TEXT: Record<ReviewStatus, string> = {
  approved: "Approved",
  changes: "Changes requested",
}

export default function ReviewPanel({
  model,
  part,
  label,
  onClose,
  backend = reviewBackend,
  embedded = false,
}: Props) {
  const drag = useDragWindow()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [status, setStatus] = useState<ReviewStatus>("approved")
  const [note, setNote] = useState("")
  const [send, setSend] = useState<SendState>({ kind: "idle" })
  const [open, setOpen] = useState(true)

  useEffect(() => {
    let live = true
    backend
      .list(model)
      .then((all) => live && setReviews(all))
      .catch((e: unknown) => live && setLoadError(e instanceof Error ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [backend, model])

  useEffect(() => {
    setStatus("approved")
    setNote("")
    setSend({ kind: "idle" })
  }, [part])

  const history = useMemo(
    () => reviews.filter((r) => r.part === part).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reviews, part]
  )
  const latest = history[0]

  const needsNote = status === "changes" && !note.trim()
  const busy = send.kind === "sending"

  const submit = async () => {
    if (needsNote || busy) return
    setSend({ kind: "sending" })
    try {
      const review = await backend.submit({ model, part, status, note })
      setReviews((all) => [...all, review])
      setSend({ kind: "sent", review })
      setNote("")
    } catch (e) {
      setSend({ kind: "error", message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <section
      ref={embedded ? undefined : drag.ref}
      className={[
        "review",
        embedded && "embedded",
        !embedded && !open && "minimised",
        !embedded && drag.detached && "detached",
      ]
        .filter(Boolean)
        .join(" ")}
      style={embedded ? undefined : drag.style}
      aria-label={`Review: ${label}`}
    >
      {embedded ? (
        <header className="review-head">
          <span className="review-kicker">Part review</span>
          <button className="review-close" title="Close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
      ) : (
        <header className="info-bar review-bar" title="Drag to move · double-click to dock" {...drag.handlers}>
          <span className="info-title">Part review</span>
          <div className="lights">
            <button
              className="light green"
              title="Open"
              aria-label="Open"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOpen(true)}
            />
            <button
              className="light amber"
              title="Minimise"
              aria-label="Minimise"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOpen(false)}
            />
            <button
              className="light red"
              title="Close (Esc)"
              aria-label="Close"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
            />
          </div>
        </header>
      )}

      <h3 className="review-part">{label}</h3>

      {latest && (
        <p className={`review-latest ${latest.status}`}>
          <span className="review-dot" aria-hidden />
          {STATUS_TEXT[latest.status]} · {when(latest.createdAt)}
        </p>
      )}

      <div className="review-choice" role="radiogroup" aria-label="Verdict">
        {(["approved", "changes"] as const).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={status === s}
            className={status === s ? `active ${s}` : s}
            onClick={() => setStatus(s)}
          >
            {s === "approved" ? "Approve" : "Request changes"}
          </button>
        ))}
      </div>

      <label className="review-note">
        <span>{status === "changes" ? "What should change?" : "Comment (optional)"}</span>
        <textarea
          value={note}
          maxLength={1000}
          rows={3}
          placeholder={status === "changes" ? "e.g. a darker red on the bodywork" : "e.g. perfect as it is"}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit()
          }}
        />
      </label>

      <button className="review-send" disabled={needsNote || busy} onClick={() => void submit()}>
        {busy ? "Sending…" : status === "approved" ? "Send approval" : "Send change request"}
      </button>

      <p className="review-status" role="status" aria-live="polite">
        {send.kind === "sent" &&
          `Sent${backend.simulated ? " (simulated)" : ""} · reference ${send.review.id}`}
        {send.kind === "error" && <span className="review-error">Not sent: {send.message}</span>}
        {loadError && <span className="review-error">History unavailable: {loadError}</span>}
      </p>

      {history.length > 0 && (
        <ol className="review-history" aria-label="History">
          {history.map((r) => (
            <li key={r.id} className={r.status}>
              <span className="review-dot" aria-hidden />
              <span className="review-h-text">
                <strong>{STATUS_TEXT[r.status]}</strong> · {when(r.createdAt)}
                {r.note && <em>{r.note}</em>}
              </span>
            </li>
          ))}
        </ol>
      )}

      <footer className="review-foot">
        {backend.simulated ? (
          <>
            <strong>Demo mode:</strong> sending is simulated and kept in this browser. The component
            is ready for a backend: set <code>VITE_REVIEW_API_URL</code>.
          </>
        ) : (
          <>Sending to {backend.label}</>
        )}
      </footer>
    </section>
  )
}

function when(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}
