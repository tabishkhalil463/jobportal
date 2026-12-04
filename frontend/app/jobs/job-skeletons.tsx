export default function JobSkeletons({ list = false }: { list?: boolean }) {
  return <div role="status" aria-live="polite" className="job-loading-state">
    <span className="sr-only">Loading job results…</span>
    <div className={`job-grid directory-job-grid ${list ? "directory-list" : ""}`} aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => <div className="job-skeleton job-card-surface" key={index}>
        <div className="skeleton-company"><span className="skeleton-avatar skeleton-fill"/><span className="skeleton-line skeleton-fill"/></div>
        <span className="skeleton-line skeleton-title skeleton-fill"/>
        <span className="skeleton-line skeleton-fill"/>
        <div className="skeleton-tags">{[0,1,2].map(n => <span className="skeleton-fill" key={n}/>)}</div>
        <span className="skeleton-line skeleton-wide skeleton-fill"/><span className="skeleton-line skeleton-wide skeleton-fill"/>
        <span className="skeleton-line skeleton-fill"/>
        <div className="job-card-bottom"><span className="skeleton-line skeleton-fill"/><span className="skeleton-button skeleton-fill"/></div>
      </div>)}
    </div>
  </div>;
}
