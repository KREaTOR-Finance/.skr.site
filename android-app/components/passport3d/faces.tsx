// The Passport card faces, drawn as SVG at the web canvas size (1024 x 640) and ported line by line
// from the web's passport.js (drawFront / drawBack / cardBase / chromeText) plus the stamp ink from the
// passport preview. They become three.js textures for the 3D card, and are shown as flat images if 3D
// isn't available.
import React from 'react'
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, LinearGradient, Path, RadialGradient, Rect, Stop, Text } from 'react-native-svg'
import { F } from '@/lib/theme'
import { grouped } from '@/lib/format'
import type { CardFacts, Earned } from './earned'

export const W = 1024
export const H = 640
const raven = require('@/assets/images/raven-s.jpg')

const short = (a: string) => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a)
const fmt = (n: number, d = 0) => grouped(Number(n || 0), d)
export function localChainDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Rough advance widths so layout matches the canvas without measureText. textLength clamps overflow.
const est = { display: 0.95, sans: 0.55, mono: 0.6 }

function CardBase({ accent, id }: { accent: string; id: string }) {
  const waves: string[] = []
  for (let k = 0; k < 26; k++) {
    let d = ''
    for (let x = 0; x <= W; x += 8) {
      const y = H * 0.5 + Math.sin(x / 90 + k * 0.35) * (70 + k * 6) + Math.cos(x / 37 + k) * 10
      d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`
    }
    waves.push(d)
  }
  return (
    <>
      <Defs>
        <ClipPath id={`${id}clip`}>
          <Rect x={0} y={0} width={W} height={H} rx={44} ry={44} />
        </ClipPath>
        <LinearGradient id={`${id}bg`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor="#1a1d1c" />
          <Stop offset={0.55} stopColor="#0d0f0f" />
          <Stop offset={1} stopColor="#050606" />
        </LinearGradient>
        <RadialGradient id={`${id}glow`} cx={140} cy={60} r={620} fx={140} fy={60} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor={accent} stopOpacity={0.333} />
          <Stop offset={0.016} stopColor={accent} stopOpacity={0.333} />
          <Stop offset={1} stopColor="#000000" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <G clipPath={`url(#${id}clip)`}>
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}bg)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}glow)`} />
        {waves.map((d, i) => (
          <Path key={i} d={d} stroke={accent} strokeOpacity={0.11} strokeWidth={1.4} fill="none" />
        ))}
      </G>
      <Rect x={16} y={16} width={W - 32} height={H - 32} rx={34} ry={34} stroke={accent} strokeOpacity={0.733} strokeWidth={2.5} fill="none" />
    </>
  )
}

function ChromeText({ id, txt, x, y, size, align = 'left', maxW }: { id: string; txt: string; x: number; y: number; size: number; align?: 'left' | 'right' | 'center'; maxW?: number }) {
  // Widths are estimated (no text measuring in SVG here); with maxW the text is pinned to that width so it can't overflow.
  let w = txt.length * size * est.display
  const clamp = maxW ? Math.min(w, maxW) : undefined
  if (clamp) w = clamp
  const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
  const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle'
  const common = { fontFamily: F.display, fontSize: size, letterSpacing: -size * 0.02, textAnchor: anchor as any, alignmentBaseline: 'middle' as any, ...(clamp ? { textLength: clamp, lengthAdjust: 'spacingAndGlyphs' as any } : {}) }
  const layers = []
  for (let i = 7; i >= 1; i--) {
    layers.push(<Text key={i} x={x + i * 0.9} y={y + i * 0.9} fill={`rgb(0,${Math.round(150 - i * 13)},${Math.round(125 - i * 11)})`} {...common}>{txt}</Text>)
  }
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}chrome`} x1={x0} y1={y - size * 0.5} x2={x0 + w * 0.35} y2={y + size * 0.55} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor="#fbfbfb" />
          <Stop offset={0.3} stopColor="#bdbfc0" />
          <Stop offset={0.5} stopColor="#6d7170" />
          <Stop offset={0.7} stopColor="#e9ebeb" />
          <Stop offset={1} stopColor="#9aa0a0" />
        </LinearGradient>
      </Defs>
      {layers}
      <Text x={x} y={y} fill={`url(#${id}chrome)`} {...common}>{txt}</Text>
    </>
  )
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
  return `M${p(a0)} A${r} ${r} 0 0 1 ${p(a1)}`
}

