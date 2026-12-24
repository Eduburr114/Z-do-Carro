'use client'

import { useState } from 'react'
import { ItemPlayer } from '@/components/item-player'
import type { PublicItem } from '@/lib/engine/types'

export function Preview({ item }: { item: PublicItem }) {
  const [n, setN] = useState(0)
  return <ItemPlayer key={n} item={item} submitLabel="Reiniciar" onAnswer={() => setN(n + 1)} />
}
