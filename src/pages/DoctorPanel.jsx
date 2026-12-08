/**
 * Doctor-only panel lazy-loaded via React.lazy and Suspense.
 */
function DoctorPanel() {
  return (
    <section className="page-container">
      <div className="eyebrow-bar">
        <span className="eyebrow-label">Doctor Workspace • Role-Protected Route</span>
        <span className="eyebrow-note">Focused care delivery.</span>
      </div>

      <header className="page-header">
        <h1 className="page-title">
          Doctor <span className="page-title-accent">Panel</span>
        </h1>
        <p className="page-subtitle">
          Dedicated workspace for managing today&apos;s consultation flow.
        </p>
      </header>

      <div className="card">
        <h2 className="card-title">Appointment Status Updates</h2>
        <p className="muted-text">
          Placeholder section for managing patient consultations and updating
          appointment statuses (checked-in, in-consultation, completed).
        </p>
      </div>
    </section>
  );
}

export default DoctorPanel;
