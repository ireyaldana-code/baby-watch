/*
 * events.js — modelo y almacenamiento de eventos del bebé.
 *
 * Lógica pura (sin DOM) para poder probarla en Node con `node --test`.
 * IMPORTANTE: solo ES5. El motor web del Gear S3 (Tizen 2.3.2–4.0) es antiguo:
 * nada de let/const, arrow functions, template literals, clases ni async.
 *
 * Formato persistido (localStorage, clave STORAGE_KEY, que no cambia aunque suba la versión):
 *   { "version": 3, "events": [ Event, ... ], "active": { "<type>": startMs },
 *     "activeAlarm": { "<type>": minutos } }      // aviso elegido para un cronómetro en curso (v3)
 * Event:
 *   { "id": "e<ms>-<n>", "type": "<EVENT_TYPES key>", "start": ms, "end": ms|null, "note": "",
 *     "source"?: "tap"|"timer"|"dial",          // cómo se registró (v2)
 *     "amount"?: número, "unit"?: "ml",          // biberón (v2)
 *     "med"?: "Vitamina D",                      // medicina (v2)
 *     "alarmMin"?: minutos }                     // aviso tras el inicio; 0 = sin aviso (v3)
 * Historial de versiones:
 *   v1 -> v2: solo añade campos opcionales; los eventos v1 se conservan tal cual.
 *   v2 -> v3: añade `alarmMin` opcional y `activeAlarm`; sin `alarmMin` se usa el valor por defecto.
 *
 * Ajustes (clave SETTINGS_KEY, aparte del historial): { "alarmMin": { "breast": 180, "bottle": 180 } }
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'bebelog.v1';
  var SCHEMA_VERSION = 3;
  var MAX_EVENTS = 2000; // el reloj tiene poca memoria: guardamos solo los más recientes

  // Catálogo de tipos. `timed: true` => se inicia y se para (duración).
  // Para añadir un tipo nuevo, sigue la skill .claude/skills/add-event-type.
  var EVENT_TYPES = {
  // Colores del estilo Nube (docs/diseno.md).
    feed_left:  { label: 'Pecho izq.', short: 'PI', color: '#ffb3c6', timed: true },
    feed_right: { label: 'Pecho der.', short: 'PD', color: '#ff8fab', timed: true },
    bottle:     { label: 'Biberón',    short: 'Bi', color: '#ffe29a', timed: false },
    poop:       { label: 'Caca',       short: 'Ca', color: '#e0b48a', timed: false },
    pee:        { label: 'Pis',        short: 'Pi', color: '#a0e7ff', timed: false },
    bath:       { label: 'Baño',       short: 'Ba', color: '#b9fbc0', timed: false },
    sleep:      { label: 'Sueño',      short: 'Su', color: '#9d8df1', timed: true }, // fuera del anillo en la v1
    medicine:   { label: 'Medicina',   short: 'Me', color: '#cdb4ff', timed: false }
  };

  var FEED_SIDES = ['feed_left', 'feed_right'];
  // Tomas que activan el aviso de "toca toma" (pecho y biberón).
  var ALARM_TYPES = ['feed_left', 'feed_right', 'bottle'];
  var ALARM_AFTER_MIN = 180; // por defecto: 3 h desde el INICIO de la toma
  var SETTINGS_KEY = 'bebelog.settings';
  var ALARM_RING_MIN = 60;   // pasada 1 h sin verlo, ya no se muestra el aviso
  var MIN_MS = 60000;
  var SOURCES = { tap: true, timer: true, dial: true };

  function range(from, to, step) {
    var out = [];
    for (var v = from; v <= to; v += step) { out.push(v); }
    return out;
  }

  // Valores que recorre el bisel en cada paso del dial (ver prototipo y docs/plan.md).
  var DIAL = {
    duration: range(1, 60, 1).concat(range(65, 180, 5)),                     // minutos
    ago: range(0, 15, 1).concat(range(20, 60, 5), range(75, 720, 15)),      // "hace X min"
    amount: range(10, 300, 10),                                             // ml de biberón
    alarm: [0].concat(range(30, 360, 15)),                                  // aviso en min; 0 = sin aviso
    medicine: ['Paracetamol', 'Ibuprofeno', 'Vitamina D', 'Suero oral', 'Otra']
  };

  // Mueve el índice del dial un paso (dir = +1 / -1) sin salirse de la lista.
  function dialMove(list, index, dir) {
    var i = index + (dir > 0 ? 1 : -1);
    if (i < 0) { return 0; }
    if (i > list.length - 1) { return list.length - 1; }
    return i;
  }

  // Índice del primer valor >= value (o el último si ninguno llega).
  function dialIndexOf(list, value) {
    for (var i = 0; i < list.length; i++) {
      if (list[i] >= value) { return i; }
    }
    return list.length - 1;
  }

  function isNum(v) { return typeof v === 'number' && !isNaN(v) && isFinite(v); }

  var idCounter = 0;
  function newId(now) {
    idCounter = (idCounter + 1) % 1000;
    return 'e' + now + '-' + idCounter;
  }

  function emptyState() {
    return { version: SCHEMA_VERSION, events: [], active: {}, activeAlarm: {} };
  }

  // Migra/valida datos leídos. Nunca lanza: si algo está corrupto, devuelve un estado válido.
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') { return emptyState(); }
    var state = emptyState();
    var list = raw.events && typeof raw.events === 'object' && raw.events.length ? raw.events : [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e && EVENT_TYPES[e.type] && typeof e.start === 'number') {
        var ev = {
          id: e.id || newId(e.start),
          type: e.type,
          start: e.start,
          end: typeof e.end === 'number' ? e.end : null,
          note: typeof e.note === 'string' ? e.note : ''
        };
        // Campos opcionales v2: solo se copian si son válidos.
        if (typeof e.source === 'string' && SOURCES[e.source]) { ev.source = e.source; }
        if (isNum(e.amount) && e.amount >= 0) { ev.amount = e.amount; }
        if (typeof e.unit === 'string' && e.unit) { ev.unit = e.unit; }
        if (typeof e.med === 'string' && e.med) { ev.med = e.med; }
        if (isNum(e.alarmMin) && e.alarmMin >= 0) { ev.alarmMin = e.alarmMin; }
        state.events.push(ev);
      }
    }
    if (raw.active && typeof raw.active === 'object') {
      for (var t in raw.active) {
        if (raw.active.hasOwnProperty(t) && EVENT_TYPES[t] && typeof raw.active[t] === 'number') {
          state.active[t] = raw.active[t];
        }
      }
    }
    if (raw.activeAlarm && typeof raw.activeAlarm === 'object') {
      for (var a in raw.activeAlarm) {
        if (raw.activeAlarm.hasOwnProperty(a) && typeof state.active[a] === 'number' &&
            isNum(raw.activeAlarm[a]) && raw.activeAlarm[a] >= 0) {
          state.activeAlarm[a] = raw.activeAlarm[a];
        }
      }
    }
    sortEvents(state.events);
    return state;
  }

  function sortEvents(list) {
    list.sort(function (a, b) { return b.start - a.start; }); // más reciente primero
  }

  /**
   * Crea un almacén sobre un backend tipo localStorage ({getItem, setItem}).
   * `clock` es opcional (función que devuelve ms) para poder testear.
   */
  function createStore(backend, clock) {
    var now = clock || function () { return Date.now(); };
    var state = load();
    var lastAddedId = null; // para que "deshacer" quite lo último registrado, no lo más reciente por hora

    function load() {
      try {
        var txt = backend.getItem(STORAGE_KEY);
        return txt ? normalize(JSON.parse(txt)) : emptyState();
      } catch (err) {
        return emptyState();
      }
    }

    function save() {
      if (state.events.length > MAX_EVENTS) { state.events.length = MAX_EVENTS; }
      state.version = SCHEMA_VERSION;
      backend.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    // Ojo: un timestamp puede ser 0 en tests, así que no usamos comprobaciones "truthy".
    function isRunning(type) {
      return typeof state.active[type] === 'number';
    }

    function assertType(type) {
      if (!EVENT_TYPES[type]) { throw new Error('Tipo de evento desconocido: ' + type); }
    }

    function add(ev) {
      state.events.unshift(ev);
      sortEvents(state.events);
      lastAddedId = ev.id;
      save();
      return ev;
    }

    function lastFeed() {
      for (var i = 0; i < state.events.length; i++) {
        if (FEED_SIDES.indexOf(state.events[i].type) !== -1) { return state.events[i]; }
      }
      return null;
    }

    return {
      // Registra un evento puntual (o lo inicia/para si es de duración). Devuelve el evento afectado.
      tap: function (type) {
        assertType(type);
        if (EVENT_TYPES[type].timed) {
          return isRunning(type) ? this.stop(type) : this.start(type);
        }
        var t = now();
        return add({ id: newId(t), type: type, start: t, end: null, note: '', source: 'tap' });
      },
      /**
       * Registra algo que ya pasó, con los valores elegidos en el dial.
       * opts: { agoMin: minutos desde el inicio (0 = ahora), durationMin?: solo tipos con duración,
       *         amount?: ml de biberón, med?: nombre de la medicina, note?: texto }
       */
      logPast: function (type, opts) {
        assertType(type);
        var o = opts || {};
        var ago = o.agoMin === undefined ? 0 : o.agoMin;
        if (!isNum(ago) || ago < 0) { throw new Error('agoMin no válido: ' + ago); }
        var start = now() - ago * MIN_MS;
        var ev = { id: newId(start), type: type, start: start, end: null, note: o.note || '', source: 'dial' };
        if (o.durationMin !== undefined) {
          if (!isNum(o.durationMin) || o.durationMin < 0) { throw new Error('durationMin no válido: ' + o.durationMin); }
          if (EVENT_TYPES[type].timed) { ev.end = start + o.durationMin * MIN_MS; }
        }
        if (o.amount !== undefined) {
          if (!isNum(o.amount) || o.amount < 0) { throw new Error('amount no válido: ' + o.amount); }
          ev.amount = o.amount;
          ev.unit = 'ml';
        }
        if (typeof o.med === 'string' && o.med) { ev.med = o.med; }
        if (o.alarmMin !== undefined) {
          if (!isNum(o.alarmMin) || o.alarmMin < 0) { throw new Error('alarmMin no válido: ' + o.alarmMin); }
          ev.alarmMin = o.alarmMin;
        }
        return add(ev);
      },
      // opts.alarmMin (opcional): aviso elegido al empezar; pasa a la toma al parar.
      start: function (type, opts) {
        assertType(type);
        if (!isRunning(type)) {
          state.active[type] = now();
          if (opts && isNum(opts.alarmMin) && opts.alarmMin >= 0) { state.activeAlarm[type] = opts.alarmMin; }
          save();
        }
        return { id: null, type: type, start: state.active[type], end: null, note: '' };
      },
      stop: function (type) {
        assertType(type);
        if (!isRunning(type)) { return null; }
        var begin = state.active[type];
        var ev = { id: newId(begin), type: type, start: begin, end: now(), note: '', source: 'timer' };
        if (isNum(state.activeAlarm[type])) { ev.alarmMin = state.activeAlarm[type]; }
        delete state.active[type];
        delete state.activeAlarm[type];
        return add(ev);
      },
      // Descarta un cronómetro en curso sin guardar nada.
      cancel: function (type) {
        assertType(type);
        if (!isRunning(type)) { return false; }
        delete state.active[type];
        delete state.activeAlarm[type];
        save();
        return true;
      },
      // Primer tipo con cronómetro en curso (de entre `types`), o null.
      runningType: function (types) {
        for (var i = 0; i < types.length; i++) {
          if (isRunning(types[i])) { return types[i]; }
        }
        return null;
      },
      // Deshace el último evento registrado en esta sesión (o el más reciente si no hay ninguno).
      // No toca los temporizadores activos.
      undo: function () {
        if (lastAddedId !== null) {
          var id = lastAddedId;
          lastAddedId = null;
          return this.remove(id);
        }
        var ev = state.events.shift() || null;
        if (ev) { save(); }
        return ev;
      },
      remove: function (id) {
        for (var i = 0; i < state.events.length; i++) {
          if (state.events[i].id === id) {
            if (id === lastAddedId) { lastAddedId = null; }
            var ev = state.events.splice(i, 1)[0];
            save();
            return ev;
          }
        }
        return null;
      },
      isActive: function (type) { return isRunning(type); },
      activeSince: function (type) { return isRunning(type) ? state.active[type] : null; },
      list: function (limit) {
        return state.events.slice(0, limit || state.events.length);
      },
      lastOf: function (type) {
        for (var i = 0; i < state.events.length; i++) {
          if (state.events[i].type === type) { return state.events[i]; }
        }
        return null;
      },
      // Último evento cuyo tipo esté en `types` (p. ej. cualquier toma).
      lastOfAny: function (types) {
        for (var i = 0; i < state.events.length; i++) {
          if (types.indexOf(state.events[i].type) !== -1) { return state.events[i]; }
        }
        return null;
      },
      /*
       * Toma de la que depende el aviso: la más reciente (pecho o biberón), contando un cronómetro
       * en curso. Devuelve { type, start, alarmMin (o null = por defecto), id (o null si está en
       * curso) } o null si no hay tomas.
       */
      alarmSource: function () {
        var src = null;
        for (var i = 0; i < state.events.length; i++) {
          var e = state.events[i];
          if (ALARM_TYPES.indexOf(e.type) !== -1) {
            src = { type: e.type, start: e.start, id: e.id, alarmMin: isNum(e.alarmMin) ? e.alarmMin : null };
            break;
          }
        }
        for (var j = 0; j < ALARM_TYPES.length; j++) {
          var t = ALARM_TYPES[j];
          if (isRunning(t) && (src === null || state.active[t] > src.start)) {
            src = { type: t, start: state.active[t], id: null, alarmMin: isNum(state.activeAlarm[t]) ? state.activeAlarm[t] : null };
          }
        }
        return src;
      },
      // Cambia el aviso de la toma que devuelve alarmSource() (0 = sin aviso).
      setAlarmMin: function (src, min) {
        if (!src || !isNum(min) || min < 0) { return false; }
        if (src.id === null) {
          if (!isRunning(src.type)) { return false; }
          state.activeAlarm[src.type] = min;
          save();
          return true;
        }
        for (var i = 0; i < state.events.length; i++) {
          if (state.events[i].id === src.id) {
            state.events[i].alarmMin = min;
            save();
            return true;
          }
        }
        return false;
      },
      /*
       * Hora (ms) a la que debe sonar el aviso: inicio de la toma más reciente + su aviso.
       * `settings` (opcional) da el aviso por defecto si la toma no tiene uno propio.
       * null si no hay tomas o si la toma tiene el aviso desactivado (0).
       */
      feedAlarmAt: function (settings) {
        var src = this.alarmSource();
        if (!src) { return null; }
        var min = src.alarmMin !== null ? src.alarmMin : defaultAlarmMin(settings, src.type);
        return min > 0 ? src.start + min * MIN_MS : null;
      },
      // Última toma de pecho (izquierdo o derecho); el biberón no cuenta para el lado.
      lastFeed: lastFeed,
      // ¿Se va a repetir el pecho de la última toma? (para pedir confirmación)
      isSameSideAsLast: function (type) {
        var last = lastFeed();
        return FEED_SIDES.indexOf(type) !== -1 && last !== null && last.type === type;
      },
      // Pecho que toca: el contrario al de la última toma, o null si no hay ninguna.
      suggestedSide: function () {
        var last = lastFeed();
        if (!last) { return null; }
        return last.type === 'feed_left' ? 'feed_right' : 'feed_left';
      },
      // Resumen del día local en curso (desde la medianoche).
      daySummary: function () {
        var d = new Date(now());
        d.setHours(0, 0, 0, 0);
        var since = d.getTime();
        var s = { feeds: 0, breastMin: 0, bottleMl: 0, poop: 0, pee: 0 };
        for (var i = 0; i < state.events.length; i++) {
          var e = state.events[i];
          if (e.start < since) { break; }
          if (FEED_SIDES.indexOf(e.type) !== -1) {
            s.feeds++;
            if (typeof e.end === 'number') { s.breastMin += Math.round((e.end - e.start) / MIN_MS); }
          } else if (e.type === 'bottle') {
            s.feeds++;
            if (isNum(e.amount)) { s.bottleMl += e.amount; }
          } else if (e.type === 'poop') {
            s.poop++;
          } else if (e.type === 'pee') {
            s.pee++;
          }
        }
        return s;
      },
      countSince: function (type, sinceMs) {
        var n = 0;
        for (var i = 0; i < state.events.length; i++) {
          var e = state.events[i];
          if (e.start < sinceMs) { break; }
          if (e.type === type) { n++; }
        }
        return n;
      },
      exportJSON: function () { return JSON.stringify(state); },
      clear: function () { state = emptyState(); lastAddedId = null; save(); }
    };
  }

  // "hace 1 h 5 min", "hace 3 min", "ahora"
  function formatAgo(fromMs, nowMs) {
    var mins = Math.floor((nowMs - fromMs) / 60000);
    if (mins < 1) { return 'ahora'; }
    if (mins < 60) { return 'hace ' + mins + ' min'; }
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return 'hace ' + h + ' h' + (m ? ' ' + m + ' min' : '');
  }

  // "12:05"
  function formatClock(ms) {
    var d = new Date(ms);
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  // "05:07" (mm:ss) o "1:05:07"
  function formatDuration(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var ss = (sec < 10 ? '0' : '') + sec;
    return h ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  // ---------- Ajustes (aviso por defecto) ----------
  function alarmKind(type) { return type === 'bottle' ? 'bottle' : 'breast'; }

  function normalizeSettings(raw) {
    var out = { alarmMin: { breast: ALARM_AFTER_MIN, bottle: ALARM_AFTER_MIN } };
    var a = raw && typeof raw === 'object' && raw.alarmMin && typeof raw.alarmMin === 'object' ? raw.alarmMin : {};
    if (isNum(a.breast) && a.breast >= 0) { out.alarmMin.breast = a.breast; }
    if (isNum(a.bottle) && a.bottle >= 0) { out.alarmMin.bottle = a.bottle; }
    return out;
  }

  function defaultAlarmMin(settings, type) {
    return normalizeSettings(settings).alarmMin[alarmKind(type)];
  }

  function loadSettings(backend) {
    try {
      var txt = backend.getItem(SETTINGS_KEY);
      return normalizeSettings(txt ? JSON.parse(txt) : null);
    } catch (err) {
      return normalizeSettings(null);
    }
  }

  function saveSettings(backend, settings) {
    try { backend.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings))); } catch (ignore) { /* sin espacio */ }
  }

  // "3 h", "2 h 30", "45 min" o "Sin aviso"
  function formatAlarm(min) {
    if (min === 0) { return 'Sin aviso'; }
    if (min < 60) { return min + ' min'; }
    var h = Math.floor(min / 60);
    var m = min % 60;
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '');
  }

  /*
   * Decide qué hacer con la alarma del sistema. Sin DOM ni tizen: testeable.
   *   rec:    alarma guardada { at: ms, id: "id de tizen"|null, acked: bool } o null
   *   target: hora deseada (store.feedAlarmAt()) o null
   * Devuelve { removeId: id a quitar del sistema o null, add: ms a programar o null, rec: nuevo registro }.
   */
  function planAlarm(rec, target, nowMs) {
    if (rec && rec.at === target) { return { removeId: null, add: null, rec: rec }; }
    var plan = { removeId: rec && rec.id ? rec.id : null, add: null, rec: null };
    if (typeof target === 'number' && target > nowMs) {
      plan.add = target;
      plan.rec = { at: target, id: null, acked: false };
    }
    return plan;
  }

  // ¿Hay que mostrar ahora el aviso de "toca toma"?
  function alarmDue(rec, nowMs) {
    return !!rec && typeof rec.at === 'number' && !rec.acked &&
      nowMs >= rec.at && nowMs - rec.at < ALARM_RING_MIN * MIN_MS;
  }

  // Texto corto con el dato del evento: "14 min", "90 ml", "Vitamina D" o "".
  function formatDetail(ev) {
    if (typeof ev.end === 'number') { return Math.round((ev.end - ev.start) / MIN_MS) + ' min'; }
    if (isNum(ev.amount)) { return ev.amount + ' ' + (ev.unit || 'ml'); }
    if (ev.med) { return ev.med; }
    return '';
  }

  // Cabecera de día para el registro: "HOY", "AYER" o "11/12".
  function dayLabel(ms, nowMs) {
    var d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    var today = d.getTime();
    if (ms >= today) { return 'HOY'; }
    d.setDate(d.getDate() - 1);
    if (ms >= d.getTime()) { return 'AYER'; }
    var x = new Date(ms);
    var dd = x.getDate();
    var mm = x.getMonth() + 1;
    return (dd < 10 ? '0' : '') + dd + '/' + (mm < 10 ? '0' : '') + mm;
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    EVENT_TYPES: EVENT_TYPES,
    FEED_SIDES: FEED_SIDES,
    ALARM_TYPES: ALARM_TYPES,
    ALARM_AFTER_MIN: ALARM_AFTER_MIN,
    ALARM_KEY: 'bebelog.alarm',
    SETTINGS_KEY: SETTINGS_KEY,
    alarmKind: alarmKind,
    normalizeSettings: normalizeSettings,
    defaultAlarmMin: defaultAlarmMin,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    formatAlarm: formatAlarm,
    planAlarm: planAlarm,
    alarmDue: alarmDue,
    DIAL: DIAL,
    dialMove: dialMove,
    dialIndexOf: dialIndexOf,
    createStore: createStore,
    normalize: normalize,
    formatAgo: formatAgo,
    formatClock: formatClock,
    formatDuration: formatDuration,
    formatDetail: formatDetail,
    dayLabel: dayLabel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.BabyEvents = api;
  }
}(this));
