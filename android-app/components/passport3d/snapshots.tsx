// Renders the card faces once (hidden), turns them into PNG files in the app cache, and hands the file
// URIs to the 3D card. One front, plus one back per stamp count so the stamp animation can swap them.
import React, { useEffect, useRef, useState } from 'react'
import { Image, PixelRatio, View } from 'react-native'
import * as FS from 'expo-file-system/legacy'
import { BackFace, FrontFace, H, W } from './faces'
import type { CardFacts, Earned } from './earned'

export interface FaceFiles {
  key: string
  front: string
  backs: string[]
  pic: 'ok' | 'broken' | 'none'
}

const DIR = `${FS.cacheDirectory}passport3d/`
let gen = 0

function snap(ref: any): Promise<string> {
  return new Promise((res, rej) => {
    try {
      ref.toDataURL((b64: string) => (b64 ? res(b64) : rej(new Error('empty'))))
    } catch (e) {
      rej(e)
    }
  })
}
const frames = (n: number) => new Promise<void>((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) })

export function FaceSnapshots({ d, accent, earned, onReady, onFail }: { d: CardFacts; accent: string; earned: Earned[]; onReady: (f: FaceFiles) => void; onFail: () => void }) {
  const key = JSON.stringify([d, accent, earned.map((e) => e.id)])
  const [pic, setPic] = useState<'loading' | 'ok' | 'broken' | 'none'>(d.picture ? 'loading' : 'none')
  const front = useRef<any>(null)
  const backs = useRef<any[]>([])
  const done = useRef<string | null>(null)
  const size = { w: W / PixelRatio.get(), h: H / PixelRatio.get() }
  const stamps = Math.min(4, earned.length)

  useEffect(() => {
    setPic(d.picture ? 'loading' : 'none')
    done.current = null
  }, [d.picture])

  useEffect(() => {
    if (pic !== 'loading') return
    // A link that can't be fetched or isn't an image fails fast; a slow one gives up after 8 s.
    if (d.picture) Image.getSize(d.picture, () => {}, () => setPic('broken'))
    const t = setTimeout(() => setPic('broken'), 8000)
    return () => clearTimeout(t)
  }, [pic])

  useEffect(() => {
    if (pic === 'loading' || done.current === key) return
    let cancelled = false
    ;(async () => {
      try {
        await frames(3)
        const g = ++gen
        await FS.deleteAsync(DIR, { idempotent: true }).catch(() => {})
        await FS.makeDirectoryAsync(DIR, { intermediates: true })
        const write = async (ref: any, name: string) => {
          const b64 = await snap(ref)
          const uri = `${DIR}${g}-${name}.png`
          await FS.writeAsStringAsync(uri, b64, { encoding: FS.EncodingType.Base64 })
          return uri
        }
        const f = await write(front.current, 'front')
        const b: string[] = []
        for (let i = 0; i <= stamps; i++) b.push(await write(backs.current[i], `back-${i}`))
        if (cancelled) return
        done.current = key
        onReady({ key, front: f, backs: b, pic: pic === 'ok' ? 'ok' : pic === 'broken' ? 'broken' : 'none' })
      } catch {
        if (!cancelled) onFail()
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pic])

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, opacity: 0, width: size.w, height: size.h, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: 'absolute' }} collapsable={false}>
        <FrontFace d={d} accent={accent} size={size} svgRef={front} picUri={pic === 'broken' ? null : d.picture} onPicLoad={() => setPic((p) => (p === 'loading' ? 'ok' : p))} />
      </View>
      {Array.from({ length: stamps + 1 }).map((_, i) => (
        <View key={i} style={{ position: 'absolute' }} collapsable={false}>
          <BackFace d={d} accent={accent} size={size} earned={earned} shown={i} svgRef={(r: any) => { backs.current[i] = r }} />
        </View>
      ))}
    </View>
  )
}
