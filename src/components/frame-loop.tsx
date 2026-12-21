'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'
import { frameOpacities, loopAt, UNSEEN } from '@/lib/exercises/loop'
import type { Tempo } from '@/lib/exercises/types'

type Props = {
  frames: string[]
  tempo: Tempo
  alt: string
  /** Holds the current position. */
  paused?: boolean
  /** Seconds into the movement to begin at, so the figure matches a clock that started earlier. */
  startAt?: number
}

/** Plays an exercise by cross-fading its pictures. People who prefer less motion see the effort position. */
export function FrameLoop({ frames, tempo, alt, paused = false, startAt = 0 }: Props) {
  const layers = useRef<(HTMLDivElement | null)[]>([])
  const position = useRef(startAt)
  const { down, hold, up } = tempo
  const count = frames.length

  useEffect(() => {
    const show = (progress: number) =>
      frameOpacities(progress, count).forEach((opacity, index) => {
        const layer = layers.current[index]
        if (layer) layer.style.opacity = String(opacity)
      })
    if (count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(1)
      return
    }
    show(loopAt(position.current, { down, hold, up }).progress)
    if (paused) return
    const begun = performance.now() - position.current * 1000
    let request = requestAnimationFrame(function tick(now) {
      position.current = Math.max(0, now - begun) / 1000
      show(loopAt(position.current, { down, hold, up }).progress)
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [count, down, hold, up, paused])

  return (
    <div role="img" aria-label={alt} className="relative aspect-square w-full overflow-hidden rounded-xl bg-muted">
      {frames.map((src, index) => (
        <div
          key={src}
          ref={(layer) => {
            layers.current[index] = layer
          }}
          className="absolute inset-0"
          style={{ opacity: index === 0 ? 1 : UNSEEN }}
        >
          <Image src={src} alt="" fill unoptimized className="object-contain" />
        </div>
      ))}
    </div>
  )
}
