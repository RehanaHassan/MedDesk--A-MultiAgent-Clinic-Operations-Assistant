import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { GoogleAuthProvider, createUserWithEmailAndPassword, signInWithPopup } from 'firebase/auth'

import { AuthField, AuthLayout, FormError, GoogleIcon } from '@/components/AuthLayout'
import { Button } from '@/components/ui/button'
import { auth, authErrorMessage } from '@/lib/firebase'

/**
 * Self-sign-up always makes a Patient: the AuthProvider calls POST /auth/register,
 * which ignores any Role. Staff accounts are created by an Admin.
 */
export function SignUpPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (signUp: () => Promise<unknown>) => {
    if (!auth) return
    setError(null)
    setBusy(true)
    try {
      await signUp()
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    void run(() => createUserWithEmailAndPassword(auth!, email.trim(), password))
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="For patients of the clinic. You'll complete your profile next."
      evening
      message="New here? Come on in."
    >
      <FormError message={error} />
      <form className="space-y-4" onSubmit={onSubmit}>
        <AuthField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthField
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <AuthField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <Button type="submit" className="w-full" disabled={busy}>
          Create account
        </Button>
      </form>

      <Button
        variant="outline"
       
        className="w-full"
        disabled={busy}
        onClick={() => void run(() => signInWithPopup(auth!, new GoogleAuthProvider()))}
      >
        <GoogleIcon /> Sign up with Google
      </Button>

      <p className="text-[0.9375rem] text-muted-foreground">
        Already have an account?{' '}
        <Link to="/sign-in" className="font-medium text-primary underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
