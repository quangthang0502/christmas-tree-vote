'use strict'
const $ = (s, el = document) => el.querySelector(s)
const app = $('#app'), notice = $('#notice')
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim()
const say = (msg = '') => (notice.textContent = msg)

// A random key per device: the server remembers which name voted from it.
let key = localStorage.getItem('caythong-key')
if (!/^[a-f0-9]{32}$/.test(key || '')) {
  key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  localStorage.setItem('caythong-key', key)
}

async function api(body) {
  const r = await fetch('/api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(data.error || 'Có lỗi xảy ra. Vui lòng thử lại.')
  return data
}

let TEAMS = [], MEMBERS = [], byMember = new Map(), byTeam = new Map()
let status = null, me = null, pick = null, rosterVersion = null

function setRoster(teams, members, version) {
  TEAMS = teams
  byTeam = new Map(TEAMS.map((t) => [t.id, t]))
  MEMBERS = members.map((m) => ({ ...m, f: fold(m.name) }))
  byMember = new Map(MEMBERS.map((m) => [m.id, m]))
  rosterVersion = version
}
async function loadRoster() {
  const r = await fetch('/api/teams')
  if (!r.ok) throw Error('Chưa tải được danh sách. Tải lại trang.')
  const d = await r.json()
  setRoster(d.teams, d.members, d.version)
}

const photoUrl = (id, photos) => (photos?.[id] ? `/api/photo/${id}?v=${photos[id]}` : null)
const pic = (t, photos) => {
  const url = photoUrl(t.id, photos)
  return url ? `<img src="${url}" alt="Cây thông của ${esc(t.name)}" loading="lazy">` : treeSVG(t.id)
}

function zoom(t) {
  const url = photoUrl(t.id, status.photos)
  if (!url) return
  const d = $('#zoom')
  $('img', d).src = url
  $('img', d).alt = 'Cây thông của ' + t.name
  $('p', d).textContent = `${t.name} · ${t.groups.join(', ')}`
  d.showModal()
}

/* ---------- voter page ---------- */

function results() {
  const total = Object.values(status.counts).reduce((a, b) => a + b, 0) || 1
  const max = Math.max(1, ...Object.values(status.counts))
  const rows = [...TEAMS].sort((a, b) => status.counts[b.id] - status.counts[a.id])
  let place = 0, last = null
  return `<h2>🏆 Kết quả bình chọn</h2><p>${status.voted}/${status.total} người đã bình chọn.</p><ol class="rank">${rows
    .map((t, i) => {
      const n = status.counts[t.id]
      if (n !== last) (place = i + 1), (last = n)
      const url = photoUrl(t.id, status.photos)
      return `<li><span class="no">${n && place <= 3 ? ['🥇', '🥈', '🥉'][place - 1] : place}</span>${
        url ? `<img class="thumb" src="${url}" alt="">` : `<span class="thumb">${treeSVG(t.id)}</span>`
      }<div><b>${esc(t.name)}</b> <small>${esc(t.groups.join(', '))}</small><div class="bar"><i style="width:${(n / max) * 100}%"></i></div></div><b class="n">${n}<small style="font:12px system-ui;color:#5a7a99"> phiếu · ${Math.round((n / total) * 100)}%</small></b></li>`
    })
    .join('')}</ol>`
}

function voter() {
  say()
  const mine = status.device
  if (status.revealed) {
    app.innerHTML = results() + (mine ? `<p class="progress">Bạn (${esc(byMember.get(mine.member).name)}) đã bình chọn cho ${esc(byTeam.get(mine.team).name)}.</p>` : '')
    return
  }
  if (mine) {
    const t = byTeam.get(mine.team)
    app.innerHTML = `<div class="done"><div class="big">🎁</div><h2>Cảm ơn ${esc(byMember.get(mine.member).name)}!</h2>
      <p>Bạn đã bình chọn cho <b>${esc(t.name)}</b> (${esc(t.groups.join(', '))}).<br>Kết quả sẽ được Ban tổ chức công bố sau.</p></div>
      <div class="progress">${status.voted}/${status.total} người đã bình chọn</div>`
    return
  }
  if (!status.open) {
    app.innerHTML = `<div class="done"><div class="big">🔒</div><h2>Cổng bình chọn đang đóng</h2><p>Hãy quay lại khi Ban tổ chức mở cổng nhé.</p></div>`
    return
  }

  app.innerHTML = `
    <div class="step"><b>1</b><div><h2>Bạn là ai?</h2><p>Gõ tên của bạn rồi chọn trong danh sách.</p></div></div>
    <div id="who"></div>
    <div class="step"><b>2</b><div><h2>Bình chọn cây thông đẹp nhất</h2><p>Hình ảnh chỉ mang tính chất minh họa. Vui lòng dựa vào cây thực tế của đội để chọn lựa. Bạn không thể chọn đội của mình.</p></div></div>
    <div class="grid" id="grid"></div>
    <div class="submit"><span id="summary"></span><button id="send">Gửi bình chọn</button></div>
    <div class="progress">${status.voted}/${status.total} người đã bình chọn</div>`
  drawWho()
  drawGrid()
  $('#send').onclick = send
}

function drawWho() {
  const box = $('#who')
  if (me) {
    box.innerHTML = `<div class="me">${esc(me.name)} <small>${esc(byTeam.get(me.team).name)} · ${esc(byTeam.get(me.team).groups.join(', '))}</small><button class="link" id="change">Đổi</button></div>`
    $('#change').onclick = () => ((me = null), (pick = null), drawWho(), drawGrid(), $('#q')?.focus())
    return
  }
  box.innerHTML = `<div class="who"><input id="q" placeholder="VD: Nguyễn Văn A" autocomplete="off" aria-label="Họ và tên"><ul class="suggest" id="list"></ul></div>`
  const q = $('#q'), list = $('#list')
  q.oninput = () => {
    const f = fold(q.value)
    if (f.length < 2) return (list.innerHTML = '')
    const words = f.split(' ')
    const hits = MEMBERS.filter((m) => words.every((w) => m.f.includes(w))).slice(0, 8)
    list.innerHTML = hits.length
      ? hits.map((m) => `<li><button data-id="${m.id}">${esc(m.name)} <small>${esc(byTeam.get(m.team).name)}${m.group ? ' · ' + esc(m.group) : ''}</small></button></li>`).join('')
      : '<li style="padding:10px 12px;color:#5a7a99">Không tìm thấy tên này.</li>'
  }
  list.onclick = (e) => {
    const b = e.target.closest('button[data-id]')
    if (!b) return
    me = byMember.get(Number(b.dataset.id))
    if (pick === me.team) pick = null
    say()
    drawWho()
    drawGrid()
  }
}

function drawGrid() {
  const grid = $('#grid')
  grid.innerHTML = TEAMS.map((t) => {
    const own = me && me.team === t.id
    return `<div class="tree${own ? ' own' : ''}${pick === t.id ? ' picked' : ''}" data-id="${t.id}">
      <button class="pic" data-zoom="${t.id}" aria-label="Xem ảnh cây thông của ${esc(t.name)}">${pic(t, status.photos)}</button>
      <div class="info"><h3>${esc(t.name)}</h3><div class="groups">${esc(t.groups.join(' · '))}</div>
      ${own ? '<div class="badge">Đội của bạn</div>' : `<button class="choose" data-pick="${t.id}">${pick === t.id ? '✓ Đã chọn' : 'Chọn cây này'}</button>`}</div></div>`
  }).join('')
  grid.onclick = (e) => {
    const z = e.target.closest('[data-zoom]')
    if (z) return zoom(byTeam.get(Number(z.dataset.zoom)))
    const p = e.target.closest('[data-pick]')
    if (!p) return
    if (!me) {
      say('Hãy chọn tên của bạn ở bước 1 trước.')
      $('#q')?.focus()
      return
    }
    pick = Number(p.dataset.pick)
    say()
    drawGrid()
  }
  $('#summary').textContent = pick ? `Bạn chọn: ${byTeam.get(pick).name}` : me ? 'Chưa chọn cây nào' : 'Chọn tên của bạn trước'
  $('#send').disabled = !me || !pick
}

async function send() {
  const t = byTeam.get(pick)
  if (!confirm(`Bình chọn cho ${t.name} (${t.groups.join(', ')})?\nMỗi người chỉ có 1 phiếu và không đổi được.`)) return
  $('#send').disabled = true
  try {
    await api({ action: 'vote', key, member: me.id, team: pick })
    await load()
  } catch (e) {
    say(e.message)
    $('#send').disabled = false
  }
}

/* ---------- organiser page ---------- */

let password = sessionStorage.getItem('caythong-admin') || ''

function adminLogin(msg) {
  app.innerHTML = `<h2>Quản trị</h2><p>Dành cho Ban tổ chức.</p>
    <form id="login" style="display:flex;gap:10px;max-width:420px"><input type="password" id="pw" placeholder="Mật khẩu quản trị" autocomplete="current-password"><button>Vào</button></form>`
  say(msg || '')
  $('#login').onsubmit = (e) => {
    e.preventDefault()
    password = $('#pw').value
    admin({ action: 'admin' })
  }
}

async function admin(body) {
  try {
    const d = await api({ ...body, password })
    sessionStorage.setItem('caythong-admin', password)
    say()
    drawAdmin(d)
  } catch (e) {
    if (/mật khẩu/i.test(e.message)) {
      sessionStorage.removeItem('caythong-admin')
      return adminLogin(e.message)
    }
    say(e.message)
  }
}

let adminSig = '', uploading = false
function drawAdmin(d) {
  adminSig = JSON.stringify(d)
  setRoster(d.teams, d.members, d.roster)
  // Redrawing must not lose what the organiser was filtering or where they had scrolled.
  const kept = ['filter', 'mfilter', 'mteam'].map((id) => [id, $('#' + id)?.value || ''])
  const top = $('#mscroll')?.scrollTop || 0
  const voters = new Map(d.votes.map((v) => [v.member, v]))
  const time = (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
  app.innerHTML = `<h2>Quản trị cuộc thi</h2>
    <div class="toolbar">
      <span class="pill ${d.open ? '' : 'off'}">${d.open ? 'Đang mở bình chọn' : 'Đã đóng bình chọn'}</span>
      <button class="alt" data-set="open" data-v="${!d.open}">${d.open ? 'Đóng cổng' : 'Mở cổng'}</button>
      <span class="pill ${d.revealed ? '' : 'off'}">${d.revealed ? 'Đã công bố kết quả' : 'Kết quả đang ẩn'}</span>
      <button class="alt" data-set="revealed" data-v="${!d.revealed}">${d.revealed ? 'Ẩn kết quả' : 'Công bố kết quả'}</button>
      <span class="pill">${d.votes.length}/${MEMBERS.length} đã bình chọn</span>
    </div>
    <h3>Các đội</h3><p>Tải ảnh cây thông của từng đội (ảnh được thu nhỏ tự động).</p>
    <div class="scroll"><table><tr><th>Đội</th><th>Phiếu nhận</th><th>Thành viên đã vote</th><th>Ảnh</th><th></th></tr>${TEAMS.map((t) => {
      const ms = MEMBERS.filter((m) => m.team === t.id)
      const url = photoUrl(t.id, d.photos)
      return `<tr><td><div class="adm-tree">${url ? `<img src="${url}" alt="">` : `<span>${treeSVG(t.id)}</span>`}<div><b>${esc(t.name)}</b><br><small>${esc(t.groups.join(', '))}</small></div></div></td>
        <td class="n">${d.counts[t.id]}</td><td class="n">${ms.filter((m) => voters.has(m.id)).length}/${ms.length}</td>
        <td><label class="up">${url ? 'Đổi ảnh' : 'Tải ảnh'}<input type="file" accept="image/*" data-photo="${t.id}"></label>${url ? ` · <button class="link" data-del="${t.id}">Xóa</button>` : ''}</td>
        <td><button class="link" data-team="${t.id}">Sửa đội</button></td></tr>`
    }).join('')}</table></div>
    <h3 style="margin-top:26px">Danh sách nhân sự</h3><p>${MEMBERS.length} người. Thay đổi có hiệu lực ngay trên trang bình chọn.</p>
    <div class="toolbar" style="margin:0 0 8px"><input id="mfilter" placeholder="Tìm theo tên…" aria-label="Tìm nhân sự theo tên">
      <select id="mteam" aria-label="Lọc theo đội"><option value="">Tất cả đội</option>${TEAMS.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select>
      <button id="madd">+ Thêm người</button></div>
    <div class="scroll tall" id="mscroll"><table id="members"><tr><th>Họ và tên</th><th>Đội</th><th>Nhóm</th><th>Đã vote</th><th></th></tr>${[...MEMBERS]
      .sort((a, b) => a.team - b.team)
      .map((m) => `<tr data-f="${esc(m.f)}" data-t="${m.team}"><td>${esc(m.name)}</td><td>${esc(byTeam.get(m.team).name)}</td><td>${esc(m.group)}</td><td>${voters.has(m.id) ? '✓' : ''}</td>
        <td class="act"><button class="link" data-member="${m.id}">Sửa</button><button class="link" data-remove="${m.id}">Xóa</button></td></tr>`)
      .join('')}</table></div>
    <h3 style="margin-top:26px">Phiếu bầu</h3><p>Nếu ai đó bị người khác vote mạo danh, xóa phiếu để họ vote lại.</p>
    <input id="filter" placeholder="Lọc theo tên…" style="max-width:320px;margin-bottom:8px">
    <div class="scroll"><table id="votes"><tr><th>Người vote</th><th>Đội của họ</th><th>Bình chọn cho</th><th>Lúc</th><th></th></tr>${d.votes
      .map((v) => {
        const m = byMember.get(v.member)
        return `<tr data-f="${esc(m.f)}"><td>${esc(m.name)}</td><td>${esc(byTeam.get(m.team).name)}</td><td><b>${esc(byTeam.get(v.team).name)}</b></td><td>${time(v.at)}</td><td><button class="link" data-unvote="${m.id}">Xóa phiếu</button></td></tr>`
      })
      .join('') || '<tr><td colspan="5">Chưa có phiếu nào.</td></tr>'}</table></div>`

  app.onclick = (e) => {
    const s = e.target.closest('[data-set]')
    if (s) return admin({ action: 'settings', [s.dataset.set]: s.dataset.v === 'true' })
    const del = e.target.closest('[data-del]')
    if (del && confirm('Xóa ảnh của ' + byTeam.get(Number(del.dataset.del)).name + '?')) return admin({ action: 'photo', team: Number(del.dataset.del), data: null })
    if (e.target.closest('#madd')) return editMember(null)
    const ed = e.target.closest('[data-member]')
    if (ed) return editMember(byMember.get(Number(ed.dataset.member)))
    const te = e.target.closest('[data-team]')
    if (te) return editTeam(byTeam.get(Number(te.dataset.team)))
    const rm = e.target.closest('[data-remove]')
    if (rm) {
      const m = byMember.get(Number(rm.dataset.remove))
      const voted = voters.has(m.id) ? '\nNgười này đã bình chọn, phiếu của họ cũng sẽ bị xóa.' : ''
      if (confirm(`Xóa ${m.name} (${byTeam.get(m.team).name}) khỏi danh sách?${voted}`)) admin({ action: 'removeMember', id: m.id })
      return
    }
    const u = e.target.closest('[data-unvote]')
    if (u && confirm('Xóa phiếu của ' + byMember.get(Number(u.dataset.unvote)).name + '? Người này sẽ vote lại được.'))
      return admin({ action: 'unvote', member: Number(u.dataset.unvote) })
  }
  app.onchange = async (e) => {
    const input = e.target.closest('[data-photo]')
    if (!input?.files[0]) return
    say('Đang tải ảnh…')
    uploading = true
    try {
      const data = await shrink(input.files[0])
      await admin({ action: 'photo', team: Number(input.dataset.photo), data })
    } catch (err) {
      say(err.message)
    } finally {
      uploading = false
    }
  }
  $('#filter').oninput = (e) => {
    const f = fold(e.target.value)
    for (const tr of $('#votes').querySelectorAll('tr[data-f]')) tr.hidden = !tr.dataset.f.includes(f)
  }
  const filterMembers = () => {
    const f = fold($('#mfilter').value), t = $('#mteam').value
    for (const tr of $('#members').querySelectorAll('tr[data-f]')) tr.hidden = !tr.dataset.f.includes(f) || (t && tr.dataset.t !== t)
  }
  $('#mfilter').oninput = $('#mteam').oninput = filterMembers
  for (const [id, value] of kept) if (value) $('#' + id).value = value
  $('#filter').oninput({ target: $('#filter') })
  filterMembers()
  $('#mscroll').scrollTop = top
}

// One dialog for both forms. It sits outside #app, so a live refresh cannot wipe it.
function openEditor(title, fields, toBody) {
  const d = $('#editor')
  d.innerHTML = `<form><h2>${esc(title)}</h2>${fields}<p role="alert" class="err"></p>
    <div class="row"><button type="button" class="alt">Hủy</button><button>Lưu</button></div></form>`
  $('.alt', d).onclick = () => d.close()
  $('form', d).onsubmit = async (e) => {
    e.preventDefault()
    const save = $('.row button:last-child', d)
    save.disabled = true
    try {
      const data = await api({ ...toBody(new FormData(e.target)), password })
      d.close()
      say()
      if (location.hash === '#admin') drawAdmin(data)
    } catch (err) {
      $('.err', d).textContent = err.message
      save.disabled = false
    }
  }
  d.showModal()
}

function editMember(m) {
  const current = m?.team ?? (Number($('#mteam').value) || TEAMS[0].id)
  openEditor(
    m ? 'Sửa thông tin' : 'Thêm người',
    `<label>Họ và tên<input name="name" required maxlength="80" autocomplete="off" value="${esc(m?.name ?? '')}"></label>
    <label>Đội<select name="team">${TEAMS.map((t) => `<option value="${t.id}"${t.id === current ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
    <label>Nhóm (có thể để trống)<input name="group" maxlength="40" autocomplete="off" list="groups" value="${esc(m?.group ?? '')}"></label>
    <datalist id="groups">${[...new Set(TEAMS.flatMap((t) => t.groups))].map((g) => `<option value="${esc(g)}">`).join('')}</datalist>`,
    (f) => ({ action: 'member', id: m?.id ?? null, name: f.get('name'), team: Number(f.get('team')), group: f.get('group') }),
  )
}

function editTeam(t) {
  openEditor(
    'Sửa ' + t.name,
    `<label>Tên đội<input name="name" required maxlength="40" autocomplete="off" value="${esc(t.name)}"></label>
    <label>Các nhóm hiện dưới tên đội (cách nhau bằng dấu phẩy)<input name="groups" autocomplete="off" value="${esc(t.groups.join(', '))}"></label>`,
    (f) => ({ action: 'team', id: t.id, name: f.get('name'), groups: f.get('groups').split(',') }),
  )
}

// Resize in the browser so a phone photo (often 5-10 MB) fits the store.
async function shrink(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  for (const q of [0.85, 0.75, 0.6, 0.45]) {
    const url = c.toDataURL('image/jpeg', q)
    if (url.length * 0.75 < 1_400_000) return url
  }
  throw Error('Ảnh quá lớn, hãy thử ảnh khác.')
}

/* ---------- start ---------- */

async function load() {
  try {
    if (!TEAMS.length) await loadRoster()
    const isAdmin = location.hash === '#admin'
    document.body.classList.toggle('admin', isAdmin)
    $('#switch').textContent = isAdmin ? '← Trang bình chọn' : 'Quản trị ↗'
    $('#switch').href = isAdmin ? '#' : '#admin'
    if (isAdmin) return password ? admin({ action: 'admin' }) : adminLogin()
    app.onclick = app.onchange = null
    status = await api({ action: 'status', key })
    if (status.roster !== rosterVersion) await loadRoster()
    voter()
  } catch (e) {
    app.innerHTML = ''
    say(e.message || 'Chưa kết nối được. Tải lại trang.')
  }
}
addEventListener('hashchange', load)
load()

/* ---------- live refresh ---------- */

// Voters: every 10 s. Organiser: every 5 s. Paused while the tab is hidden.
const mode = (s) => (s.revealed ? 'results' : s.device ? 'done' : s.open ? 'form' : 'closed')
let tick = 0
setInterval(async () => {
  tick++
  if (document.hidden || !TEAMS.length) return
  try {
    if (location.hash === '#admin') {
      if (!password || !$('#votes') || uploading || (app.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName))) return
      const d = await api({ action: 'admin', password })
      if (location.hash !== '#admin' || JSON.stringify(d) === adminSig) return
      return drawAdmin(d)
    }
    if (tick % 2 || !status) return
    const s = await api({ action: 'status', key })
    if (location.hash === '#admin') return
    const changed = s.roster !== rosterVersion
    if (changed) await loadRoster()
    if (location.hash === '#admin') return
    // Leave the voting form alone while someone is filling it in, unless the list itself changed.
    if (mode(s) === 'form' && mode(status) === 'form') {
      status = s
      if (!changed) return
      if (me) {
        me = byMember.get(me.id) ?? null
        if (!me || pick === me.team) pick = null
        drawWho()
      }
      return drawGrid()
    }
    if (JSON.stringify(s) === JSON.stringify(status)) return
    status = s
    voter()
  } catch {}
}, 5000)
