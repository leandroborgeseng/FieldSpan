import Link from 'next/link';

export default function OfflinePage(){
  return (
    <main className="offline-shell">
      <header className="offline-top">
        <strong>FieldSpan</strong>
        <span className="conn-chip offline">Offline</span>
      </header>
      <section className="offline-body">
        <h1>You are offline</h1>
        <p>FieldSpan will reconnect when your signal returns. Open Timesheets or Safety to review items saved on this device, or continue from a page you already visited.</p>
        <nav className="offline-links" aria-label="Offline shortcuts">
          <Link href="/timesheets">Timesheets</Link>
          <Link href="/timesheets/new">New timesheet</Link>
          <Link href="/safety">Safety / JHA</Link>
          <Link href="/safety/new">New JHA</Link>
          <Link href="/tasks">Tasks</Link>
          <Link href="/more">More · sync queue</Link>
        </nav>
      </section>
      <nav className="mobile-bottom offline-bottom" aria-label="Primary">
        <Link href="/">Today</Link>
        <Link href="/timesheets">Time</Link>
        <Link href="/tasks">Tasks</Link>
        <Link href="/safety">Safety</Link>
        <Link href="/more">More</Link>
      </nav>
    </main>
  );
}
