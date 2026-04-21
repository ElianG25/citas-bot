const { google } = require('googleapis');
const dayjs = require('dayjs');

const auth = new google.auth.GoogleAuth({
  keyFile: 'credentials.json',
  scopes: ['https://www.googleapis.com/auth/calendar']
});

const calendar = google.calendar({ version: 'v3', auth });

const CALENDAR_ID = process.env.CALENDAR_ID;

// 🎨 Colores:
// 5 = amarillo
// 2 = verde

async function createCalendarEvent({ nombre, servicio, fecha, hora }) {
  const startDateTime = `${fecha}T${hora}:00`;
  
  const endDateTime = new Date(startDateTime);
  endDateTime.setMinutes(endDateTime.getMinutes() + servicio.duracion);

  const event = {
    summary: `${nombre} | ${servicio.nombre}`,
    description: `Cliente: ${nombre}`,
    start: {
      dateTime: startDateTime,
      timeZone: 'America/Santo_Domingo'
    },
    end: {
      dateTime: endDateTime.toISOString(),
      timeZone: 'America/Santo_Domingo'
    },
    colorId: '5' // 🟡 amarillo
  };

  const res = await calendar.events.insert({
    calendarId: CALENDAR_ID,
    resource: event
  });

  return res.data.id;
}

async function deleteCalendarEvent(eventId) {

    if (!eventId) return; // evita crash

    await calendar.events.delete({
        auth,
        calendarId: process.env.CALENDAR_ID,
        eventId
    });
}

async function updateCalendarEvent(eventId, { servicio, fecha, hora, nombre }) {

    const start = `${fecha}T${hora}:00`;
    const end = dayjs(start).add(servicio.duracion, 'minute').toISOString();

    const event = {
        summary: `${nombre} | ${servicio.nombre}`,
        description: `Cliente: ${nombre} [REAGENDADO]`,
        start: {
            dateTime: start,
            timeZone: 'America/Santo_Domingo'
        },
        end: {
            dateTime: end,
            timeZone: 'America/Santo_Domingo'
        },
        colorId: '5' // 🟡 amarillo
    };

    const res = await calendar.events.update({
        auth,
        calendarId: process.env.CALENDAR_ID,
        eventId,
        resource: event
    });

    return res.data.id;
}

// 🔄 cambiar a verde (confirmado)
async function confirmEvent(eventId) {
  await calendar.events.patch({
    calendarId: CALENDAR_ID,
    eventId,
    resource: {
      colorId: '2' // 🟢 verde
    }
  });
}

module.exports = {
  createCalendarEvent,
  deleteCalendarEvent,
  updateCalendarEvent,
  confirmEvent
};