import { AuthForm } from '@/components/auth/auth-form'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Account.signIn')

export default function SignInPage() {
  return <AuthForm kind="sign-in" google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === 'true'} />
}