export function FrontFace({ d, accent, picUri, onPicLoad, svgRef, size }: { d: CardFacts; accent: string; picUri?: string | null; onPicLoad?: () => void; svgRef?: any; size: { w: number; h: number } }) {
  const id = 'f'
  const title = d.name || short(d.address)
  const fs = Math.max(24, Math.min(66, Math.floor(614 / Math.max(1, title.length * est.display))))
  const chips = [d.sgt && 'SGT HOLDER', d.name ? '.SKR HOLDER' : d.liquid + d.staked > 0 && 'SKR HOLDER', d.staked > 0 && 'SKR STAKER'].filter(Boolean) as string[]
  let cx = 352
  const chipEls = chips.slice(0, 3).map((c) => {
    const w = c.length * 18 * est.sans + 30
    const el = (
      <G key={c}>
        <Rect x={cx} y={446} width={w} height={40} rx={20} ry={20} fill="#ffffff" fillOpacity={0.07} stroke={accent} strokeOpacity={0.533} strokeWidth={2} />
        <Text x={cx + 15} y={467} fill="#e8e8e8" fontFamily={F.sansBold} fontSize={18} alignmentBaseline="middle">{c}</Text>
      </G>
    )
    cx += w + 10
    return el
  })
  return (
    <Svg ref={svgRef} width={size.w} height={size.h} viewBox={`0 0 ${W} ${H}`}>
      <CardBase accent={accent} id={id} />
      <SvgImage x={46} y={40} width={64} height={64} href={raven} />
      <ChromeText id={`${id}t1`} txt="SKR PASSPORT" x={122} y={70} size={30} />
      <Text x={124} y={100} fill="#9a9a9a" fontFamily={F.mono} fontSize={17}>SKR.SITE · SEEKER PASSPORT</Text>
      <Defs>
        <RadialGradient id={`${id}halo`} cx={190} cy={370} r={160} gradientUnits="userSpaceOnUse">
          <Stop offset={0.7} stopColor={accent} stopOpacity={0.6} />
          <Stop offset={1} stopColor={accent} stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={`${id}pic`}>
          <Circle cx={190} cy={370} r={114} />
        </ClipPath>
      </Defs>
      <Circle cx={190} cy={370} r={160} fill={`url(#${id}halo)`} />
      <Circle cx={190} cy={370} r={124} fill={accent} />
      <G clipPath={`url(#${id}pic)`}>
        <Rect x={76} y={256} width={228} height={228} fill="#0a0a0a" />
        {picUri ? (
          <SvgImage x={76} y={256} width={228} height={228} href={{ uri: picUri }} preserveAspectRatio="xMidYMid slice" onLoad={onPicLoad} />
        ) : (
          <SvgImage x={62} y={242} width={256} height={256} href={raven} />
        )}
      </G>
      <ChromeText id={`${id}t2`} txt={title} x={350} y={330} size={fs} maxW={W - 350 - 60} />
      <Text x={352} y={396} fill="#b9b9b9" fontFamily={F.mono} fontSize={26}>{short(d.address)}</Text>
      {chipEls}
      <Text x={54} y={592} fill="#7d7d7d" fontFamily={F.mono} fontSize={19}>{`READ FROM SOLANA · ${localChainDate()}`}</Text>
      {[1, 2, 3].map((k) => (
        <Path key={k} d={arc(W - 80, H - 80, k * 12, -0.9, 0.9)} stroke={accent} strokeOpacity={0.6} strokeWidth={3} fill="none" />
      ))}
    </Svg>
  )
}

