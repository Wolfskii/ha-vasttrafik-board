/* Västtrafik departure board - custom:vasttrafik-board-card
 * Clean, flat departure board in the style of Västtrafik's stop boards.
 * Config:
 *   entities: [sensor.<platform A>, sensor.<platform B>]   (required)
 *   title:    optional heading (default: the stop name)
 *   legend:   false to hide the colour legend (default true)
 */
const COLORS = { red: '#e5484d', orange: '#f5a524', yellow: '#e8c547', green: '#3fb950', grey: '#8b949e' };

const I18N = {
  en: {
    red: "Can't make it", orange: 'Hurry', yellow: 'Just in time', green: 'Plenty of time', grey: 'Cancelled',
    names: ['Next', 'Then', 'After'], platform: 'Platform', bus: 'Bus', none: 'No departures right now',
    canc: 'Cancelled', now: 'Now', min: 'min', fallback: 'Västtrafik',
    delayed: (i) => `Line ${i.line} to ${i.destination} (${i.planned}) is ${i.delay} min late`,
    cancelled: (i) => `Line ${i.line} to ${i.destination} (${i.planned}) is cancelled`,
  },
  sv: {
    red: 'Hinns ej', orange: 'Skynda', yellow: 'Precis', green: 'Gott om tid', grey: 'Inställd',
    names: ['Nästa', 'Därefter', 'Sedan'], platform: 'Läge', bus: 'Buss', none: 'Inga avgångar just nu',
    canc: 'Inställd', now: 'Nu', min: 'min', fallback: 'Västtrafik',
    delayed: (i) => `Linje ${i.line} mot ${i.destination} (${i.planned}) är ${i.delay} min sen`,
    cancelled: (i) => `Linje ${i.line} mot ${i.destination} (${i.planned}) är inställd`,
  },
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

class VasttrafikBoardCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity && !(config.entities && config.entities.length)) throw new Error('entity or entities is required');
    this._config = config;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._render();
  }
  set hass(hass) { this._hass = hass; this._render(); }
  getCardSize() { return 4; }
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {}).filter((id) => {
      const a = hass.states[id].attributes || {};
      return id.startsWith('sensor.') && a.platform !== undefined && Array.isArray(a.departures);
    });
    return { type: 'custom:vasttrafik-board-card', entities: ids };
  }
  connectedCallback() { this._t = setInterval(() => this._tick(), 15000); }
  disconnectedCallback() { clearInterval(this._t); }
  _tick() { const c = this.shadowRoot && this.shadowRoot.getElementById('clock'); if (c) c.textContent = this._now(); }
  _now() { return new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }); }

  _render() {
    if (!this._config || !this.shadowRoot) return;
    const T = I18N[((this._hass && this._hass.language) || 'en').slice(0, 2)] || I18N.en;
    const ids = this._config.entities || [this._config.entity];
    const states = ids.map((id) => this._hass && this._hass.states[id]).filter(Boolean);
    const board = states.map((st) => ({
      platform: st.attributes.platform, line: st.attributes.line, destination: st.attributes.destination,
      departures: st.attributes.departures || [],
    }));
    // Disruption notices (shared per stop): structured issues + traffic situations from the API.
    const seen = new Set();
    const notices = [];
    states.forEach((st) => {
      (st.attributes.issues || []).forEach((i) => {
        const text = i.type === 'cancelled' ? T.cancelled(i) : T.delayed(i);
        if (!seen.has(text)) { seen.add(text); notices.push(text); }
      });
      (st.attributes.traffic_situations || []).forEach((s) => {
        const when = s.active ? '' : ` (${new Date(s.start).toLocaleString(((this._hass && this._hass.language) || 'en'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})`;
        const text = (s.description && s.description !== s.title ? `${s.title} ${s.description}` : s.title) + when;
        if (text && !seen.has(text)) { seen.add(text); notices.push(text); }
      });
    });
    const n = Math.max(1, ...board.map((b) => b.departures.length));
    const title = this._config.title || (states[0] && states[0].attributes.stop) || T.fallback;

    const cell = (d) => {
      if (!d) return '<div class="cell"></div>';
      const col = COLORS[d.color] || COLORS.grey;
      const big = d.cancelled ? T.canc : (d.minutes < 1 ? T.now : String(d.minutes));
      const unit = d.cancelled || d.minutes < 1 ? '' : `<span class="unit">${T.min}</span>`;
      const late = !d.cancelled && d.delay >= 2 ? `<span class="late">+${d.delay}</span>` : '';
      return `<div class="cell${d.cancelled ? ' cancelled' : ''}">
        <div class="num"><i class="dot" style="background:${col}"></i>${esc(big)}${unit}</div>
        <div class="sub">${esc(d.time)}${late}</div></div>`;
    };
    const rows = board.map((g) => `
      <div class="row">
        <div class="badge">${esc(g.line || '–')}</div>
        <div class="dest">
          <div class="name">${esc(g.destination || '–')}</div>
          <div class="mode"><ha-icon icon="mdi:bus"></ha-icon>${T.bus}</div>
        </div>
        ${Array.from({ length: n }, (_, i) => cell(g.departures[i])).join('')}
        <div class="plat">${esc(g.platform)}</div>
      </div>`).join('') || `<div class="none">${T.none}</div>`;

    const legend = this._config.legend === false ? '' :
      `<div class="legend">${['green', 'yellow', 'orange', 'red'].map((k) => `<span><i class="dot" style="background:${COLORS[k]}"></i>${T[k]}</span>`).join('')}</div>`;

    this.shadowRoot.innerHTML = `
      <style>
        ha-card { padding: 16px 20px 14px; --cols: ${n}; }
        .head { display: flex; justify-content: space-between; align-items: baseline; }
        .head .t, .head .clock { font-size: 1.6rem; font-weight: 700; color: var(--primary-text-color); }
        .head .clock { font-variant-numeric: tabular-nums; }
        .grid-head, .row { display: grid; grid-template-columns: auto 1fr repeat(var(--cols), 76px) 44px; column-gap: 8px; align-items: center; }
        .grid-head { margin-top: 10px; font-size: .9rem; font-weight: 600; color: var(--secondary-text-color); text-align: right; }
        .grid-head .sp { grid-column: 1 / 3; }
        .grid-head .plat-h { text-align: center; }
        .row { padding: 12px 0; border-top: 1px solid var(--divider-color); }
        .row:first-of-type { margin-top: 6px; }
        .badge { background: #ffff50; color: #0061eb; font-weight: 800; font-size: 1.5rem; line-height: 1; min-width: 46px; text-align: center; padding: 10px 8px; border-radius: 6px; }
        .name { font-size: 1.3rem; font-weight: 700; line-height: 1.15; color: var(--primary-text-color); }
        .mode { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; padding: 1px 8px 1px 4px; border-radius: 6px; font-size: .8rem; font-weight: 600; color: var(--secondary-text-color); background: var(--secondary-background-color); }
        .mode ha-icon { --mdc-icon-size: 16px; }
        .cell { text-align: right; }
        .num { display: inline-flex; align-items: baseline; gap: 6px; font-size: 1.9rem; font-weight: 700; line-height: 1.1; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
        .cell.cancelled .num { font-size: 1rem; color: var(--secondary-text-color); text-decoration: line-through; }
        .unit { font-size: .8rem; font-weight: 500; color: var(--secondary-text-color); margin-left: -2px; }
        .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; align-self: center; flex: none; }
        .sub { margin-top: 2px; font-size: .8rem; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .late { color: ${COLORS.orange}; font-weight: 700; margin-left: 5px; }
        .plat { width: 34px; height: 34px; margin-left: auto; border-radius: 50%; background: var(--primary-text-color); color: var(--card-background-color); font-weight: 800; display: flex; align-items: center; justify-content: center; font-size: 1.05rem; }
        .notice { display: flex; gap: 8px; align-items: flex-start; padding: 8px 0 0; font-size: .85rem; color: ${COLORS.orange}; }
        .notice ha-icon { --mdc-icon-size: 18px; flex: none; }
        .legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 12px; font-size: .75rem; color: var(--secondary-text-color); }
        .legend span { display: inline-flex; align-items: center; gap: 6px; }
        .none { padding: 18px 0; color: var(--secondary-text-color); }
      </style>
      <ha-card>
        <div class="head"><div class="t">${esc(title)}</div><div class="clock" id="clock">${this._now()}</div></div>
        <div class="grid-head"><span class="sp"></span>
          ${Array.from({ length: n }, (_, i) => `<span>${esc(T.names[i] || '')}</span>`).join('')}
          <span class="plat-h">${T.platform}</span></div>
        ${rows}
        ${notices.slice(0, 3).map((t) => `<div class="notice"><ha-icon icon="mdi:alert-outline"></ha-icon><span>${esc(t)}</span></div>`).join('')}
        ${legend}
      </ha-card>`;
  }
}
customElements.define('vasttrafik-board-card', VasttrafikBoardCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'vasttrafik-board-card', name: 'Västtrafik departure board',
  description: 'Next departures per platform, coloured by walking time', preview: false,
});
