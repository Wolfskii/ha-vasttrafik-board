/* Västtrafik departure board - custom:vasttrafik-board-card
 * Clean, flat departure board in the style of Västtrafik's stop boards.
 * Config:
 *   entities: [sensor.<platform A>, sensor.<platform B>]   (required)
 *   title:    optional heading (default: the stop name)
 *   legend:   false to hide the colour legend (default true)
 *   fullscreen: true to fill the whole view edge to edge (use in a panel view)
 */
const COLORS = { red: '#e5484d', orange: '#f5a524', yellow: '#e8c547', green: '#3fb950', grey: '#8b949e' };

// Material Design Icons (built into Home Assistant): how much of a rush the walk is.
const ICONS = { red: 'mdi:close-circle-outline', orange: 'mdi:run-fast', yellow: 'mdi:run', green: 'mdi:walk', grey: 'mdi:bus-alert' };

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
  getLayoutOptions() { return { grid_columns: 'full', grid_min_columns: 4 }; }
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {}).filter((id) => {
      const a = hass.states[id].attributes || {};
      return id.startsWith('sensor.') && a.platform !== undefined && Array.isArray(a.departures);
    });
    return { type: 'custom:vasttrafik-board-card', entities: ids };
  }
  connectedCallback() { this._t = setInterval(() => this._tick(), 15000); }
  disconnectedCallback() { clearInterval(this._t); if (this._ro) { this._ro.disconnect(); this._ro = null; } }
  // Keep destinations on one line: shrink the text (down to 70 %) before falling back to an ellipsis.
  _fit() {
    if (!this.shadowRoot) return;
    this.shadowRoot.querySelectorAll('.name').forEach((el) => {
      el.style.fontSize = '';
      let size = 1.45;
      while (el.scrollWidth > el.clientWidth + 1 && size > 1.0) { size -= 0.05; el.style.fontSize = size + 'em'; }
    });
  }
  _tick() { const c = this.shadowRoot && this.shadowRoot.getElementById('clock'); if (c) c.textContent = this._now(); }
  _now() { return new Date().toLocaleTimeString((this._hass && this._hass.language) || 'en', { hour: '2-digit', minute: '2-digit', hour12: false }); }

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
      <div class="sep"></div>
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
      `<div class="legend">${['green', 'yellow', 'orange', 'red', 'grey'].map((k) => `<span><ha-icon icon="${ICONS[k]}" style="color:${COLORS[k]}"></ha-icon>${T[k]}</span>`).join('')}</div>`;

    const full = this._config.fullscreen === true;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; height: 100%; }
        ha-card { height: 100%; box-sizing: border-box; overflow: hidden; }
        ha-card.full { border: none; border-radius: 0; box-shadow: none; background: var(--primary-background-color); }
        .wrap { container-type: inline-size; height: 100%; }
        /* Everything is sized in em from one base that grows with the available width. */
        .board { --cols: ${n}; box-sizing: border-box; height: 100%; display: flex; flex-direction: column;
          font-size: clamp(14px, calc(9px + 1.1cqw), 34px); padding: 1.5em 1.8em 1.3em; color: var(--primary-text-color); }
        .full .board { padding: 2em 3em 1.6em; }
        .head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: .5em; }
        .head .t, .head .clock { font-size: 1.8em; font-weight: 700; }
        .head .clock { font-variant-numeric: tabular-nums; }
        /* One shared grid for header and rows, so every column lines up exactly. */
        .table { display: grid; align-items: center; column-gap: 1.1em;
          grid-template-columns: auto minmax(7em, 1fr) repeat(var(--cols), minmax(var(--colmin, 5.6em), 6.8em)) 2.6em; }
        .row { display: contents; }
        .sep { grid-column: 1 / -1; border-top: 1px solid var(--divider-color); margin-top: .1em; }
        .row > * { margin: 1em 0; }
        .full .row > * { margin: 1.3em 0; }
        .hd { margin-top: .4em; padding-bottom: .5em; font-size: .85em; font-weight: 600; color: var(--secondary-text-color); text-align: left; }
        .hd.sp { grid-column: 1 / 3; }
        .hd.col { padding-left: 1.2em; }
        .hd.plat-h { text-align: center; }
        .badge { background: #ffff50; color: #0061eb; font-weight: 800; font-size: 1.7em; line-height: 1; min-width: 1.6em; text-align: center; padding: .4em .35em; border-radius: .22em; box-sizing: border-box; }
        .dest { min-width: 0; }
        .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 1.45em; font-weight: 700; line-height: 1.15; }
        .mode { display: inline-flex; align-items: center; gap: .3em; margin-top: .35em; padding: .1em .6em .1em .3em; border-radius: .4em; font-size: .78em; font-weight: 600; color: var(--secondary-text-color); background: var(--secondary-background-color); }
        .mode ha-icon { --mdc-icon-size: 1.2em; }
        .cell { position: relative; padding-left: 1.2em; text-align: left; }
        .cell .dot { position: absolute; left: .12em; top: .4em; }
        .num { display: inline-flex; align-items: baseline; gap: .35em; font-size: 2.1em; font-weight: 700; line-height: 1.1; font-variant-numeric: tabular-nums; }
        .cell.cancelled .num { font-size: 1.1em; color: var(--secondary-text-color); text-decoration: line-through; }
        .unit { font-size: .38em; font-weight: 500; color: var(--secondary-text-color); margin-left: -.2em; }
        .dot { display: inline-block; width: .3em; height: .3em; border-radius: 50%; align-self: center; flex: none; }
        .sub { margin-top: .15em; font-size: .8em; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .late { color: ${COLORS.orange}; font-weight: 700; margin-left: .4em; }
        .plat { width: 2.3em; height: 2.3em; margin-left: auto; border-radius: 50%; background: var(--primary-text-color); color: var(--card-background-color); font-weight: 800; display: flex; align-items: center; justify-content: center; font-size: 1.1em; }
        .notices { margin-top: .6em; }
        .notice { display: flex; gap: .5em; align-items: flex-start; padding: .35em 0; font-size: .85em; color: ${COLORS.orange}; }
        .notice ha-icon { --mdc-icon-size: 1.3em; flex: none; }
        .legend { display: flex; gap: 1.4em; flex-wrap: wrap; margin-top: 1em; font-size: .75em; color: var(--secondary-text-color); }
        .legend span { display: inline-flex; align-items: center; gap: .5em; }
        .legend ha-icon { --mdc-icon-size: 1.4em; }
        .none { grid-column: 1 / -1; padding: 1.2em 0; color: var(--secondary-text-color); }
        /* Responsive ladder, driven by the card's own width (not the screen). */
        @container (max-width: 720px) { .num { gap: .15em; } .unit { margin-left: 0; } .table { column-gap: .8em; } }
        @container (max-width: 580px) {
          .board { font-size: clamp(12px, calc(8px + 1.4cqw), 20px); padding: 1.2em 1.2em 1em; }
          .full .board { padding: 1.4em 1.4em 1.2em; }
          .row > * { margin: .8em 0; } .full .row > * { margin: .9em 0; }
          .table { --colmin: 4.8em; column-gap: .6em; }
          .cell, .hd.col { padding-left: 1em; }
        }
        @container (max-width: 460px) {
          .unit { display: none; }               /* hide "min" first, the numbers stay readable */
          .mode { display: none; }
          .table { --colmin: 3.4em; }
          .badge { font-size: 1.4em; } .name { font-size: 1.25em; }
          .num { font-size: 1.9em; }
        }
        @container (max-width: 340px) {
          .legend { display: none; }
          .plat { width: 1.9em; height: 1.9em; font-size: .95em; }
          .table { grid-template-columns: auto minmax(0, 1fr) repeat(var(--cols), minmax(3em, 1fr)) 2.1em; }
        }
      </style>
      <ha-card class="${full ? 'full' : ''}"><div class="wrap"><div class="board">
        <div class="head"><div class="t">${esc(title)}</div><div class="clock" id="clock">${this._now()}</div></div>
        <div class="table"><span class="hd sp"></span>
          ${Array.from({ length: n }, (_, i) => `<span class="hd col">${esc(T.names[i] || '')}</span>`).join('')}
          <span class="hd plat-h">${T.platform}</span>
          ${rows}</div>
        <div class="notices">${notices.slice(0, 3).map((t) => `<div class="notice"><ha-icon icon="mdi:alert-outline"></ha-icon><span>${esc(t)}</span></div>`).join('')}</div>
        ${legend}
      </div></div></ha-card>`;
    this._fit();
    if (!this._ro && window.ResizeObserver) { this._ro = new ResizeObserver(() => this._fit()); this._ro.observe(this); }
  }
}
customElements.define('vasttrafik-board-card', VasttrafikBoardCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'vasttrafik-board-card', name: 'Västtrafik departure board',
  description: 'Next departures per platform, coloured by walking time', preview: false,
});
