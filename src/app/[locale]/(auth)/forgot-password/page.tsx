import { ResetForm } from '@/components/auth/reset-form'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Account.resetTitle')

export default function ForgotPasswordPage() {
  return <ResetForm />
}
