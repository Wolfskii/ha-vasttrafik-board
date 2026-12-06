/* Västtrafik departure board - custom:vasttrafik-board-card
 * Shows the next departures per platform in the style of Västtrafik's stop boards.
 * Config: entities: [sensor.<platform A>, sensor.<platform B>], title: optional heading */
const COLORS = { red: '#ff5252', orange: '#ff9800', yellow: '#ffd740', green: '#4cd964', grey: '#8a8f98' };
const I18N = {
  en: { red: "Can't make it", orange: 'Hurry', yellow: 'Just in time', green: 'Plenty of time', grey: 'Cancelled',
        names: ['Next', 'Then', 'After'], platform: 'Platform', bus: 'Bus', none: 'No departures right now', canc: 'Canc.', now: 'Now', min: 'min', fallback: 'Västtrafik' },
  sv: { red: 'Hinns ej', orange: 'Skynda', yellow: 'Precis', green: 'Gott om tid', grey: 'Inställd',
        names: ['Nästa', 'Därefter', 'Sedan'], platform: 'Läge', bus: 'Buss', none: 'Inga avgångar just nu', canc: 'Inst.', now: 'Nu', min: 'min', fallback: 'Västtrafik' },
};

class VasttrafikBoardCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity && !(config.entities && config.entities.length)) throw new Error('entity or entities is required');
    this._config = config;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this._render();
  }
  set hass(hass) { this._hass = hass; this._render(); }
  getCardSize() { return 5; }
  static getStubConfig(hass) {
    // Pre-fill the card picker with this integration's sensors.
    const ids = Object.keys((hass && hass.states) || {}).filter(id => {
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
    const board = ids.map(id => this._hass && this._hass.states[id]).filter(Boolean).map(st => ({
      platform: st.attributes.platform, line: st.attributes.line, destination: st.attributes.destination,
      departures: st.attributes.departures || [], situations: st.attributes.traffic_situations || [] }));
    const situations = board.flatMap(b => b.situations).filter((v, i, a) => a.findIndex(x => x.title === v.title) === i);
    const first = ids.map(id => this._hass && this._hass.states[id]).find(Boolean);
    const n = Math.max(1, ...board.map(b => b.departures.length), 1);
    const names = T.names;
    const title = this._config.title || (first && first.attributes.stop) || T.fallback;
    const cell = (d, i) => {
      if (!d) return `<div class="cell empty">–</div>`;
      const col = COLORS[d.color] || COLORS.grey;
      const big = d.cancelled ? T.canc : (d.minutes < 1 ? T.now : d.minutes);
      const late = !d.cancelled && d.delay >= 2 ? `<span class="late">+${d.delay}</span>` : '';
      return `<div class="cell ${i === 0 ? 'first' : ''}" style="--c:${col}" title="${T[d.color] || ''}">
        <div class="big">${big}${d.cancelled || d.minutes < 1 ? '' : '<small>${T.min}</small>'}</div>
        <div class="sub">${d.time}${late}</div></div>`;
    };
    const rows = board.map(g => `
      <div class="row">
        <div class="badge">${g.line || '60'}</div>
        <div class="dest"><div class="name">${g.destination || '–'}</div><div class="mode">${T.bus} · ${T.platform} ${g.platform}</div></div>
        <div class="times">${Array.from({ length: n }, (_, i) => cell(g.departures && g.departures[i], i)).join('')}</div>
        <div class="plat">${g.platform}</div>
      </div>`).join('') || `<div class="none">${T.none}</div>`;
    this.shadowRoot.innerHTML = `
      <style>
        ha-card{background:linear-gradient(160deg,#1f242c,#171b21);color:#fff;border-radius:20px;padding:16px 18px;overflow:hidden}
        .head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}
        .head .t{font-size:1.5rem;font-weight:700;letter-spacing:.2px}
        .head .clock{font-size:1.5rem;font-weight:700;font-variant-numeric:tabular-nums;opacity:.95}
        .cols{display:grid;grid-template-columns:auto 1fr auto auto;gap:12px;font-size:.72rem;text-transform:uppercase;letter-spacing:.8px;opacity:.55;margin:6px 0 4px}
        .cols .names{display:grid;grid-template-columns:repeat(var(--n),64px);gap:8px;text-align:center}
        .row{display:grid;grid-template-columns:auto 1fr auto auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid rgba(255,255,255,.09)}
        .badge{background:#ffff50;color:#0061eb;font-weight:800;font-size:1.5rem;min-width:46px;text-align:center;padding:6px 8px;border-radius:9px}
        .name{font-size:1.2rem;font-weight:650;line-height:1.15}
        .mode{font-size:.75rem;opacity:.6;margin-top:3px}
        .times{display:grid;grid-template-columns:repeat(var(--n),64px);gap:8px}
        .cell{text-align:center;border-radius:12px;padding:6px 0 5px;background:rgba(255,255,255,.05);border-bottom:3px solid var(--c)}
        .cell.first{background:color-mix(in srgb,var(--c) 18%,transparent)}
        .cell.empty{opacity:.3;border-bottom-color:transparent}
        .big{font-size:1.45rem;font-weight:750;line-height:1.1;font-variant-numeric:tabular-nums}
        .big small{font-size:.6rem;font-weight:500;opacity:.7;margin-left:2px}
        .sub{font-size:.72rem;opacity:.7;margin-top:2px;font-variant-numeric:tabular-nums}
        .late{color:#ff8a65;font-weight:700;margin-left:4px}
        .plat{width:34px;height:34px;border-radius:50%;background:#fff;color:#111;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:1.05rem}
        .legend{display:flex;gap:12px;flex-wrap:wrap;font-size:.68rem;opacity:.65;margin-top:8px}
        .legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
        .warn{background:rgba(255,152,0,.12);border-left:3px solid #ff9800;border-radius:8px;padding:8px 10px;font-size:.8rem;margin-top:8px}
        .none{padding:18px 0;opacity:.6}
      </style>
      <ha-card style="--n:${n}">
        <div class="head"><div class="t">${title}</div><div class="clock" id="clock">${this._now()}</div></div>
        <div class="cols"><span></span><span></span><div class="names">${Array.from({ length: n }, (_, i) => `<span>${names[i] || ''}</span>`).join('')}</div><span>${T.platform}</span></div>
        ${rows}
        ${situations.map(s => `<div class="warn">⚠️ <b>${s.title}</b>${s.description ? ' – ' + s.description : ''}</div>`).join('')}
        <div class="legend">${['green','yellow','orange','red'].map(k => `<span><i style="background:${COLORS[k]}"></i>${T[k]}</span>`).join('')}</div>
      </ha-card>`;
  }
}
customElements.define('vasttrafik-board-card', VasttrafikBoardCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'vasttrafik-board-card', name: 'Västtrafik departure board', description: 'Next departures per platform, coloured by walking time', preview: false });
