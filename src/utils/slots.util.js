const customParseFormat = require('dayjs/plugin/customParseFormat');
const dayjs = require('dayjs');
dayjs.extend(customParseFormat);

// ===== GENERAR HORARIOS =====
function generateSlots(open, close, interval) {
    const slots = [];

    let current = dayjs(`2026-01-01 ${open}`);
    const end = dayjs(`2026-01-01 ${close}`);

    while (current.isBefore(end)) {
        slots.push(current.format('HH:mm'));
        current = current.add(interval, 'minute');
    }

    return slots;
}

// ===== FILTRAR DISPONIBLES =====
function filterAvailableSlots(slots, bookings, duration) {
    return slots.filter(slot => {

        const slotStart = toMinutes(slot);
        const slotEnd = slotStart + duration;

        for (const booking of bookings) {
            const bookedStart = toMinutes(booking.hora);
            const bookedEnd = bookedStart + duration;

            const overlap =
                slotStart < bookedEnd &&
                slotEnd > bookedStart;

            if (overlap) return false;
        }

        return true;
    });
}

// ===== UTILIDAD =====
function toMinutes(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

function formatHour12(time) {
    return dayjs(`2026-01-01 ${time}`).format('hh:mm A');
}

require('dayjs/locale/es');
dayjs.locale('es');

function formatDatePretty(date) {
    return dayjs(date).format('dddd D [de] MMMM, YYYY');
}

function parseHourTo24(text) {
  if (!text) return null;

  const clean = text.trim().toUpperCase();

  const formats = [
    'h:mm A',
    'hh:mm A',
    'h:mmA',
    'hh:mmA',
    'HH:mm'
  ];

  for (const format of formats) {
    const parsed = dayjs(clean, format, true);
    if (parsed.isValid()) {
      return parsed.format('HH:mm');
    }
  }

  return null;
}

// ✅ EXPORT CORRECTO
module.exports = {
    generateSlots,
    filterAvailableSlots,
    formatDatePretty,
    formatHour12,
    parseHourTo24
};