import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import html from '../index.html?raw'

const site = 'https://fuel-included.proto-jp.workers.dev/'
const head = html.split('</head>')[0].replace(/<!--[\s\S]*?-->/g, '')
const tags = Array.from(head.matchAll(/<(meta|link)\s+([^>]+)>/g), ([, tag, attrs]) => {
  const fields: Record<string, string> = { tag }
  for (const [, key, value] of attrs.matchAll(/(\w+)="([^"]*)"/g)) fields[key] = value
  return fields
})

function meta(key: string): string {
  const matches = tags.filter(t => t.tag === 'meta' && (t.name === key || t.property === key))
  expect(matches, key).toHaveLength(1)
  const field = key.startsWith('og:') ? 'property' : 'name'
  expect(matches[0][field]).toBe(key)
  expect(matches[0].content).toMatch(/\S/)
  return matches[0].content
}

it('publishes one static canonical URL and consistent Open Graph and X cards', () => {
  expect(tags.filter(t => t.tag === 'link' && t.rel === 'canonical').map(t => t.href)).toEqual([site])
  expect(meta('og:url')).toBe(site)
  expect(meta('og:type')).toBe('website')
  expect(meta('og:locale')).toBe('ja_JP')
  expect(meta('twitter:card')).toBe('summary_large_image')
  for (const key of ['og:site_name', 'og:title', 'twitter:title']) {
    expect(meta(key)).toBe('FUEL included')
  }
  const description = meta('description')
  expect(meta('og:description')).toBe(description)
  expect(meta('twitter:description')).toBe(description)
  expect(meta('og:image:alt')).toContain('バイク')
})

it('links a versioned JPEG with matching dimensions without loading it at startup', () => {
  const image = new URL(meta('og:image'))
  expect(image.href).toBe(site + image.pathname.slice(1))
  expect(image.pathname).toMatch(/^\/ogp-v[1-9]\d*\.jpg$/)
  expect(meta('twitter:image')).toBe(image.href)
  expect(meta('og:image:type')).toBe('image/jpeg')
  expect(html.replace(/<meta\s+[^>]+>/g, '')).not.toContain(image.pathname.slice(1))

  const jpeg = readFileSync('public' + image.pathname)
  expect(jpeg.readUInt16BE(0)).toBe(0xffd8)
  expect(jpeg.readUInt16BE(jpeg.length - 2)).toBe(0xffd9)
  // Skip length-prefixed JPEG segments until the baseline or progressive frame header.
  let pos = 2
  while (![0xffc0, 0xffc2].includes(jpeg.readUInt16BE(pos))) {
    expect(jpeg[pos]).toBe(0xff)
    expect(jpeg[pos + 1]).not.toBe(0xda)
    pos += 2 + jpeg.readUInt16BE(pos + 2)
  }
  const width = jpeg.readUInt16BE(pos + 7)
  const height = jpeg.readUInt16BE(pos + 5)
  expect([width, height]).toEqual([1200, 630])
  expect(meta('og:image:width')).toBe(String(width))
  expect(meta('og:image:height')).toBe(String(height))
})
