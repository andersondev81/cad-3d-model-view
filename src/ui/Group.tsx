import InfoTip from "./InfoTip.tsx"

type Props = {
  title: string
  open: boolean
  onToggle: () => void
  info?: React.ReactNode

  tourId?: string
  children: React.ReactNode
}

export default function Group({ title, open, onToggle, info, tourId, children }: Props) {
  return (
    <section className={open ? "group open" : "group"} data-tour={tourId}>
      <div
        className="group-head"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            onToggle()
          }
        }}
      >
        <span className="group-title">
          <h2>{title}</h2>
          {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
        </span>
        <span className="chevron" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </div>
      {open && <div className="group-body">{children}</div>}
    </section>
  )
}
