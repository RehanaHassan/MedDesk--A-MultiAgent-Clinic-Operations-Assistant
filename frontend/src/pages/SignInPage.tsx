import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth'

import { useAuth } from '@/auth/AuthProvider'
import { AuthField, AuthLayout, FormError, GoogleIcon } from '@/components/AuthLayout'
import { BackendStatus } from '@/components/BackendStatus'
import { Button } from '@/components/ui/button'
import { auth, authErrorMessage } from '@/lib/firebase'

export function SignInPage() {
  const { state } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const notice = state.status === 'signedOut' ? state.notice : state.status === 'error' ? state.message : undefined

  // On success the AuthProvider loads /me and PublicOnly routes to the Role's home.
  const run = async (signIn: () => Promise<unknown>) => {
    if (!auth) return
    setError(null)
    setBusy(true)
    try {
      await signIn()
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void run(() => signInWithEmailAndPassword(auth!, email.trim(), password))
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="For patients, doctors, receptionists and admins."
      message="Good to see you again."
    >
      <BackendStatus />
      <FormError message={error ?? notice} />
      <form className="space-y-4" onSubmit={onSubmit}>
        <AuthField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aside={
            <Link to="/forgot-password" state={{ email }} className="text-sm text-primary underline-offset-4 hover:underline">
              Forgot password?
            </Link>
          }
        />
        <Button type="submit" className="w-full" disabled={busy}>
          Sign in
        </Button>
      </form>

      <Button
        variant="outline"
       
        className="w-full"
        disabled={busy}
        onClick={() => void run(() => signInWithPopup(auth!, new GoogleAuthProvider()))}
      >
        <GoogleIcon /> Sign in with Google
      </Button>

      <p className="text-[0.9375rem] text-muted-foreground">
        New patient?{' '}
        <Link to="/sign-up" className="font-medium text-primary underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
