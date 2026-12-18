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

// ── 指派任務（本機 office-server）─────────────────────────────────────────────
// 頁面用 file:// 開嘅時候，fetch 要去 http://127.0.0.1:47800；用 office-server 開嘅時候就同源。
const OFFICE_API_BASE = (() => {
  try {
    if ((location.protocol === 'http:' || location.protocol === 'https:') &&
        (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      return location.origin;
    }
  } catch (e) {}
  return 'http://127.0.0.1:47800';
})();

// 三個席位嘅職責（座位次序：由美之鬼 → 情報大師 → 型警）
const SEAT_ROLES = [
  {
    duty: 'FDS 改稿',
    placeholder: '叫由美之鬼改／寫 FDS…例如：「幫我改 FDS 第 5.3 節，跟住呢張截圖嘅要求」',
  },
  {
    duty: '文件情報整理',
    placeholder: '掉文件俾情報大師睇／問佢…例如：「睇呢份 spec，整理出所有 network 同 server 要求」',
  },
  {
    duty: '品質審核・英文翻譯',
    placeholder: '叫型警 check 嘢或者幫你翻譯…例如：「check 佢哋改完嘅 FDS 用字」、「將呢段英文譯做中文」',
  },
];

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
  constructor({ settings, callbacks, bindings }) {
    this.settings = settings;
    this.callbacks = callbacks;
    this.sessions = [];
    this.liveSessions = [];
    this.bindings = Array.isArray(bindings) ? bindings.slice(0, 3) : [null, null, null];
    while (this.bindings.length < 3) this.bindings.push(null);
    this._overflow = 0;
    this._bindSig = '';
    // 右邊「做咗咩」大框：而家揀緊邊隻老鼠、佢嘅工作成果、有冇新成果未睇、提示聲開關
    this.workIndex = 0;
    this.activity = [null, null, null]; // 每個席位 { sessionId, items: [{ts,text}], error }
    this.unseen = [false, false, false];
    this.soundEnabled = this._loadSoundPref();
    this._audioCtx = null;
    this._lastActRefresh = 0;
    this._feedSig = '';
    this.statuses = ['unassigned', 'unassigned', 'unassigned'];
    this.info = null; // { kind: 'room'|'character'|'lobby'|'fountain', index? }
    this.activeNav = 'overview';
    this.selectedCharacter = null;
    this.lastFocused = null;
    this.toastTimer = null;
    this.introTimers = [];
    this._prevStatuses = null;
    // 每個席位嘅「指派任務」草稿：文字、截圖（dataUrl）、狀態列
    this.composer = {
      drafts: [0, 1, 2].map(() => ({ text: '', images: [], status: '', tone: '' })),
      busy: false,
    };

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
      workPanel: document.getElementById('work-panel'),
      workTabs: document.getElementById('work-tabs'),
      workName: document.getElementById('work-name'),
      workStatus: document.getElementById('work-status'),
      workSound: document.getElementById('work-sound'),
      workFeed: document.getElementById('work-feed'),
      workTask: document.getElementById('work-task'),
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
    this._buildWorkTabs();
    this._bind();
    this.applySettings(settings);
    this._renderWorkPanel(true);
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
        <span class="unseen-dot" aria-hidden="true"></span>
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

  _buildWorkTabs() {
    const box = this.el.workTabs;
    if (!box) return;
    box.innerHTML = '';
    ROOM_DEFS.forEach((def, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'work-tab';
      btn.dataset.index = String(i);
      btn.style.setProperty('--accent', def.accent);
      btn.setAttribute('aria-pressed', i === this.workIndex ? 'true' : 'false');
      btn.innerHTML = `<span class="work-tab-name"></span><i class="work-tab-dot" aria-hidden="true"></i>`;
      btn.addEventListener('click', () => this.setWorkSubject(i));
      box.append(btn);
    });
    this._syncWorkTabLabels();
  }

  _syncWorkTabLabels() {
    if (!this.el.workTabs) return;
    this.el.workTabs.querySelectorAll('.work-tab').forEach((btn) => {
      const i = Number(btn.dataset.index);
      const sup = this.settings.supervisors[i];
      const name = btn.querySelector('.work-tab-name');
      if (name) name.textContent = sup ? sup.name : '';
      btn.setAttribute('aria-label', `睇 ${sup ? sup.name : ''} 做咗咩`);
    });
  }

  _loadSoundPref() {
    try {
      const v = localStorage.getItem('super-slave-office.sound.v1');
      return v !== 'off';
    } catch (e) {
      return true;
    }
  }

  _saveSoundPref() {
    try {
      localStorage.setItem('super-slave-office.sound.v1', this.soundEnabled ? 'on' : 'off');
    } catch (e) {}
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

    // 右邊工作大框：提示聲開關 + 第一次互動時解鎖 Web Audio
    if (this.el.workSound) {
      this.el.workSound.addEventListener('click', () => {
        this.soundEnabled = !this.soundEnabled;
        this._saveSoundPref();
        this._syncSoundButton();
        if (this.soundEnabled) {
          this._initAudio();
          this._playChime();
          this.toast('已開啟完成提示聲 🔔');
        } else {
          this.toast('已關閉提示聲 🔕');
        }
      });
    }
    const unlockAudio = () => this._initAudio();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    this._syncSoundButton();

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
    this.updateRoster(this.sessions, this._updatedAt || null, { overflow: this._overflow, all: this.liveSessions });
    this._syncWorkTabLabels();
    if (this.el.workTask && this.el.workTask.childElementCount) this._renderWorkPanel(true);
    if (this.info) this._renderInfo();
    if (!this.el.modal.hidden) this._fillForm(settings);
  }

  // ── Roster ───────────────────────────────────────────────────────────────
  updateRoster(sessions, updatedAt, extra) {
    this.sessions = sessions || [];
    const opts = extra && typeof extra === 'object' ? extra : {};
    this._overflow = typeof opts.overflow === 'number' ? opts.overflow : Math.max(0, this.sessions.length - 3);
    if (Array.isArray(opts.all)) this.liveSessions = opts.all;
    else if (!this.liveSessions.length) this.liveSessions = this.sessions.filter(Boolean);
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
    this._updatedAt = updatedAt || null;
    const overflow = this._overflow;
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
    const prevStatuses = this._prevStatuses;
    if (prevStatuses) {
      for (let i = 0; i < 3; i++) {
        if (prevStatuses[i] !== newStatuses[i]) {
          const sup = this.settings.supervisors[i];
          const label = STATUS_META[newStatuses[i]].label;
          this._lastAnnounced = `${sup.name}：${label}`;
          this.el.live.textContent = `${sup.name} 現在${label}`;
        }
      }
    }
    this._prevStatuses = newStatuses;
    // 偵測「做完嘢」：由工作中／等你回覆 → 閒置
    const finished = [];
    if (prevStatuses) {
      for (let i = 0; i < 3; i++) {
        const was = prevStatuses[i];
        if ((was === 'working' || was === 'waiting') && newStatuses[i] === 'idle') finished.push(i);
      }
    }
    if (finished.length) {
      finished.forEach((i) => {
        if (i !== this.workIndex) this.unseen[i] = true;
        const sup = this.settings.supervisors[i];
        this.toast(`${sup.name} 做完嘢喇！👏`, 4200);
        if (i === this.workIndex) this.refreshActivity(i);
      });
      this._playChime();
    }
    if (this.info) {
      // 人物卡只更新即時欄位，唔好成張重畫
      if (this.info.kind === 'character') this._updateCharacterLive(this.info.index);
      else this._renderInfo();
    }
    this._updateWorkLive();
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
    this.setWorkSubject(index);
    this._openCenter();
  }

  // 中間嘅「做咗咩與指派任務」面板：撳老鼠或者撳總覽嘅一行先會打開
  _openCenter() {
    this._renderOverview();
    const panel = document.getElementById('center-panel');
    if (!panel) return;
    panel.classList.add('is-open');
    panel.removeAttribute('inert');
    panel.setAttribute('aria-hidden', 'false');
  }

  _closeCenter() {
    const panel = document.getElementById('center-panel');
    if (!panel) return;
    panel.classList.remove('is-open');
    panel.setAttribute('inert', '');
    panel.setAttribute('aria-hidden', 'true');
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
          <div><dt>目前狀態</dt><dd id="info-status">${this._statusChip(status)}</dd></div>
          <div><dt>房間</dt><dd>${escapeHtml(sup.roomName)}</dd></div>
          <div><dt>Session 專案</dt><dd class="mono" id="info-project">${session ? escapeHtml(session.project || 'unnamed') : '尚未連線'}</dd></div>
          <div><dt>Process ID</dt><dd class="mono" id="info-pid">${session && session.pid ? escapeHtml(session.pid) : '—'}</dd></div>
          <div><dt>最後更新</dt><dd class="mono" id="info-updated">${session ? formatTime(session.updatedAt) : '—'}</dd></div>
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

  // 指派任務表單而家住喺右邊「做咗咩」大框（#work-task）
  _taskRoot() {
    return this.el.workTask || this.el.infoBody;
  }

  // ── 指派任務（人物卡內）─────────────────────────────────────────────────
  _bindingSignature(index) {
    const ids = (this.liveSessions || []).map((s) => s.sessionId).join(',');
    const seats = this.sessions.map((s) => (s ? s.sessionId : '-')).join(',');
    return `${ids}#${seats}#${this.bindings[index] || ''}`;
  }

  _bindingOptions(index) {
    const cur = this.bindings[index] || '';
    const list = this.liveSessions || [];
    const opts = [`<option value=""${cur ? '' : ' selected'}>自動分配（跟 session 開啟次序）</option>`];
    let found = false;
    for (const s of list) {
      const sel = s.sessionId === cur;
      if (sel) found = true;
      const seatIdx = this.sessions.findIndex((x) => x && x.sessionId === s.sessionId);
      const where = seatIdx >= 0 && seatIdx !== index ? `（現時喺${this.settings.supervisors[seatIdx].name}位）` : '';
      const label = `${s.project || 'unnamed'} · pid ${s.pid || '—'}${where}`;
      opts.push(`<option value="${escapeHtml(s.sessionId)}"${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`);
    }
    if (cur && !found) {
      opts.push(`<option value="${escapeHtml(cur)}" selected>（已綁定 · 離線中 ${escapeHtml(cur.slice(0, 8))}…）</option>`);
    }
    return opts.join('');
  }

  _bindingNote(index) {
    const cur = this.bindings[index];
    if (!cur) return '未綁定：跟 session 開啟次序自動分配，session 結束就自動補位。';
    const s = (this.liveSessions || []).find((x) => x.sessionId === cur);
    if (s) return `已綁定：${s.project || 'unnamed'}（pid ${s.pid || '—'}）。呢個位會一直跟住呢個 session。`;
    return '已綁定嘅 session 而家唔在線；佢返嚟就會自動歸位，其他 session 會暫時補上。';
  }

  _renderBindingSelect(index, force = false) {
    const root = this._taskRoot();
    const sel = root.querySelector('#seat-binding');
    if (sel) {
      const sig = this._bindingSignature(index);
      if (force || sig !== this._bindSig) {
        this._bindSig = sig;
        sel.innerHTML = this._bindingOptions(index);
      }
    }
    const note = root.querySelector('#seat-bind-note');
    if (note) note.textContent = this._bindingNote(index);
  }

  _composerHtml(index, def, sup, session) {
    const role = SEAT_ROLES[index] || SEAT_ROLES[0];
    const draft = this.composer.drafts[index];
    const online = !!session;
    return `
      <section class="task-block" aria-label="指派任務">
        <div class="task-head">
          <p class="task-kicker" style="--accent:${def.accent}"><i></i>ASSIGN · 指派任務</p>
          <span class="task-duty">${escapeHtml(role.duty)}</span>
        </div>
        <form class="task-form" id="task-form" data-index="${index}" autocomplete="off" novalidate>
          <textarea id="task-text" class="task-text" rows="3" maxlength="8000" spellcheck="false"
            placeholder="${escapeHtml(online ? role.placeholder : '呢個席位暫時未連線……')}"
            aria-label="指派俾${escapeHtml(sup.name)}嘅任務內容"${online ? '' : ' disabled'}>${escapeHtml(draft.text)}</textarea>
          <div class="task-attachments" id="task-attachments"${draft.images.length ? '' : ' hidden'}></div>
          <div class="task-tools">
            <button type="button" class="task-tool" data-task-action="pick"${online ? '' : ' disabled'} title="揀 PNG／JPG／WebP 圖片">📎 揀圖</button>
            <button type="button" class="task-tool" data-task-action="capture"${online ? '' : ' disabled'} title="即刻擷取螢幕畫面（可揀整個畫面或者單一視窗）">🖥️ 擷取螢幕</button>
            <span class="task-tip">Ctrl+V 貼上截圖</span>
          </div>
          <input type="file" id="task-file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden />
          <p class="task-status" id="task-status" role="status" aria-live="polite"${draft.status ? ` data-tone="${draft.tone || 'info'}"` : ''}>${escapeHtml(draft.status || '')}</p>
          <button type="submit" class="btn btn-accent task-send" style="--accent:${def.accent}"${online ? '' : ' disabled'}>
            <span>派俾 ${escapeHtml(sup.name)}</span><span class="task-send-arrow" aria-hidden="true">➤</span>
          </button>
          ${online ? '' : '<p class="task-offline">冇 session 連住呢個席位；開返個 session 或者叫佢重新連線之後就可以派任務。</p>'}
        </form>
      </section>
    `;
  }

  _bindComposer(index) {
    const form = this._taskRoot().querySelector('#task-form');
    if (!form) return;
    const textarea = form.querySelector('#task-text');
    const fileInput = form.querySelector('#task-file');
    const draft = this.composer.drafts[index];

    if (textarea) {
      textarea.value = draft.text;
      textarea.addEventListener('input', () => { draft.text = textarea.value; });
      textarea.addEventListener('paste', (e) => {
        const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
        const files = [];
        items.forEach((it) => {
          if (it.kind === 'file' && it.type && it.type.startsWith('image/')) {
            const f = it.getAsFile();
            if (f) files.push(f);
          }
        });
        if (files.length) {
          e.preventDefault();
          this._addImages(index, files);
        }
      });
      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this._sendTask(index);
        }
      });
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this._sendTask(index);
    });
    form.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-task-action], [data-remove-image]');
      if (!btn) return;
      if (btn.dataset.taskAction === 'pick' && fileInput) fileInput.click();
      else if (btn.dataset.taskAction === 'capture') this._captureScreen(index);
      else if (btn.dataset.removeImage !== undefined) {
        draft.images.splice(Number(btn.dataset.removeImage), 1);
        this._renderAttachments(index);
      }
    });
    if (fileInput) {
      fileInput.addEventListener('change', () => {
        this._addImages(index, Array.from(fileInput.files || []));
        fileInput.value = '';
      });
    }
    form.addEventListener('dragover', (e) => {
      if (!textarea || textarea.disabled) return;
      e.preventDefault();
      form.classList.add('is-dragging');
    });
    form.addEventListener('dragleave', (e) => {
      if (!e.relatedTarget || !form.contains(e.relatedTarget)) form.classList.remove('is-dragging');
    });
    form.addEventListener('drop', (e) => {
      if (!textarea || textarea.disabled) return;
      e.preventDefault();
      form.classList.remove('is-dragging');
      const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      if (files.length) this._addImages(index, files);
    });

    this._renderAttachments(index);
    const sel = this._taskRoot().querySelector('#seat-binding');
    if (sel) {
      sel.addEventListener('change', () => {
        const next = this.bindings.slice(0, 3);
        while (next.length < 3) next.push(null);
        const v = sel.value || null;
        next[index] = v;
        if (v) {
          for (let j = 0; j < 3; j++) {
            if (j !== index && next[j] === v) next[j] = null;
          }
        }
        if (typeof this.callbacks.onBindingsChange === 'function') this.callbacks.onBindingsChange(next);
      });
    }
    this._bindSig = this._bindingSignature(index);
  }

  _setTaskStatus(index, text, tone = 'info') {
    const draft = this.composer.drafts[index];
    draft.status = text;
    draft.tone = tone;
    const el = this._taskRoot().querySelector('#task-status');
    if (el) {
      el.textContent = text;
      el.dataset.tone = tone;
    }
  }

  _renderAttachments(index) {
    const box = this._taskRoot().querySelector('#task-attachments');
    if (!box) return;
    const draft = this.composer.drafts[index];
    if (!draft.images.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = draft.images
      .map((img, i) => `<div class="task-thumb"><img src="${img.dataUrl}" alt="${escapeHtml(img.name || `截圖 ${i + 1}`)}" /><button type="button" class="task-thumb-x" data-remove-image="${i}" aria-label="移除第 ${i + 1} 張圖" title="移除">×</button></div>`)
      .join('');
  }

  async _addImages(index, files) {
    const draft = this.composer.drafts[index];
    const list = (files || []).filter((f) => f && typeof f.type === 'string' && f.type.startsWith('image/'));
    if (!list.length) {
      this._setTaskStatus(index, '只支援圖片檔（PNG／JPG／WebP／GIF）', 'warn');
      return;
    }
    for (const file of list) {
      if (draft.images.length >= 6) {
        this._setTaskStatus(index, '最多 6 張圖', 'warn');
        break;
      }
      try {
        draft.images.push(await this._imageToDraft(file));
      } catch (e) {
        this._setTaskStatus(index, '讀唔到呢張圖', 'err');
      }
    }
    this._renderAttachments(index);
    if (draft.images.length) this._setTaskStatus(index, `已加 ${draft.images.length} 張圖（送出時會俾埋目標 session 睇）`, 'info');
  }

  _imageToDraft(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode failed'));
        img.onload = () => {
          try {
            const MAX_DIM = 2560;
            const natW = img.naturalWidth || img.width;
            const natH = img.naturalHeight || img.height;
            const scale = Math.min(1, MAX_DIM / Math.max(natW, natH));
            const w = Math.max(1, Math.round(natW * scale));
            const h = Math.max(1, Math.round(natH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.9), name: file.name || 'screenshot.jpg' });
          } catch (e) {
            reject(e);
          }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async _captureScreen(index) {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      this._setTaskStatus(index, '呢個瀏覽器唔支援擷取螢幕，請用 Win+Shift+S 影完再 Ctrl+V 貼上', 'err');
      return;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
    } catch (e) {
      return; // 用家取消咗
    }
    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      if (video.readyState < 2) {
        await new Promise((res) => {
          let done = false;
          const fin = () => { if (!done) { done = true; res(); } };
          video.addEventListener('loadeddata', fin, { once: true });
          setTimeout(fin, 1200);
        });
      }
      await new Promise((res) => setTimeout(res, 180));
      const natW = video.videoWidth || 1280;
      const natH = video.videoHeight || 720;
      const MAX_DIM = 2560;
      const scale = Math.min(1, MAX_DIM / Math.max(natW, natH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const draft = this.composer.drafts[index];
      if (draft.images.length >= 6) draft.images.shift();
      draft.images.push({ dataUrl: canvas.toDataURL('image/jpeg', 0.9), name: '螢幕擷取.jpg' });
      this._renderAttachments(index);
      this._setTaskStatus(index, '已擷取螢幕 ✅ 可以再打指令或者直接派', 'ok');
    } catch (e) {
      this._setTaskStatus(index, '擷取螢幕失敗', 'err');
    } finally {
      try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    }
  }

  async _sendTask(index) {
    const draft = this.composer.drafts[index];
    const session = this.sessions[index];
    if (this.composer.busy) return;
    if (!session) {
      this._setTaskStatus(index, '呢個席位仲未連線', 'err');
      return;
    }
    const text = draft.text.trim();
    if (!text && !draft.images.length) {
      this._setTaskStatus(index, '先打要做咩，或者加一張截圖', 'warn');
      return;
    }
    this.composer.busy = true;
    const btn = this._taskRoot().querySelector('.task-send');
    if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
    this._setTaskStatus(index, `派緊俾${this.settings.supervisors[index].name}…`, 'info');
    try {
      const res = await fetch(`${OFFICE_API_BASE}/api/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Office': '1' },
        body: JSON.stringify({
          sessionId: session.sessionId,
          text,
          images: draft.images.map((i) => ({ dataUrl: i.dataUrl, name: i.name })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
      draft.text = '';
      draft.images = [];
      const ta = this._taskRoot().querySelector('#task-text');
      if (ta) ta.value = '';
      this._renderAttachments(index);
      this._setTaskStatus(index, `已送出 ${formatTime(new Date().toISOString())} ✅ 佢會喺自己個 session 收到`, 'ok');
      this.toast(`已派任務俾 ${this.settings.supervisors[index].name}！`);
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      const hint = /failed to fetch|networkerror|load failed/i.test(msg)
        ? '連唔到本機 office-server（請用 /office 或者 start-office.cmd 開返）'
        : msg;
      this._setTaskStatus(index, `送唔到：${hint}`, 'err');
    } finally {
      this.composer.busy = false;
      const b = this._taskRoot().querySelector('.task-send');
      if (b) { b.disabled = !this.sessions[index]; b.classList.remove('is-busy'); }
    }
  }

  _updateCharacterLive(index) {
    const session = this.sessions[index] || null;
    const status = this.statuses[index];
    const body = this.el.infoBody;
    const statusEl = body.querySelector('#info-status');
    if (statusEl) statusEl.innerHTML = this._statusChip(status);
    const projEl = body.querySelector('#info-project');
    if (projEl) projEl.textContent = session ? (session.project || 'unnamed') : '尚未連線';
    const pidEl = body.querySelector('#info-pid');
    if (pidEl) pidEl.textContent = session && session.pid ? String(session.pid) : '—';
    const updEl = body.querySelector('#info-updated');
    if (updEl) updEl.textContent = session ? formatTime(session.updatedAt) : '—';
  }

  // ── 右邊「做咗咩」大框 ───────────────────────────────────────────────────
  setWorkSubject(index) {
    if (index < 0 || index > 2) return;
    this.workIndex = index;
    this.unseen[index] = false;
    this._feedSig = '';
    this._renderWorkPanel(true);
    this._lastActRefresh = 0;
    this.refreshActivity(index);
    this._updateWorkLive();
  }

  _renderWorkPanel(force = false) {
    const index = this.workIndex;
    const def = ROOM_DEFS[index];
    const sup = this.settings.supervisors[index];
    const session = this.sessions[index] || null;
    if (this.el.workName) this.el.workName.textContent = sup.name;
    if (this.el.workStatus) this.el.workStatus.innerHTML = this._statusChip(this.statuses[index]);
    if (this.el.workPanel) this.el.workPanel.style.setProperty('--accent', def.accent);
    const centerPanel = document.getElementById('center-panel');
    if (centerPanel) centerPanel.style.setProperty('--accent', def.accent);
    this._syncWorkTabLabels();
    this._feedSig = '';
    if (this.el.workTask) {
      this.el.workTask.innerHTML = this._composerHtml(index, def, sup, session);
      this._bindComposer(index);
    }
    this._renderFeed(index);
  }

  _feedSignature(index) {
    const s = this.sessions[index];
    const a = this.activity[index];
    if (!s) return `nosession#${index}`;
    if (!a || a.sessionId !== s.sessionId) return `loading#${s.sessionId}`;
    const last = a.items && a.items[0] ? a.items[0].ts + ':' + a.items[0].text.length : '';
    return `${s.sessionId}#${a.error || ''}#${a.items ? a.items.length : 0}#${last}`;
  }

  _renderFeed(index, force = false) {
    const feed = this.el.workFeed;
    if (!feed) return;
    const sig = this._feedSignature(index);
    if (!force && sig === this._feedSig) return;
    this._feedSig = sig;
    const session = this.sessions[index];
    const sup = this.settings.supervisors[index];
    if (!session) {
      feed.innerHTML = `<p class="work-empty">${escapeHtml(sup.name)} 暫時未連線，未有工作紀錄。</p>`;
      return;
    }
    const act = this.activity[index];
    if (!act || act.sessionId !== session.sessionId) {
      feed.innerHTML = `<p class="work-empty">載入緊 ${escapeHtml(sup.name)} 做過咩…</p>`;
      return;
    }
    if (act.error && !(act.items && act.items.length)) {
      feed.innerHTML = `<p class="work-empty work-empty-err">讀唔到工作紀錄：${escapeHtml(act.error)}</p>`;
      return;
    }
    const items = act.items || [];
    if (!items.length) {
      feed.innerHTML = `<p class="work-empty">${escapeHtml(sup.name)} 仲未有回覆。<br>喺下面「指派任務」派第一件工作俾佢啦。</p>`;
      return;
    }
    // 最舊喺上面、最新喺下面，排好之後捲到最底
    const last = items.length - 1;
    feed.innerHTML = items.slice().reverse().map((it, i) => `
      <article class="work-item${i === last ? ' is-latest' : ''}">
        <div class="work-item-meta"><time>${escapeHtml(formatTime(it.ts))}</time>${i === last ? '<span class="work-new">最新</span>' : ''}</div>
        <p class="work-item-text">${escapeHtml(it.text)}</p>
      </article>`).join('');
    requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
  }

  async refreshActivity(index) {
    const session = this.sessions[index];
    if (!session) {
      this.activity[index] = null;
      if (index === this.workIndex) this._renderFeed(index);
      return;
    }
    const sessionId = session.sessionId;
    try {
      const res = await fetch(`${OFFICE_API_BASE}/api/activity?sessionId=${encodeURIComponent(sessionId)}&limit=12`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
      this.activity[index] = { sessionId, items: Array.isArray(data.items) ? data.items : [], error: '' };
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      const hint = /failed to fetch|networkerror|load failed/i.test(msg) ? '連唔到本機 office-server' : msg;
      const prev = this.activity[index];
      this.activity[index] = {
        sessionId,
        items: prev && prev.sessionId === sessionId ? prev.items : [],
        error: hint,
      };
    }
    if (index === this.workIndex) this._renderFeed(index);
    this._renderOverview();
  }

  _updateWorkLive() {
    const index = this.workIndex;
    const session = this.sessions[index] || null;
    if (this.el.workStatus) this.el.workStatus.innerHTML = this._statusChip(this.statuses[index]);
    if (this.el.workTabs) {
      this.el.workTabs.querySelectorAll('.work-tab').forEach((btn) => {
        const i = Number(btn.dataset.index);
        btn.classList.toggle('is-active', i === index);
        btn.classList.toggle('has-news', !!this.unseen[i]);
        btn.setAttribute('aria-pressed', i === index ? 'true' : 'false');
        btn.dataset.status = this.statuses[i];
      });
    }
    this.rosterRows.forEach((row, i) => row.btn.classList.toggle('has-news', !!this.unseen[i]));

    const root = this._taskRoot();
    const form = root && root.querySelector('#task-form');
    if (form) {
      const online = !!session;
      const ta = form.querySelector('#task-text');
      if (ta) {
        ta.disabled = !online;
        ta.placeholder = online ? (SEAT_ROLES[index] || SEAT_ROLES[0]).placeholder : '呢個席位暫時未連線……';
      }
      form.querySelectorAll('[data-task-action]').forEach((b) => { b.disabled = !online; });
      const send = form.querySelector('.task-send');
      if (send && !this.composer.busy) send.disabled = !online;
      let off = form.querySelector('.task-offline');
      if (!online && !off) {
        off = document.createElement('p');
        off.className = 'task-offline';
        off.textContent = '冇 session 連住呢個席位；開返個 session 或者叫佢重新連線之後就可以派任務。';
        form.append(off);
      } else if (online && off) {
        off.remove();
      }
    }
    this._renderBindingSelect(index);

    // 有 session 就定時（或轉咗 session 時即刻）更新工作成果
    const act = this.activity[index];
    const stale = !act || act.sessionId !== (session && session.sessionId);
    const now = Date.now();
    if (session && (stale || now - this._lastActRefresh > 3500)) {
      this._lastActRefresh = now;
      this.refreshActivity(index);
    } else if (!session) {
      this._renderFeed(index);
    }

    // 總覽要顯示晒三隻老鼠：其他兩個席位嘅工作紀錄大約每 10 秒更新一次
    this._ovRefresh = this._ovRefresh || [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      if (i === index) continue;
      const other = this.sessions[i];
      const actOther = this.activity[i];
      if (!other) {
        this.activity[i] = null;
      } else if (!actOther || actOther.sessionId !== other.sessionId || now - this._ovRefresh[i] > 10000) {
        this._ovRefresh[i] = now;
        this.refreshActivity(i);
      }
    }
    this._renderOverview();
  }

  _renderOverview() {
    const list = document.getElementById('work-overview');
    if (!list) return;
    if (!list._bound) {
      list._bound = true;
      const closeBtn = document.getElementById('center-close');
      if (closeBtn) closeBtn.addEventListener('click', () => this._closeCenter());
      window.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        const panel = document.getElementById('center-panel');
        if (panel && panel.classList.contains('is-open') && this.el.modal.hidden) this._closeCenter();
      });
      list.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-ov]');
        if (btn) {
          this.setWorkSubject(Number(btn.dataset.ov));
          this._openCenter();
        }
      });
    }
    const rows = [];
    for (let i = 0; i < 3; i++) {
      const sup = this.settings.supervisors[i];
      const s = this.sessions[i] || null;
      const a = this.activity[i];
      const accent = (ROOM_DEFS[i] || ROOM_DEFS[0]).accent;
      let text = '';
      let time = '';
      if (!s) text = '暫時未連線';
      else if (!a || a.sessionId !== s.sessionId) text = '載入緊…';
      else if (a.items && a.items.length) {
        const it = a.items[0];
        text = String(it.text || '').replace(/\s+/g, ' ').trim();
        if (text.length > 110) text = text.slice(0, 110) + '…';
        time = formatTime(it.ts);
      } else if (a.error) text = '讀唔到：' + a.error;
      else text = '仲未有回覆';
      rows.push(`<button type="button" role="listitem" class="ov-item${i === this.workIndex ? ' is-active' : ''}${this.unseen[i] ? ' has-news' : ''}" data-ov="${i}" style="--accent:${accent}">
        <div class="ov-top"><span class="ov-name">${escapeHtml(sup ? sup.name : '')}</span>${this._statusChip(this.statuses[i])}</div>
        <p class="ov-text">${escapeHtml(text)}</p>${time ? `<time class="ov-time">${escapeHtml(time)}</time>` : ''}</button>`);
    }
    list.innerHTML = rows.join('');
  }

  _syncSoundButton() {
    const btn = this.el.workSound;
    if (!btn) return;
    btn.textContent = this.soundEnabled ? '🔔' : '🔕';
    btn.setAttribute('aria-pressed', this.soundEnabled ? 'true' : 'false');
    btn.classList.toggle('is-muted', !this.soundEnabled);
    btn.title = this.soundEnabled ? '完成提示聲：開（撳一下熄）' : '完成提示聲：熄（撳一下開）';
  }

  _initAudio() {
    try {
      if (this._audioCtx) {
        if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this._audioCtx = new AC();
        if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});
      }
    } catch (e) {}
  }

  _playChime() {
    if (!this.soundEnabled) return;
    this._initAudio();
    const ctx = this._audioCtx;
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime + 0.02;
      const notes = [[880, 0], [1174.66, 0.13], [1567.98, 0.26]];
      notes.forEach(([freq, offset]) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.75);
      });
    } catch (e) {}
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
