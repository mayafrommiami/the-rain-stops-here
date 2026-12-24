import { SIGNAL_MINUTE, SEASONS, MODES } from '../content/world.js';

export const DAY = 1440;
export const REGION_RATES = {
  station: 22,
  ward: 17,
  canopy: 14,
  lungworks: 18,
  salt: 24,
  orchard: 12,
  engine: 18,
  sound: 18,
  northIce: 18,
  southCoast: 18,
};

export function absoluteMinute(calendar) {
  return (calendar.day - 1) * DAY + calendar.minute;
}

export function dayFromAbsolute(value) {
  return Math.floor(value / DAY) + 1;
}

export function minuteFromAbsolute(value) {
  return ((value % DAY) + DAY) % DAY;
}

export function formatClock(minute) {
  const m = ((Math.trunc(minute) % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// Half-open at the starting minute and inclusive at the ending minute:
// a tick that steps from 18:11 to 18:12 crosses once, while sitting on 18:12
// does not cross again.
export function signals(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0;
  const eps = 1e-9;
  const firstDay = Math.floor(from / DAY);
  const lastDay = Math.floor(to / DAY);
  let count = 0;
  for (let day = firstDay; day <= lastDay; day++) {
    const mark = day * DAY + SIGNAL_MINUTE;
    if (mark > from + eps && mark <= to + eps) count++;
  }
  return count;
}

export function seasonOf(day) {
  return SEASONS[Math.floor((Math.max(1, day) - 1) / 7) % SEASONS.length];
}

export function dayPhase(minute) {
  if (minute < 300 || minute >= 1230) return 'night';
  if (minute < 450) return 'dawn';
  if (minute < 1080) return 'day';
  return 'dusk';
}

export function calendarRate(state) {
  const mode = MODES[state.mode] || MODES.wanderer;
  const region = state.player.region;
  if (state.calendar.opening) return 1 / 3; // one game minute per three active seconds
  const dayMinutes = REGION_RATES[region] || 18;
  const customSpeed = state.mode === 'custom' ? (state.settings.customDaySpeed || 1) : 1;
  const modeSpeed = state.mode === 'oneWay' ? 1.6 : 1;
  return (DAY / (dayMinutes * 60)) * customSpeed * modeSpeed * (mode.fatal ? 1 : 1);
}

export function weatherForDay(seed, day) {
  // The first night is deliberately calm. A garden shower follows on day two;
  // later days cycle through deterministic, conserved fronts.
  if (day === 1) return { id: 'clear', name: 'Clearing evening', rain: 0, intensity: 0, wind: 0.2, warningUntil: 0 };
  if (day === 2) return { id: 'drizzle', name: 'Garden drizzle', rain: 0.035, intensity: 0.35, wind: 0.32, warningUntil: 0 };
  const x = Math.imul((seed | 0) ^ Math.imul(day, 0x9e3779b1), 0x85ebca6b) >>> 0;
  const pattern = x % 7;
  if (pattern <= 1) return { id: 'clear', name: 'Dry interval', rain: 0, intensity: 0, wind: 0.22, warningUntil: 0 };
  if (pattern === 2) return { id: 'drizzle', name: 'Soft front', rain: 0.035, intensity: 0.38, wind: 0.38, warningUntil: 0 };
  if (pattern <= 4) return { id: 'rain', name: 'Long garden rain', rain: 0.085, intensity: 0.66, wind: 0.58, warningUntil: 0 };
  return { id: 'downpour', name: 'Storm front', rain: 0.15, intensity: 1, wind: 0.86, warningUntil: 0 };
}

export function weatherAt(state) {
  // The calendar rolls a fresh front onto calendar.weather at every dawn
  // (see addGameMinutes); prefer it over the day-one seed in state.weather,
  // which is written once when the journey is created.
  const rolled = state?.calendar?.weather;
  if (rolled && rolled.id) return rolled;
  if (state.weather && state.weather.id) return state.weather;
  return weatherForDay(state.seed, state.calendar.day);
}

export function addGameMinutes(state, delta, hooks = {}) {
  if (!(delta > 0) || !Number.isFinite(delta)) return [];
  const events = [];
  let remaining = delta;
  let guard = 0;
  while (remaining > 1e-9 && guard++ < 10000) {
    const cal = state.calendar;
    const oldAbs = absoluteMinute(cal);
    const minuteTarget = Math.floor(oldAbs + 1e-9) + 1;
    const untilMinute = Math.max(1e-6, minuteTarget - oldAbs);
    const untilMidnight = Math.max(1e-6, DAY - cal.minute);
    // Opening pacing stops exactly at the first evening signal.
    const openingUntilSignal = cal.opening
      ? Math.max(0, SIGNAL_MINUTE - cal.minute)
      : Infinity;
    const step = Math.min(remaining, untilMinute, untilMidnight, openingUntilSignal || Infinity);
    if (!(step > 1e-9)) {
      if (cal.opening && cal.minute >= SIGNAL_MINUTE) break;
      remaining = 0;
      break;
    }
    const nextAbs = oldAbs + step;
    const crossed = signals(oldAbs, nextAbs);
    cal.gameRemainder = (cal.gameRemainder || 0) + step;
    while (cal.gameRemainder >= 1 - 1e-8) {
      cal.gameRemainder -= 1;
      if (cal.gameRemainder < 0) cal.gameRemainder = 0;
      if (hooks.minute) events.push(...(hooks.minute(state, 1) || []));
    }
    cal.minute = minuteFromAbsolute(nextAbs);
    cal.day = dayFromAbsolute(nextAbs);
    if (cal.minute === 0) {
      cal.season = seasonOf(cal.day);
      cal.weather = weatherForDay(state.seed, cal.day);
      state.world.weatherHistory = [...(state.world.weatherHistory || []), { day: cal.day, id: cal.weather.id }].slice(-30);
      events.push({ type: 'dawn', day: cal.day, weather: cal.weather.id });
    }
    if (crossed) {
      events.push({ type: 'signal', day: currentDayForMinute(nextAbs - 1e-6), minute: SIGNAL_MINUTE });
      cal.lastSignalDay = currentDayForMinute(nextAbs - 1e-6);
      cal.signalPending = true;
      cal.signalDays = [...new Set([...(cal.signalDays || []), cal.lastSignalDay])];
      if (cal.opening) {
        cal.opening = false;
        cal.minute = SIGNAL_MINUTE;
        cal.day = currentDayForMinute(nextAbs - 1e-6);
        remaining = 0;
        break;
      }
    }
    remaining -= step;
  }
  return events;
}

function currentDayForMinute(absMinute) {
  // At an exact boundary, crossing belongs to the day that just ended.
  return Math.floor((absMinute + 1e-6) / DAY) + 1;
}

export function advanceActiveSeconds(state, activeSeconds, hooks = {}) {
  if (!(activeSeconds > 0) || !Number.isFinite(activeSeconds)) return [];
  const cal = state.calendar;
  cal.activeSeconds = (cal.activeSeconds || 0) + activeSeconds;
  const gameMinutes = activeSeconds * calendarRate(state);
  return addGameMinutes(state, gameMinutes, hooks);
}

export function sleepToMorning(state, hooks = {}) {
  const cal = state.calendar;
  if (!state.player.sheltered) return { ok: false, reason: 'Sleep needs a dry shelter.' };
  if (cal.opening || cal.signalPending) return { ok: false, reason: 'The first evening signal has not passed yet.' };
  let delta;
  if (cal.minute >= 6 * 60) delta = DAY - cal.minute + 6 * 60;
  else delta = 6 * 60 - cal.minute;
  if (delta < 1) delta += DAY;
  const events = addGameMinutes(state, delta, hooks);
  state.player.energy = 100;
  state.player.health = 6;
  state.player.exposure = 0;
  state.player.hunger = Math.max(38, state.player.hunger - 18);
  return { ok: true, delta, events };
}

export function waitGameMinutes(state, minutes, hooks = {}) {
  const events = addGameMinutes(state, Math.max(0, minutes), hooks);
  return { ok: true, minutes, events };
}

export function nextSignalAbsolute(calendar) {
  const abs = absoluteMinute(calendar);
  const todayMark = (calendar.day - 1) * DAY + SIGNAL_MINUTE;
  return abs < todayMark ? todayMark : todayMark + DAY;
}
