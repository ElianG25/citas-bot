const dayjs = require('dayjs');
const { getSheet, appendSheet, replaceSheet } = require('./sheets.service');
const { generateSlots, filterAvailableSlots } = require('../utils/slots.util');
const { deleteCalendarEvent } = require('./calendar.service');
const { createCalendarEvent } = require('./calendar.service');

// ======================================================
// 🧾 SERVICIOS
// ======================================================
async function getServices() {
    const rows = await getSheet('Servicios!A2:D');

    return rows
        .filter(r => r.length >= 3)
        .map(r => ({
            id: r[0],
            nombre: r[1],
            duracion: parseInt(r[2]),
            precio: r[3]
        }));
}

// ======================================================
// ⚙️ CONFIG
// ======================================================
async function getConfig() {
    const rows = await getSheet('Config!A2:D');

    if (!rows.length) return null;

    const row = rows[0];

    return {
        nombre_negocio: row[0],
        apertura: row[1],
        cierre: row[2],
        intervalo: parseInt(row[3])
    };
}

// ======================================================
// 👤 CLIENTES
// ======================================================
async function getClient(chatId) {
    const rows = await getSheet('Clientes!A2:C');

    const row = rows.find(r => String(r[0]) === String(chatId));

    if (!row) return null;

    return {
        chatId: row[0],
        nombre: row[1],
        createdAt: row[2]
    };
}

async function saveClient(chatId, nombre) {
    const existing = await getClient(chatId);

    if (existing) return existing;

    await appendSheet('Clientes!A2:C', [
        chatId,
        nombre,
        new Date().toISOString()
    ]);

    return { chatId, nombre };
}

// ======================================================
// 📅 CREAR CITA
// ======================================================
async function createBooking({ servicio, fecha, hora, nombre, chatId }) {

    const id = Date.now();


    const eventId = await createCalendarEvent({
        servicio,
        fecha,
        hora,
        nombre,
        duracion: servicio.duracion
    });

    const bookings = await getBookingsByDate(fecha);

    const isTaken = bookings.some(b => {
        const startA = dayjs(`${fecha} ${hora}`);
        const endA = startA.add(servicio.duracion, 'minute');

        const startB = dayjs(`${b.fecha} ${b.hora}`);
        const endB = startB.add(b.duracion, 'minute');

        return startA.isBefore(endB) && endA.isAfter(startB);
    });

    if (isTaken) {
        const err = new Error('SLOT_TAKEN');
        throw err;
    }

    await appendSheet('Citas!A2:I', [
        id,                 // 0
        chatId,             // 1
        nombre,             // 2
        fecha,              // 3
        hora,               // 4
        servicio.nombre,    // 5
        eventId,            // 6 
        servicio.duracion,  // 7
        '0'                 // 8
    ]);

    return {
        id,
        chatId,
        nombre,
        fecha,
        hora,
        servicio: servicio.nombre,
        eventId,
        duracion: servicio.duracion,
        reminderSent: '0'
    };
}

// ======================================================
// 📆 CITAS POR FECHA
// ======================================================
async function getBookingsByDate(fecha) {
    const rows = await getSheet('Citas!A2:H');

    return rows
        .filter(r => r.length >= 7 && r[3] === fecha)
        .map(r => ({
            id: r[0],
            chatId: r[1],
            nombre: r[2],
            fecha: r[3],
            hora: r[4],
            servicio: r[5],
            eventId: r[6],
            duracion: parseInt(r[7])
        }));
}

// ======================================================
// 👤 CITAS DE USUARIO
// ======================================================
async function getUserBookings(chatId) {
    const rows = await getSheet('Citas!A2:H');

    return rows
        .filter(r => String(r[1]) === String(chatId))
        .map(r => ({
            id: r[0],
            chatId: r[1],
            nombre: r[2],
            fecha: r[3],
            hora: r[4],
            servicio: r[5],
            eventId: r[6],
            duracion: parseInt(r[7])
        }));
}

// ======================================================
// 🔍 OBTENER CITA POR ID (CON ROW INDEX)
// ======================================================
async function getBookingById(id) {
    const rows = await getSheet('Citas!A2:H');

    const index = rows.findIndex(r => String(r[0]) === String(id));
    if (index === -1) return null;

    const r = rows[index];

    return {
        rowIndex: index + 2,
        id: r[0],
        chatId: r[1],
        nombre: r[2],
        fecha: r[3],
        hora: r[4],
        servicio: r[5],
        eventId: r[6],
        duracion: parseInt(r[7])
    };
}

// ======================================================
// ✏️ ACTUALIZAR SOLO UNA FILA (PRO)
// ======================================================
async function updateBookingRow(booking) {
    const range = `Citas!A${booking.rowIndex}:I${booking.rowIndex}`;

    await replaceSheet(range, [[
        booking.id,
        booking.chatId,
        booking.nombre,
        booking.fecha,
        booking.hora,
        booking.servicio,
        booking.eventId,
        booking.duracion,
        booking.reminderSent || '0'
    ]]);
}

// ======================================================
// ❌ CANCELAR (SIN BORRAR DATA)
// ======================================================
async function cancelBooking(id) {
    const booking = await getBookingById(id);
    if (!booking) return null;

    if (booking.eventId && booking.eventId.length > 10) {
        try {
            await deleteCalendarEvent(booking.eventId);
        } catch (err) {
            console.error('Error borrando evento:', err.message);
        }
    }

    const rows = await getSheet('Citas!A2:I');

    const filtered = rows.filter(r => String(r[0]) !== String(id));

    await replaceSheet('Citas!A2:I', filtered);

    return booking;
}

// ======================================================
// ⏰ DISPONIBILIDAD
// ======================================================
async function getAvailableSlots(fecha, config, servicio) {

    const allSlots = generateSlots(
        config.apertura,
        config.cierre,
        config.intervalo
    );

    const bookings = await getBookingsByDate(fecha);

    return filterAvailableSlots(
        allSlots,
        bookings,
        servicio.duracion
    );
}

// ======================================================
// 📦 EXPORTS
// ======================================================
module.exports = {
    getServices,
    getConfig,
    createBooking,
    getBookingsByDate,
    getBookingById,
    getAvailableSlots,
    getUserBookings,
    updateBookingRow,
    cancelBooking,
    getClient,
    saveClient
};