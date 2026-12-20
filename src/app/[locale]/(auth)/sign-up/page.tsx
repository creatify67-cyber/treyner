import { AuthForm } from '@/components/auth/auth-form'

export default function SignUpPage() {
  return <AuthForm kind="sign-up" google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === 'true'} />
}
