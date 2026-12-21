'use server'

import { isId } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { finish, isStaff, no } from '@/lib/exercises/staff-save'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseNewPlan, parsePlan, parsePlanDays, parsePlanText } from './admin-parse'

export async function createPlan(input: unknown): Promise<{ ok: true; id: string } | { ok: false; reason: SaveProblem }> {
  const plan = parseNewPlan(input)
  if (!plan) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('plans').insert(plan).select('id').single()
  if (error) return no(saveProblem(error))
  return { ok: true, id: data.id }
}

export async function savePlan(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const plan = parsePlan(input)
  if (!plan || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const { id, ...values } = plan
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('plans')
    .update(values)
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

export async function savePlanDays(planId: string, input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const days = parsePlanDays(input)
  if (!isId(planId) || !days || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('replace_plan_days', { plan: planId, expected: expectedUpdatedAt, days })
  return finish(typeof data === 'string' ? { updated_at: data } : null, error)
}

export async function savePlanText(input: unknown, expectedUpdatedAt: string | null): Promise<SaveResult> {
  const text = parsePlanText(input)
  if (!text || (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== 'string')) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const values = { title: text.title, description: text.description, review_status: text.reviewed ? 'reviewed' : 'draft' }
  const table = (await createServerSupabase()).from('plan_translations')
  const { data, error } = expectedUpdatedAt
    ? await table
        .update(values)
        .eq('plan_id', text.planId)
        .eq('language', text.language)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at')
        .maybeSingle()
    : await table
        .insert({ ...values, plan_id: text.planId, language: text.language })
        .select('updated_at')
        .maybeSingle()
  return finish(data, error)
}

export async function setPlanPublished(id: string, published: boolean): Promise<SaveResult> {
  if (!isId(id) || typeof published !== 'boolean') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('plans')
    .update({ status: published ? 'published' : 'draft' })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}
