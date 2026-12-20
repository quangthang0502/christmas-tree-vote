'use strict'
// Ten placeholder trees, one per team, shown until the organisers upload a real photo.
const TREE_STYLES = {
  1: { name: 'classic', tiers: 3, leaf: '#2e8b4e', dark: '#1f6b3a', balls: ['#d93a3a', '#f2c230'], star: 'star', starColor: '#f6c537', garland: '#f2c230', bg: ['#eaf6ff', '#f6efdc'] },
  2: { name: 'snowy', tiers: 4, leaf: '#3f7f8c', dark: '#2c5f6b', balls: ['#c9d8e6', '#5aa0d8', '#ffffff'], star: 'flake', starColor: '#9fd3ff', snow: true, bg: ['#dff1ff', '#f2f8ff'] },
  3: { name: 'garland', tiers: 4, leaf: '#1d6b3e', dark: '#134d2c', balls: ['#e03b3b', '#ff7a59'], star: 'star', starColor: '#ffd23f', garland: '#e03b3b', bg: ['#fff0ec', '#f6efdc'] },
  4: { name: 'golden', tiers: 3, leaf: '#3c8a3f', dark: '#2a6a2d', balls: ['#f2b705', '#d99a00', '#fff1b8'], star: 'star', starColor: '#ffcc00', garland: '#f5d76e', tinsel: true, bg: ['#fff7da', '#f6efdc'] },
  5: { name: 'aqua', tiers: 4, leaf: '#1f9c9a', dark: '#137472', balls: ['#ffffff', '#ff8fb1', '#ffe066'], star: 'star', starColor: '#ffffff', garland: '#bff3f0', bg: ['#dcfbf8', '#eef9ff'] },
  6: { name: 'pink', tiers: 3, leaf: '#e27aa6', dark: '#c25887', balls: ['#ffffff', '#ffd6e7', '#a3d8ff'], star: 'heart', starColor: '#ff4f81', garland: '#ffffff', bg: ['#ffeaf3', '#fff6ec'] },
  7: { name: 'lights', tiers: 5, leaf: '#2f7d4a', dark: '#1f5e36', balls: [], lights: ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb'], star: 'star', starColor: '#ffe57f', slim: true, bg: ['#e8f0ff', '#f3ecff'] },
  8: { name: 'frosted', tiers: 4, leaf: '#e9f2f7', dark: '#c7d8e3', balls: ['#d93a3a', '#2f6fd6'], star: 'star', starColor: '#d93a3a', garland: '#d93a3a', snow: true, bg: ['#d9ebf7', '#eef5fb'] },
  9: { name: 'night', tiers: 4, leaf: '#3b3f8f', dark: '#272a6b', balls: ['#ffd740'], lights: ['#fff59d', '#ffe082'], star: 'star', starColor: '#fff176', bg: ['#2b2f63', '#4a4f8f'], night: true },
  10: { name: 'candy', tiers: 3, leaf: '#5a9a3a', dark: '#3f7a26', balls: ['#e53935', '#ffffff'], star: 'star', starColor: '#e53935', candy: true, bg: ['#f1fbe8', '#fff3f0'] },
}

function treeSVG(id) {
  const s = TREE_STYLES[id] || TREE_STYLES[1]
  let seed = id * 9973
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const W = 200, top = 34, bottom = 212, cx = 100
  const span = (bottom - top) / s.tiers
  const maxHalf = s.slim ? 62 : 82
  let out = ''
  const tiers = []
  for (let i = 0; i < s.tiers; i++) {
    const y0 = top + i * span * 0.82
    const y1 = y0 + span * 1.35
    const half = maxHalf * (0.42 + (0.58 * (i + 1)) / s.tiers)
    tiers.push({ y0, y1, half })
  }
  // trunk + pot
  out += `<rect x="${cx - 11}" y="${bottom - 6}" width="22" height="26" rx="3" fill="#7a4a26"/>`
  out += `<path d="M${cx - 26} ${bottom + 16}h52l-6 26h-40z" fill="${s.night ? '#ffd740' : '#c63240'}"/><rect x="${cx - 29}" y="${bottom + 12}" width="58" height="9" rx="3" fill="${s.night ? '#f2b705' : '#a52b24'}"/>`
  // foliage, back to front
  tiers.forEach(({ y0, y1, half }, i) => {
    out += `<path d="M${cx} ${y0} L${cx + half} ${y1} L${cx - half} ${y1} Z" fill="${s.leaf}"/>`
    out += `<path d="M${cx} ${y0} L${cx - half} ${y1} L${cx - half * 0.15} ${y1} Z" fill="${s.dark}" opacity=".55"/>`
    // scalloped hem
    for (let k = 0; k < 5; k++) {
      const x = cx - half + ((k + 0.5) * 2 * half) / 5
      out += `<ellipse cx="${x}" cy="${y1}" rx="${half / 5 + 1}" ry="6" fill="${k < 2 ? s.dark : s.leaf}"/>`
    }
    if (s.snow) out += `<path d="M${cx} ${y0 + 2} L${cx + half * 0.35} ${y0 + (y1 - y0) * 0.35} Q${cx} ${y0 + (y1 - y0) * 0.45} ${cx - half * 0.35} ${y0 + (y1 - y0) * 0.35} Z" fill="#fff" opacity=".95"/>`
    if (s.candy && i > 0) out += `<path d="M${cx - half * 0.75} ${y0 + (y1 - y0) * 0.2} Q${cx} ${y0 + (y1 - y0) * 0.55} ${cx + half * 0.8} ${y0 + (y1 - y0) * 0.15}" stroke="#fff" stroke-width="5" fill="none" stroke-dasharray="7 6" stroke-linecap="round"/>`
  })
  // garland across each tier
  if (s.garland)
    tiers.forEach(({ y0, y1, half }, i) => {
      if (i === 0) return
      const y = y0 + (y1 - y0) * 0.55, h = half * 0.78
      out += `<path d="M${cx - h} ${y - 6} Q${cx} ${y + 14} ${cx + h} ${y - 14}" stroke="${s.garland}" stroke-width="${s.tinsel ? 5 : 3}" fill="none" stroke-linecap="round" ${s.tinsel ? 'stroke-dasharray="2 4"' : ''}/>`
    })
  // ornaments: random points inside the tiers
  const inside = (n, r, fill) => {
    for (let k = 0; k < n; k++) {
      const t = tiers[Math.floor(rnd() * tiers.length)]
      const fy = 0.35 + rnd() * 0.6
      const y = t.y0 + (t.y1 - t.y0) * fy
      const x = cx + (rnd() * 2 - 1) * t.half * fy * 0.85
      const c = fill[Math.floor(rnd() * fill.length)]
      out += r > 3
        ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c}"/><circle cx="${(x - r / 3).toFixed(1)}" cy="${(y - r / 3).toFixed(1)}" r="${r / 3}" fill="#fff" opacity=".7"/>`
        : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r + 3}" fill="${c}" opacity=".3"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${c}"/>`
    }
  }
  if (s.balls.length) inside(s.tiers * 3, 6, s.balls)
  if (s.lights) inside(s.tiers * 6, 2.4, s.lights)
  // topper
  const sy = top - 4
  if (s.star === 'star') {
    const pts = Array.from({ length: 10 }, (_, k) => {
      const a = (Math.PI / 5) * k - Math.PI / 2, r = k % 2 ? 8 : 18
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(sy + r * Math.sin(a)).toFixed(1)}`
    }).join(' ')
    out += `<circle cx="${cx}" cy="${sy}" r="24" fill="${s.starColor}" opacity=".25"/><polygon points="${pts}" fill="${s.starColor}" stroke="#fff" stroke-width="1.5"/>`
  } else if (s.star === 'heart') {
    out += `<path d="M${cx} ${sy + 14} C${cx - 26} ${sy - 2} ${cx - 12} ${sy - 22} ${cx} ${sy - 8} C${cx + 12} ${sy - 22} ${cx + 26} ${sy - 2} ${cx} ${sy + 14}Z" fill="${s.starColor}" stroke="#fff" stroke-width="1.5"/>`
  } else {
    out += `<g stroke="${s.starColor}" stroke-width="3.5" stroke-linecap="round">${[0, 60, 120].map((a) => `<line x1="${cx}" y1="${sy - 17}" x2="${cx}" y2="${sy + 17}" transform="rotate(${a} ${cx} ${sy})"/>`).join('')}</g><circle cx="${cx}" cy="${sy}" r="5" fill="#fff"/>`
  }
  // a few snowflakes / stars in the sky
  let sky = ''
  for (let k = 0; k < 9; k++) {
    const x = rnd() * W, y = rnd() * 250
    sky += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1 + rnd() * 2).toFixed(1)}" fill="${s.night ? '#fff59d' : '#ffffff'}" opacity="${s.night ? 0.9 : 0.85}"/>`
  }
  return `<svg viewBox="0 0 200 260" role="img" aria-label="Cây thông minh họa" style="background:linear-gradient(${s.bg[0]},${s.bg[1]})" preserveAspectRatio="xMidYMid meet"><ellipse cx="100" cy="254" rx="80" ry="9" fill="${s.night ? '#ffffff22' : '#0a4f8c14'}"/>${sky}${out}</svg>`
}
