import { AuthForm } from '@/components/auth/auth-form'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Account.newPassword')

export default function NewPasswordPage() {
  return <AuthForm kind="new-password" />
}
