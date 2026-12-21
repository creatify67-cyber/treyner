import { AuthForm } from '@/components/auth/auth-form'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Account.resetTitle')

export default function ForgotPasswordPage() {
  return <AuthForm kind="forgot" />
}
