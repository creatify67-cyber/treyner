import { Suspense } from 'react'
import { AppNav } from '@/components/app-nav'
import { CurrentAppNav } from '@/components/current-app-nav'

export default function AppLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <>
      {/* Room for the navigation bar, so it never covers the end of a page. */}
      <div className="pb-20">{children}</div>
      {/* The address is known only per request, so the bar first shows without a current page. */}
      <Suspense fallback={<AppNav pathname={null} />}>
        <CurrentAppNav />
      </Suspense>
    </>
  )
}
