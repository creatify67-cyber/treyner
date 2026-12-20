import { AuthForm } from '@/components/auth/auth-form'

export default function SignInPage() {
  return <AuthForm kind="sign-in" google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === 'true'} />
}
