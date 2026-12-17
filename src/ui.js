// DOM HUD: roster, room navigation, info cards, settings sheet, intro, clock and toasts.
import {
  DEFAULT_SETTINGS,
  LIMITS,
  MOUSE_LOOKS,
  ROOM_DEFS,
  STATUS_META,
  cloneDefaults,
  normalizeSettings,
  saveSettings,
} from './config.js';

const ICONS = {
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Zm8.2 3.6c0-.5 0-.9-.1-1.4l2-1.5-1.9-3.3-2.4.9c-.7-.6-1.4-1-2.2-1.4L15.2 3h-3.8l-.4 2.3c-.8.4-1.5.8-2.2 1.4l-2.4-.9-1.9 3.3 2 1.5a10 10 0 0 0 0 2.8l-2 1.5 1.9 3.3 2.4-.9c.7.6 1.4 1 2.2 1.4l.4 2.3h3.8l.4-2.3c.8-.4 1.5-.8 2.2-1.4l2.4.9 1.9-3.3-2-1.5c.1-.5.1-.9.1-1.4Z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z"/></svg>',
  drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2c3.2 4 6.2 7.3 6.2 11a6.2 6.2 0 1 1-12.4 0c0-3.7 3-7 6.2-11Zm-2 12.6a2.7 2.7 0 0 0 2.5 2.4 1 1 0 0 0 .2-2 1 1 0 0 1-.8-.8 1 1 0 0 0-2 .4Z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a5.6 5.6 0 0 0-5.6 5.6V12l-1.7 2.8A1 1 0 0 0 5.6 16h12.8a1 1 0 0 0 .9-1.2L17.6 12V8.6A5.6 5.6 0 0 0 12 3Zm-2 15a2 2 0 0 0 4 0h-4Z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.3 5A1 1 0 0 0 5 6.3L10.6 12 5 17.7A1 1 0 0 0 6.3 19L12 13.4 17.7 19a1 1 0 0 0 1.4-1.3L13.4 12 19 6.3A1 1 0 0 0 17.7 5L12 10.6 6.3 5Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h11.2l-4.6-4.6L13 5l7 7-7 7-1.4-1.4 4.6-4.6H5v-2Z"/></svg>',
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.6l-1.9-.7A9 9 0 1 0 12 3v2Zm-1-3v9l1-1V2h-1Z"/></svg>',
  mouse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.2c4.1 0 7.2 3.2 7.2 7.3 0 4.2-3.1 7.3-7.2 7.3s-7.2-3.1-7.2-7.3c0-4.1 3.1-7.3 7.2-7.3Zm-4.3-3a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Zm8.6 0a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z"/></svg>',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatClock(date) {
  const p = (n) => String(n).padStart(2, '0');
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return {
    time: `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`,
    meta: `${p(date.getMonth() + 1)}.${p(date.getDate())} · 週${weekdays[date.getDay()]}`,
  };
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export class OfficeUI {
  constructor({ settings, callbacks }) {
    this.settings = settings;
    this.callbacks = callbacks;
    this.sessions = [];
    this.statuses = ['unassigned', 'unassigned', 'unassigned'];
    this.info = null; // { kind: 'room'|'character'|'lobby'|'fountain', index? }
    this.activeNav = 'overview';
    this.selectedCharacter = null;
    this.lastFocused = null;
    this.toastTimer = null;
    this.introTimers = [];
    this._prevStatuses = null;

    this.el = {
      app: document.getElementById('app'),
      brandHome: document.getElementById('brand-home'),
      brandName: document.getElementById('brand-name'),
      brandSub: document.getElementById('brand-sub'),
      pageTitle: document.getElementById('page-title'),
      clockTime: document.getElementById('clock-time'),
      clockDate: document.getElementById('clock-date'),
      openSettings: document.getElementById('open-settings'),
      rosterList: document.getElementById('roster-list'),
      rosterExtra: document.getElementById('roster-extra'),
      roster: document.getElementById('roster'),
      nav: document.getElementById('room-nav'),
      infoCard: document.getElementById('info-card'),
      infoBody: document.getElementById('info-body'),
      infoClose: document.getElementById('info-close'),
      intro: document.getElementById('intro'),
      introTitle: document.getElementById('intro-title'),
      introKicker: document.getElementById('intro-kicker'),
      introSkip: document.getElementById('intro-skip'),
      toast: document.getElementById('toast'),
      live: document.getElementById('live-region'),
      modal: document.getElementById('settings-modal'),
      settingsClose: document.getElementById('settings-close'),
      panel: document.getElementById('settings-panel'),
      form: document.getElementById('settings-form'),
      loader: document.getElementById('loader'),
      loaderTitle: document.getElementById('loader-title'),
      loaderNote: document.getElementById('loader-note'),
      labelLayer: null,
    };

    this._buildNav();
    this._buildRoster();
    this._buildSettingsForm();
    this._bind();
    this.applySettings(settings);
    this._startClock();
    this._lastAnnounced = null;
  }

  // ── Builders ─────────────────────────────────────────────────────────────
  _buildNav() {
    const nav = this.el.nav;
    nav.innerHTML = '';
    const top = [
      { view: 'overview', icon: ICONS.grid, label: '總覽' },
      { view: 'fountain', icon: ICONS.drop, label: '噴水池' },
      { view: 'lobby', icon: ICONS.bell, label: '接待大廳' },
    ];
    top.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-btn';
      btn.dataset.view = item.view;
      btn.innerHTML = `<span class="nav-ico">${item.icon}</span><span class="nav-label">${item.label}</span>`;
      btn.addEventListener('click', () => this.callbacks.onNavigate(item.view));
      nav.append(btn);
    });
    const sep = document.createElement('span');
    sep.className = 'nav-sep';
    sep.setAttribute('aria-hidden', 'true');
    nav.append(sep);
    this.navRooms = [];
    ROOM_DEFS.forEach((def, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-btn nav-room';
      btn.dataset.view = `room-${i}`;
      btn.style.setProperty('--accent', def.accent);
      btn.innerHTML = `<i class="nav-dot" aria-hidden="true"></i><span class="nav-code">${def.code}</span><span class="nav-label"></span>`;
      btn.addEventListener('click', () => this.callbacks.onNavigate(`room-${i}`));
      nav.append(btn);
      this.navRooms.push(btn);
    });
  }

  _buildRoster() {
    const list = this.el.rosterList;
    list.innerHTML = '';
    this.rosterRows = [];
    ROOM_DEFS.forEach((def, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'roster-item';
      btn.dataset.index = String(i);
      btn.style.setProperty('--accent', def.accent);
      btn.innerHTML = `
        <span class="avatar" aria-hidden="true"><span class="avatar-face"></span></span>
        <span class="roster-main">
          <span class="roster-top"><span class="roster-name"></span><span class="roster-title"></span></span>
          <span class="roster-bottom"><span class="roster-room"></span><span class="roster-project"></span></span>
        </span>
        <span class="status-chip" data-tone="dim"><i class="status-dot" aria-hidden="true"></i><span class="status-label">未連線</span></span>
      `;
      btn.addEventListener('click', () => this.callbacks.onSelectCharacter(i));
      list.append(btn);
      this.rosterRows.push({
        btn,
        name: btn.querySelector('.roster-name'),
        title: btn.querySelector('.roster-title'),
        room: btn.querySelector('.roster-room'),
        project: btn.querySelector('.roster-project'),
        chip: btn.querySelector('.status-chip'),
        statusLabel: btn.querySelector('.status-label'),
      });
    });
  }

  _buildSettingsForm() {
    const form = this.el.form;
    form.innerHTML = '';
    const intro = document.createElement('div');
    intro.className = 'field field-company';
    intro.innerHTML = `
      <label for="set-company"><span>公司名稱</span><small>COMPANY NAME</small></label>
      <input id="set-company" name="companyName" type="text" maxlength="${LIMITS.companyName}" autocomplete="off" spellcheck="false" placeholder="超級奴役所" />
    `;
    form.append(intro);

    const grid = document.createElement('div');
    grid.className = 'settings-grid';
    ROOM_DEFS.forEach((def, i) => {
      const card = document.createElement('section');
      card.className = 'sup-card';
      card.style.setProperty('--accent', def.accent);
      card.innerHTML = `
        <header class="sup-card-head">
          <span class="sup-index">${def.code}</span>
          <span class="sup-card-title">${def.dept}<small>${def.deptEn}</small></span>
        </header>
        <label class="field">
          <span>主管名字</span>
          <input type="text" data-index="${i}" data-field="name" maxlength="${LIMITS.name}" autocomplete="off" spellcheck="false" />
        </label>
        <label class="field">
          <span>職稱</span>
          <input type="text" data-index="${i}" data-field="title" maxlength="${LIMITS.title}" autocomplete="off" spellcheck="false" />
        </label>
        <label class="field">
          <span>房間名稱</span>
          <input type="text" data-index="${i}" data-field="roomName" maxlength="${LIMITS.roomName}" autocomplete="off" spellcheck="false" />
        </label>
      `;
      grid.append(card);
    });
    form.append(grid);

    const footer = document.createElement('div');
    footer.className = 'settings-footer';
    footer.innerHTML = `
      <button type="button" class="btn btn-ghost" id="settings-reset"><span class="btn-ico">${ICONS.reset}</span>還原預設</button>
      <div class="settings-footer-right">
        <button type="button" class="btn btn-quiet" id="settings-cancel">取消</button>
        <button type="submit" class="btn btn-primary" id="settings-save">儲存設定</button>
      </div>
    `;
    form.append(footer);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this._submitSettings();
    });
    footer.querySelector('#settings-reset').addEventListener('click', () => this._resetSettings());
    footer.querySelector('#settings-cancel').addEventListener('click', () => this.closeSettings());
    form.addEventListener('input', (e) => {
      if (e.target.matches('input')) e.target.classList.remove('is-invalid');
    });
  }

  _bind() {
    this.el.brandHome.addEventListener('click', () => this.callbacks.onNavigate('overview'));
    this.el.openSettings.addEventListener('click', () => this.openSettings());
    if (this.el.settingsClose) this.el.settingsClose.addEventListener('click', () => this.closeSettings());
    this.el.infoClose.addEventListener('click', () => this.closeInfo());
    this.el.introSkip.addEventListener('click', () => this.callbacks.onSkipIntro());
    this.el.infoBody.addEventListener('click', (e) => {
      const action = e.target.closest('[data-info-action]');
      if (!action || !this.info) return;
      const act = action.dataset.infoAction;
      if (act === 'select-character') this.callbacks.onSelectCharacter(Number(action.dataset.index));
      else if (act === 'open-room') this.callbacks.onNavigate(`room-${Number(action.dataset.index)}`);
      else if (act === 'overview') this.callbacks.onNavigate('overview');
    });

    // modal backdrop / focus trap / Esc
    this.el.modal.addEventListener('pointerdown', (e) => {
      if (e.target === this.el.modal || (e.target.classList && e.target.classList.contains('modal-scrim'))) this.closeSettings();
    });
    this.el.modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.closeSettings();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = Array.from(
        this.el.panel.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  // ── Clock ────────────────────────────────────────────────────────────────
  _startClock() {
    const tick = () => {
      const c = formatClock(new Date());
      this.el.clockTime.textContent = c.time;
      this.el.clockDate.textContent = c.meta;
      this.el.clockTime.setAttribute('datetime', new Date().toISOString());
    };
    tick();
    this._clockId = setInterval(tick, 1000);
  }

  // ── Settings application (DOM side) ──────────────────────────────────────
  applySettings(settings) {
    this.settings = settings;
    const name = settings.companyName;
    this.el.brandName.textContent = name;
    this.el.pageTitle.textContent = `${name} — 3D 夜班辦公室`;
    this.el.introTitle.textContent = name;
    this.el.loaderTitle.textContent = name;
    document.title = `${name} · 超級奴役所`;

    ROOM_DEFS.forEach((def, i) => {
      const sup = settings.supervisors[i];
      const navBtn = this.navRooms[i];
      if (navBtn) {
        navBtn.querySelector('.nav-label').textContent = sup.roomName;
        navBtn.setAttribute('aria-label', `前往房間 ${def.code}：${sup.roomName}（${def.dept}）`);
      }
      const row = this.rosterRows[i];
      if (row) {
        row.name.textContent = sup.name;
        row.title.textContent = sup.title;
        row.room.textContent = sup.roomName;
      }
    });
    this.updateRoster(this.sessions);
    if (this.info) this._renderInfo();
    if (!this.el.modal.hidden) this._fillForm(settings);
  }

  // ── Roster ───────────────────────────────────────────────────────────────
  updateRoster(sessions, updatedAt) {
    this.sessions = sessions || [];
    const newStatuses = [];
    for (let i = 0; i < 3; i++) {
      const s = this.sessions[i];
      const status = s ? s.status : 'unassigned';
      newStatuses.push(status);
      const meta = STATUS_META[status];
      const sup = this.settings.supervisors[i];
      const row = this.rosterRows[i];
      row.btn.dataset.status = status;
      row.chip.dataset.tone = meta.tone;
      row.statusLabel.textContent = meta.label;
      row.project.textContent = s ? `▸ ${s.project || 'unnamed'}` : '▸ 未連線';
      row.project.classList.toggle('is-live', !!s);
      row.btn.setAttribute(
        'aria-label',
        `${sup.name}，${sup.title}，${sup.roomName}，${meta.label}${s && s.project ? `，session 專案 ${s.project}` : ''}`
      );
      row.btn.title = s ? `Session ${s.sessionId.slice(0, 8)}… · PID ${s.pid || '—'}` : '這個席位目前沒有 session';
    }
    this.statuses = newStatuses;
    const overflow = Math.max(0, this.sessions.length - 3);
    if (overflow > 0) {
      this.el.rosterExtra.hidden = false;
      this.el.rosterExtra.textContent = `另有 ${overflow} 個 session 在走廊排隊`;
    } else {
      this.el.rosterExtra.hidden = true;
    }
    if (this.el.roster) {
      this.el.roster.title = updatedAt ? `Roster 更新於 ${formatTime(updatedAt)}` : '';
    }

    // announce only real transitions after the first roster read
    if (this._prevStatuses) {
      for (let i = 0; i < 3; i++) {
        if (this._prevStatuses[i] !== newStatuses[i]) {
          const sup = this.settings.supervisors[i];
          const label = STATUS_META[newStatuses[i]].label;
          this._lastAnnounced = `${sup.name}：${label}`;
          this.el.live.textContent = `${sup.name} 現在${label}`;
        }
      }
    }
    this._prevStatuses = newStatuses;
    if (this.info) this._renderInfo();
    this._applySelectedClasses();
  }

  // ── Info card ────────────────────────────────────────────────────────────
  showInfo(kind, index = null) {
    this.info = { kind, index };
    this._renderInfo();
    this.el.infoCard.classList.add('is-open');
    this.el.infoCard.removeAttribute('inert');
    this.el.infoCard.setAttribute('aria-hidden', 'false');
  }

  showRoom(index) {
    this.selectedCharacter = null;
    this.showInfo('room', index);
    this.syncSelection(`room-${index}`, null);
  }

  showCharacter(index) {
    this.selectedCharacter = index;
    this.showInfo('character', index);
    this.syncSelection(`mouse-${index}`, index);
  }

  closeInfo() {
    this.info = null;
    this.selectedCharacter = null;
    this.el.infoCard.classList.remove('is-open');
    this.el.infoCard.setAttribute('inert', '');
    this.el.infoCard.setAttribute('aria-hidden', 'true');
    this._applySelectedClasses();
  }

  syncSelection(activeNav, characterIndex) {
    this.activeNav = activeNav;
    this.selectedCharacter = characterIndex;
    this._applySelectedClasses();
  }

  _applySelectedClasses() {
    this.el.nav.querySelectorAll('.nav-btn').forEach((btn) => {
      const on = btn.dataset.view === this.activeNav;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    this.rosterRows.forEach((row, i) => {
      const on = this.selectedCharacter === i;
      row.btn.classList.toggle('is-selected', on);
      if (on) row.btn.setAttribute('aria-current', 'true');
      else row.btn.removeAttribute('aria-current');
    });
  }

  _statusChip(status) {
    const meta = STATUS_META[status] || STATUS_META.unassigned;
    return `<span class="inline-chip" data-tone="${meta.tone}"><i></i>${meta.label}</span>`;
  }

  _renderInfo() {
    if (!this.info) return;
    const { kind, index } = this.info;
    const s = this.settings;
    let html = '';
    if (kind === 'room') {
      const def = ROOM_DEFS[index];
      const sup = s.supervisors[index];
      const status = this.statuses[index];
      html = `
        <div class="info-head">
          <p class="info-kicker" style="--accent:${def.accent}"><i></i>ROOM ${def.code} · ${escapeHtml(def.deptEn)}</p>
          <h2 class="info-title" id="info-title">${escapeHtml(sup.roomName)}</h2>
          <p class="info-sub">${escapeHtml(def.dept)} · ${def.code} 號房</p>
        </div>
        <p class="info-desc">${escapeHtml(def.roomDesc)}</p>
        <dl class="info-stats">
          <div><dt>所屬主管</dt><dd>${escapeHtml(sup.name)}</dd></div>
          <div><dt>職稱</dt><dd>${escapeHtml(sup.title)}</dd></div>
          <div><dt>目前狀態</dt><dd>${this._statusChip(status)}</dd></div>
          <div><dt>部門</dt><dd>${escapeHtml(def.dept)}</dd></div>
        </dl>
        <div class="info-actions">
          <button type="button" class="btn btn-accent" data-info-action="select-character" data-index="${index}" style="--accent:${def.accent}">找 ${escapeHtml(sup.name)} ${ICONS.arrow.replace('<svg', '<svg class="btn-arrow"')}</button>
        </div>
      `;
    } else if (kind === 'character') {
      const def = ROOM_DEFS[index];
      const sup = s.supervisors[index];
      const status = this.statuses[index];
      const session = this.sessions[index] || null;
      html = `
        <div class="info-head">
          <p class="info-kicker" style="--accent:${def.accent}"><i></i>SUPERVISOR ${def.code} · ${escapeHtml(def.deptEn)}</p>
          <h2 class="info-title" id="info-title">${escapeHtml(sup.name)}</h2>
          <p class="info-sub">${escapeHtml(sup.title)} · ${escapeHtml(sup.roomName)} 主管</p>
        </div>
        <p class="info-desc">${escapeHtml(def.desc)}</p>
        <dl class="info-stats">
          <div><dt>目前狀態</dt><dd>${this._statusChip(status)}</dd></div>
          <div><dt>房間</dt><dd>${escapeHtml(sup.roomName)}</dd></div>
          <div><dt>Session 專案</dt><dd class="mono">${session ? escapeHtml(session.project || 'unnamed') : '尚未連線'}</dd></div>
          <div><dt>Process ID</dt><dd class="mono">${session && session.pid ? escapeHtml(session.pid) : '—'}</dd></div>
          <div><dt>最後更新</dt><dd class="mono">${session ? formatTime(session.updatedAt) : '—'}</dd></div>
        </dl>
        <div class="info-actions">
          <button type="button" class="btn btn-accent" data-info-action="open-room" data-index="${index}" style="--accent:${def.accent}">進入 ${escapeHtml(sup.roomName)} ${ICONS.arrow.replace('<svg', '<svg class="btn-arrow"')}</button>
        </div>
      `;
    } else if (kind === 'lobby') {
      html = `
        <div class="info-head">
          <p class="info-kicker" style="--accent:#ff8fc8"><i></i>LOBBY · 35F</p>
          <h2 class="info-title" id="info-title">接待大廳</h2>
          <p class="info-sub">弧形櫃台 · 等候沙發 · 漂浮招牌</p>
        </div>
        <p class="info-desc">夜班從這裡開始。穿過霓虹拱門，三位主管會垂頭喪氣地走進來，然後假裝自己很有精神。</p>
        <dl class="info-stats">
          <div><dt>櫃台</dt><dd>弧形接待櫃台</dd></div>
          <div><dt>席位</dt><dd>3 位主管</dd></div>
          <div><dt>同步頻率</dt><dd class="mono">每 2 秒</dd></div>
        </dl>
        <div class="info-actions">
          <button type="button" class="btn btn-ghost" data-info-action="overview">回到總覽 ${ICONS.arrow.replace('<svg', '<svg class="btn-arrow"')}</button>
        </div>
      `;
    } else if (kind === 'fountain') {
      html = `
        <div class="info-head">
          <p class="info-kicker" style="--accent:#93e9ff"><i></i>FOUNTAIN · CENTER</p>
          <h2 class="info-title" id="info-title">中央噴水池</h2>
          <p class="info-sub">三間辦公室的門都朝著它</p>
        </div>
        <p class="info-desc">粉紫色的水花把整個樓層的核心照亮。據說對著噴水池許願，token 用量會少一點。</p>
        <dl class="info-stats">
          <div><dt>水溫</dt><dd>剛剛好</dd></div>
          <div><dt>錦鯉</dt><dd>3 條</dd></div>
          <div><dt>許願</dt><dd>不限次數</dd></div>
        </dl>
        <div class="info-actions">
          <button type="button" class="btn btn-ghost" data-info-action="overview">回到總覽 ${ICONS.arrow.replace('<svg', '<svg class="btn-arrow"')}</button>
        </div>
      `;
    }
    this.el.infoBody.innerHTML = html;
  }

  // ── Settings sheet ───────────────────────────────────────────────────────
  _fillForm(settings) {
    const form = this.el.form;
    form.querySelector('#set-company').value = settings.companyName;
    form.querySelectorAll('input[data-index]').forEach((input) => {
      const i = Number(input.dataset.index);
      const field = input.dataset.field;
      input.value = settings.supervisors[i]?.[field] ?? '';
      input.classList.remove('is-invalid');
    });
  }

  openSettings() {
    this.lastFocused = document.activeElement;
    this._fillForm(this.settings);
    this.el.modal.hidden = false;
    this.el.app.classList.add('is-modal-open');
    requestAnimationFrame(() => {
      this.el.modal.classList.add('is-open');
      const first = this.el.form.querySelector('#set-company');
      if (first) first.focus({ preventScroll: true });
    });
  }

  closeSettings() {
    if (this.el.modal.hidden) return;
    this.el.modal.classList.remove('is-open');
    this.el.app.classList.remove('is-modal-open');
    const finish = () => {
      this.el.modal.hidden = true;
      if (this.lastFocused && typeof this.lastFocused.focus === 'function') {
        this.lastFocused.focus({ preventScroll: true });
      }
      this.lastFocused = null;
    };
    if (this._prefersReduced()) finish();
    else setTimeout(finish, 220);
  }

  _prefersReduced() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  _collectForm() {
    const form = this.el.form;
    const companyName = form.querySelector('#set-company').value;
    const supervisors = [0, 1, 2].map((i) => {
      const get = (field) => form.querySelector(`input[data-index="${i}"][data-field="${field}"]`).value;
      return { name: get('name'), title: get('title'), roomName: get('roomName') };
    });
    const raw = { companyName, supervisors };
    const empty = [];
    if (!companyName.trim()) empty.push(form.querySelector('#set-company'));
    [0, 1, 2].forEach((i) => {
      ['name', 'title', 'roomName'].forEach((field) => {
        const input = form.querySelector(`input[data-index="${i}"][data-field="${field}"]`);
        if (!input.value.trim()) empty.push(input);
      });
    });
    return { raw, empty };
  }

  async _submitSettings() {
    const { raw, empty } = this._collectForm();
    if (empty.length) {
      empty.forEach((el) => el.classList.add('is-invalid'));
      empty[0].focus({ preventScroll: true });
      this.toast('請先填寫所有欄位');
      return;
    }
    const next = normalizeSettings(raw);
    const saved = saveSettings(next);
    await this.callbacks.onSettingsChange(next);
    this._fillForm(this.settings);
    this.closeSettings();
    this.toast(saved ? '設定已儲存' : '已套用設定（此瀏覽器不允許儲存）');
  }

  async _resetSettings() {
    const next = cloneDefaults();
    const saved = saveSettings(next);
    await this.callbacks.onSettingsChange(next);
    this._fillForm(this.settings);
    this.toast(saved ? '已還原預設設定' : '已還原預設（此瀏覽器不允許儲存）');
  }

  // ── Loader / intro / toast ───────────────────────────────────────────────
  setLoaded() {
    this.el.app.classList.remove('is-loading');
    this.el.app.classList.add('is-ready');
    this.el.loader.classList.add('is-leaving');
    setTimeout(() => {
      this.el.loader.hidden = true;
    }, 760);
  }

  setLoadError(message) {
    this.el.loader.classList.add('is-error');
    this.el.loaderNote.textContent = message;
  }

  showIntro() {
    this._clearIntroTimers();
    this.el.intro.hidden = false;
    this.el.intro.classList.remove('is-leaving', 'is-title-out');
    requestAnimationFrame(() => this.el.intro.classList.add('is-visible'));
    // title card fades away halfway through the flight
    this.introTimers.push(
      setTimeout(() => {
        this.el.intro.classList.add('is-title-out');
      }, 3000)
    );
  }

  hideIntro(instant = false) {
    this._clearIntroTimers();
    if (this.el.intro.hidden) return;
    this.el.intro.classList.add('is-leaving');
    const delay = instant || this._prefersReduced() ? 0 : 650;
    this.introTimers.push(
      setTimeout(() => {
        this.el.intro.hidden = true;
        this.el.intro.classList.remove('is-visible', 'is-leaving', 'is-title-out');
      }, delay)
    );
  }

  _clearIntroTimers() {
    this.introTimers.forEach((t) => clearTimeout(t));
    this.introTimers = [];
  }

  toast(message, ms = 2800) {
    const t = this.el.toast;
    t.textContent = message;
    t.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('is-visible'), ms);
  }

  isSettingsOpen() {
    return !this.el.modal.hidden;
  }

  isInfoOpen() {
    return !!this.info;
  }
}
