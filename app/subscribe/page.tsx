import Link from 'next/link';

export const metadata = { title: 'Subscribe' };

// Logged-out visitors are sent to /login before they reach this page.
// When Stripe is added, the button below will open Stripe Checkout.
export default function SubscribePage() {
  return (
    <main className="container">
      <div className="card-narrow">
        <h2>Become a member</h2>
        <p className="muted">
          Get every track, including exclusive remixes and early releases.
        </p>
        <p className="muted">Memberships open soon. You&apos;re logged in, so you&apos;re all set when they do.</p>
        <Link href="/" className="btn btn-secondary">Back to music</Link>
      </div>
    </main>
  );
}
