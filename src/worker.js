import { DurableObject } from 'cloudflare:workers'
import { TEAMS, MEMBERS } from './teams.js'

const MEMBER = new Map(MEMBERS.map((m) => [m.id, m]))
const TEAM = new Map(TEAMS.map((t) => [t.id, t]))
const MAX_PHOTO = 1_500_000 // bytes; a Durable Object value can hold up to 2 MB

class Safe extends Error {}
const check = (ok, msg) => {
  if (!ok) throw new Safe(msg)
}
const sha = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
const sameSecret = async (a, b) => typeof a === 'string' && typeof b === 'string' && (await sha(a)) === (await sha(b))

// One Durable Object holds the whole contest. Its methods run one at a time,
// so "has this person voted yet?" and "save the vote" cannot interleave.
//   settings        { open, revealed }
//   vote:<member>   { team, device, at }
//   device:<hash>   member id that voted from this device
//   photo:<team>    { type, bytes }   photos  { <team>: version }
export class VoteStore extends DurableObject {
  async settings() {
    return (await this.ctx.storage.get('settings')) ?? { open: true, revealed: false }
  }
  async votes() {
    const map = await this.ctx.storage.list({ prefix: 'vote:' })
    return [...map].map(([k, v]) => ({ member: Number(k.slice(5)), ...v }))
  }
  tally(votes) {
    const count = Object.fromEntries(TEAMS.map((t) => [t.id, 0]))
    for (const v of votes) count[v.team]++
    return count
  }

  async run(x, adminPassword) {
    try {
      return { result: await this.action(x ?? {}, adminPassword) }
    } catch (e) {
      // RPC drops custom error classes, so report the error as data instead.
      return { error: e instanceof Safe ? e.message : 'error', safe: e instanceof Safe, detail: String(e?.stack ?? e) }
    }
  }

  async action(x, adminPassword) {
    const s = this.ctx.storage
    const settings = await this.settings()
    const photos = (await s.get('photos')) ?? {}

    if (x.action === 'status') {
      const votes = await this.votes()
      let device = null
      if (typeof x.key === 'string' && /^[a-f0-9]{32}$/.test(x.key)) {
        const id = await s.get('device:' + (await sha(x.key)))
        const v = id && (await s.get('vote:' + id))
        if (v) device = { member: id, team: v.team }
      }
      return {
        ...settings,
        photos,
        voted: votes.length,
        total: MEMBERS.length,
        device,
        counts: settings.revealed ? this.tally(votes) : null,
      }
    }

    if (x.action === 'vote') {
      check(settings.open, 'Cổng bình chọn đang đóng.')
      check(typeof x.key === 'string' && /^[a-f0-9]{32}$/.test(x.key), 'Phiên không hợp lệ. Tải lại trang.')
      const me = MEMBER.get(x.member)
      check(me, 'Hãy chọn tên của bạn trong danh sách.')
      check(TEAM.has(x.team), 'Hãy chọn một cây thông.')
      check(x.team !== me.team, 'Bạn không thể bình chọn cho đội của mình.')
      const device = await sha(x.key)
      check(!(await s.get('device:' + device)), 'Thiết bị này đã bình chọn rồi.')
      check(!(await s.get('vote:' + me.id)), `${me.name} đã bình chọn rồi. Nếu không phải bạn, hãy báo Ban tổ chức.`)
      await s.put({ ['vote:' + me.id]: { team: x.team, device, at: Date.now() }, ['device:' + device]: me.id })
      return { member: me.id, team: x.team }
    }

    // Everything below is for the organisers.
    check(adminPassword, 'Chưa cài mật khẩu quản trị (ADMIN_PASSWORD).')
    check(await sameSecret(adminPassword, x.password), 'Sai mật khẩu quản trị.')

    if (x.action === 'settings') {
      const next = { ...settings }
      if (typeof x.open === 'boolean') next.open = x.open
      if (typeof x.revealed === 'boolean') next.revealed = x.revealed
      await s.put('settings', next)
    }
    if (x.action === 'unvote') {
      const v = await s.get('vote:' + x.member)
      check(v, 'Người này chưa bình chọn.')
      await s.delete(['vote:' + x.member, 'device:' + v.device])
    }
    if (x.action === 'photo') {
      check(TEAM.has(x.team), 'Đội không hợp lệ.')
      if (x.data === null) {
        await s.delete('photo:' + x.team)
        delete photos[x.team]
      } else {
        const m = typeof x.data === 'string' && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(x.data)
        check(m, 'Ảnh không hợp lệ.')
        const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))
        check(bytes.length <= MAX_PHOTO, 'Ảnh quá lớn (tối đa 1,5 MB).')
        await s.put('photo:' + x.team, { type: m[1], bytes })
        photos[x.team] = Date.now()
      }
      await s.put('photos', photos)
    }
    check(['admin', 'settings', 'unvote', 'photo'].includes(x.action), 'Yêu cầu không hợp lệ.')

    const votes = await this.votes()
    return {
      ...(await this.settings()),
      photos,
      counts: this.tally(votes),
      votes: votes.sort((a, b) => b.at - a.at).map(({ member, team, at }) => ({ member, team, at })),
    }
  }

  async photo(team) {
    return (await this.ctx.storage.get('photo:' + team)) ?? null
  }
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const store = env.VOTES.get(env.VOTES.idFromName('contest'))

    if (url.pathname === '/api/teams') return json({ teams: TEAMS, members: MEMBERS })

    const photo = /^\/api\/photo\/(\d+)$/.exec(url.pathname)
    if (photo && request.method === 'GET') {
      const p = await store.photo(Number(photo[1]))
      if (!p) return new Response('Not found', { status: 404 })
      return new Response(p.bytes, {
        headers: { 'content-type': p.type, 'cache-control': 'public, max-age=31536000, immutable' },
      })
    }

    if (url.pathname !== '/api/vote') return json({ error: 'Not found' }, 404)
    if (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json'))
      return json({}, 405)
    let body
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Yêu cầu không hợp lệ.' }, 400)
    }
    try {
      const out = await store.run(body, env.ADMIN_PASSWORD)
      if (!out.error) return json(out.result)
      if (out.safe) return json({ error: out.error }, 400)
      console.error('vote error:', out.detail)
    } catch (e) {
      console.error('durable object error:', e)
    }
    return json({ error: 'Chưa kết nối được dữ liệu. Vui lòng thử lại.' }, 503)
  },
}
