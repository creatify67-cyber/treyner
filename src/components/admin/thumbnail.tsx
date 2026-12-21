import Image from 'next/image'
import { artUrl } from '@/lib/exercises/art'
import type { ExerciseSource } from '@/lib/exercises/types'

type Props = { source: ExerciseSource | null; frames: string[] }

/** The effort position, which says more about an exercise than the start. */
export function Thumbnail({ source, frames }: Props) {
  const frame = frames.at(-1)
  return (
    <span className="relative block size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
      {source && frame && (
        <Image
          src={artUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', source, frame)}
          alt=""
          fill
          unoptimized
          className="object-cover"
        />
      )}
    </span>
  )
}
