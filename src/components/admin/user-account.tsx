'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { SelectField } from '@/components/select-field'
import { SureButton } from '@/components/sure-button'
import { Button } from '@/components/ui/button'
import type { AppRole } from '@/lib/auth/current-user'
import type { SaveProblem } from '@/lib/exercises/types'
import { setDisabled, setRole } from '@/lib/users/actions'
import { roles } from '@/lib/users/types'

type Props = { id: string; role: AppRole; disabled: boolean }

/** Role and access of somebody else's account. */
export function UserAccount({ id, role, disabled }: Props) {
  const t = useTranslations('Users')
  const admin = useTranslations('Admin')
  const names = useTranslations('Role')
  const problem = useTranslations('SaveProblem')
  const [chosen, setChosen] = useState<AppRole>(role)
  const [outcome, setOutcome] = useState<'saved' | SaveProblem | null>(null)
  const [pending, start] = useTransition()

  const run = (change: () => ReturnType<typeof setRole>) =>
    start(async () => {
      const result = await change().catch(() => ({ ok: false, reason: 'invalid' }) as const)
      start(() => setOutcome(result.ok ? 'saved' : result.reason))
    })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <SelectField
            testId="user-role"
            label={t('role')}
            value={chosen}
            options={roles.map((value) => ({ value, label: names(value) }))}
            onChange={(value) => {
              setChosen(value as AppRole)
              setOutcome(null)
            }}
          />
        </div>
        <SureButton
          label={t('changeRole')}
          sure={t('changeSure')}
          keep={t('cancel')}
          disabled={pending || chosen === role}
          onSure={() => run(() => setRole(id, chosen, role))}
        />
      </div>
      <p className="text-sm text-muted-foreground">{t('roleNote')}</p>
      <div className="flex flex-col items-start gap-2">
        {disabled ? (
          <Button type="button" variant="outline" className="h-11 px-4 text-base" disabled={pending} onClick={() => run(() => setDisabled(id, false))}>
            {t('enable')}
          </Button>
        ) : (
          <SureButton
            label={t('disable')}
            sure={t('disableSure')}
            keep={t('cancel')}
            disabled={pending}
            onSure={() => run(() => setDisabled(id, true))}
          />
        )}
        <p className="text-sm text-muted-foreground">{t('disableNote')}</p>
      </div>
      <p
        role={outcome && outcome !== 'saved' ? 'alert' : 'status'}
        data-testid="user-message"
        className={outcome && outcome !== 'saved' ? 'text-destructive' : 'min-h-6 text-muted-foreground'}
      >
        {outcome === 'saved' ? admin('saved') : outcome && problem(outcome)}
      </p>
    </div>
  )
}
