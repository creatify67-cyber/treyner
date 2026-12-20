'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'
import { frameOpacities, loopAt } from '@/lib/exercises/loop'
import type { Tempo } from '@/lib/exercises/types'

type Props = { frames: string[]; tempo: Tempo; alt: string }

/** Plays an exercise by cross-fading its pictures. People who prefer less motion see the effort position. */
export function FrameLoop({ frames, tempo, alt }: Props) {
  const layers = useRef<(HTMLDivElement | null)[]>([])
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
    const started = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      show(loopAt(Math.max(0, now - started) / 1000, { down, hold, up }).progress)
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [count, down, hold, up])

  return (
    <div role="img" aria-label={alt} className="relative aspect-square w-full overflow-hidden rounded-xl bg-muted">
      {frames.map((src, index) => (
        <div
          key={src}
          ref={(layer) => {
            layers.current[index] = layer
          }}
          className="absolute inset-0"
          style={{ opacity: index === 0 ? 1 : 0 }}
        >
          <Image src={src} alt="" fill unoptimized className="object-contain" />
        </div>
      ))}
    </div>
  )
}
