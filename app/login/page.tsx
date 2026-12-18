import { Suspense } from 'react';
import { login, signup } from './actions';

export const metadata = { title: 'Log in' };

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="container">
      <div className="card-narrow">
        <h2>Log in or join</h2>
        <p className="muted">One account for free tracks and memberships.</p>
        <Suspense fallback={null}>
          <Notice searchParams={searchParams} />
        </Suspense>
        <form>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
          <button formAction={login}>Log in</button>
          <button formAction={signup}>Create account</button>
        </form>
      </div>
    </main>
  );
}

async function Notice({ searchParams }: { searchParams: PageProps<'/login'>['searchParams'] }) {
  const params = await searchParams;
  if (params.check) return <p className="notice">Check your email to confirm your account, then log in.</p>;
  if (params.error) return <p className="notice error">That didn&apos;t work. Check your email and password and try again.</p>;
  return null;
}
