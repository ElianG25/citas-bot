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

async function updateCalendarEvent(eventId, data = {}) {
  try {

    if (!eventId) return;

    eventId = eventId.trim();

    const event = {};

    // 🟢 CAMBIO DE FECHA / HORA
    if (data.fecha && data.hora && data.servicio) {

      const start = dayjs(`${data.fecha} ${data.hora}`);
      const end = start.add(data.servicio.duracion, 'minute');

      event.start = {
        dateTime: start.format('YYYY-MM-DDTHH:mm:ss'),
        timeZone: 'America/Santo_Domingo'
      };

      event.end = {
        dateTime: end.format('YYYY-MM-DDTHH:mm:ss'),
        timeZone: 'America/Santo_Domingo'
      };

      event.summary = `${data.nombre} | ${data.servicio.nombre}`;
    }

    // 🟢 CAMBIO DE COLOR
    if (data.colorId) {
      event.colorId = data.colorId;
    }

    // 🔥 NO enviar eventId dentro del resource
    const res = await calendar.events.patch({
      calendarId: CALENDAR_ID,
      eventId,
      resource: event
    });

    return res.data.id;

  } catch (err) {

    // ⚠️ evitar romper el flujo si el evento no existe
    if (err.code === 404) {
      console.warn(`⚠️ Evento no encontrado en Calendar: ${eventId}`);
      return null;
    }

    console.error('Calendar update error:', err);
    throw err;
  }
}


module.exports = {
  createCalendarEvent,
  deleteCalendarEvent,
  updateCalendarEvent
};