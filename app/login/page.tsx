import { login, signup } from './actions'

export default function LoginPage() {
  return (
    <form className="flex flex-col gap-3 max-w-sm mx-auto mt-20">
      <input name="email" type="email" placeholder="Email" required className="border p-2 rounded" />
      <input name="password" type="password" placeholder="Password" required className="border p-2 rounded" />
      <button formAction={login} className="bg-black text-white p-2 rounded">Log in</button>
      <button formAction={signup} className="border p-2 rounded">Sign up</button>
    </form>
  )
}
