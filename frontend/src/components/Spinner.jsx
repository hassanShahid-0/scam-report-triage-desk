export default function Spinner({ label = 'Loading…', fullPage = false, small = false }) {
  const spinner = (
    <div className={`d-flex align-items-center gap-2 text-muted-strong ${fullPage ? '' : 'py-4 justify-content-center'}`} role="status">
      <span className={`spinner-border ${small ? 'spinner-border-sm' : ''}`} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
  if (!fullPage) return spinner;
  return <div className="d-grid min-vh-100" style={{ placeItems: 'center' }}>{spinner}</div>;
}