function StampInk({ x, y, r, e }: { x: number; y: number; r: number; e: Earned }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${(e.rot * 180) / Math.PI})`} opacity={0.88}>
      <Circle cx={0} cy={0} r={r} stroke={e.ink} strokeWidth={5} fill="none" />
      <Circle cx={0} cy={0} r={r - 10} stroke={e.ink} strokeWidth={2} fill="none" />
      <Text x={0} y={-r * 0.2} fill={e.ink} fontFamily={F.display} fontSize={r * 0.26} textAnchor="middle" alignmentBaseline="middle">{e.stamp[0].toUpperCase()}</Text>
      <Text x={0} y={r * 0.12} fill={e.ink} fontFamily={F.display} fontSize={r * 0.26} textAnchor="middle" alignmentBaseline="middle">{e.stamp[1].toUpperCase()}</Text>
      <Text x={0} y={r * 0.45} fill={e.ink} fontFamily={F.mono} fontSize={r * 0.16} textAnchor="middle" alignmentBaseline="middle">ON-CHAIN</Text>
    </G>
  )
}

// Where each stamp lands on the back face, in texture pixels (also used by the 3D stamp animation).
export const STAMP_R = 52
export const stampSpot = (i: number) => ({ x: 110 + i * 132, y: 446 })

export function BackFace({ d, accent, earned, shown, svgRef, size }: { d: CardFacts; accent: string; earned: Earned[]; shown: number; svgRef?: any; size: { w: number; h: number } }) {
  const id = 'b'
  const rows: [string, string][] = [['SKR liquid', fmt(d.liquid, 2)], ['SKR staked', fmt(d.staked, 2)], ['Staking yield', fmt(d.yieldEarned, 2)], ['SOL', d.sol]]
  const nm = (d.name || 'YOU.SKR').toUpperCase().replace(/[^A-Z0-9]/g, '<')
  const ad = (d.address || '').toUpperCase().slice(0, 12) || '000000000000'
  const stamps = earned.slice(0, 4)
  return (
    <Svg ref={svgRef} width={size.w} height={size.h} viewBox={`0 0 ${W} ${H}`}>
      <CardBase accent={accent} id={id} />
      <Rect x={18} y={40} width={W - 36} height={86} fill="#ffffff" fillOpacity={0.05} />
      <Text x={50} y={84} fill="#e8e8e8" fontFamily={F.display} fontSize={34} alignmentBaseline="middle">PASSPORT</Text>
      <Text x={292} y={86} fill="#9a9a9a" fontFamily={F.mono} fontSize={17} alignmentBaseline="middle">ISSUER SKR.SITE</Text>
      <Text x={W - 50} y={84} fill={accent} fontFamily={F.sansBold} fontSize={26} textAnchor="end" alignmentBaseline="middle">{d.name || short(d.address)}</Text>
      {rows.map(([k, v], i) => {
        const col = i % 2
        const row = Math.floor(i / 2)
        const x = 50 + col * 470
        const y = 190 + row * 120
        return (
          <G key={k}>
            <Text x={x} y={y} fill="#9a9a9a" fontFamily={F.sansBold} fontSize={20} alignmentBaseline="middle">{k.toUpperCase()}</Text>
            <Text x={x} y={y + 50} fill="#f0f0f0" fontFamily={F.monoBold} fontSize={44} alignmentBaseline="middle">{v}</Text>
          </G>
        )
      })}
      {stamps.length ? (
        <>
          {stamps.map((e, i) => {
            const p = stampSpot(i)
            return i < shown ? (
              <StampInk key={e.id} x={p.x} y={p.y} r={STAMP_R} e={e} />
            ) : (
              <Circle key={e.id} cx={p.x} cy={p.y} r={STAMP_R} stroke="#ffffff" strokeOpacity={0.16} strokeWidth={2} strokeDasharray="6 8" fill="none" />
            )
          })}
          <Text x={668} y={430} fill="#bdbdbd" fontFamily={F.sansBold} fontSize={20} alignmentBaseline="middle">{`STAMPS ${Math.min(shown, stamps.length)} · TROPHIES ${earned.length}`}</Text>
          <Text x={668} y={464} fill="#8f8f8f" fontFamily={F.sansMed} fontSize={17} alignmentBaseline="middle">Earned only · read from Solana</Text>
        </>
      ) : (
        <>
          {[0, 1, 2, 3, 4].map((i) => (
            <Rect key={i} x={50 + i * 86} y={424} width={70} height={50} rx={12} ry={12} stroke="#ffffff" strokeOpacity={0.16} strokeWidth={2} fill="none" />
          ))}
          <Text x={50} y={498} fill="#bdbdbd" fontFamily={F.sansBold} fontSize={18} alignmentBaseline="middle">Trophies are earned only · none yet</Text>
        </>
      )}
      <Rect x={18} y={520} width={W - 36} height={92} fill="#ffffff" fillOpacity={0.04} />
      <Text x={46} y={552} fill="#8f8f8f" fontFamily={F.mono} fontSize={25} alignmentBaseline="middle">{('P<SKR<' + nm + '<'.repeat(44)).slice(0, 44)}</Text>
      <Text x={46} y={588} fill="#8f8f8f" fontFamily={F.mono} fontSize={25} alignmentBaseline="middle">{(ad + '<<SKR<<ON<CHAIN' + '<'.repeat(44)).slice(0, 44)}</Text>
    </Svg>
  )
}
