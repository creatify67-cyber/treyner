import { AuthForm } from '@/components/auth/auth-form'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Account.signUp')

export default function SignUpPage() {
  return <AuthForm kind="sign-up" google={process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === 'true'} />
}
