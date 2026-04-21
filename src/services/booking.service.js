const dayjs = require('dayjs');
const { getSheet, appendSheet, replaceSheet } = require('./sheets.service');
const { generateSlots, filterAvailableSlots } = require('../utils/slots.util');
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

    await appendSheet('Citas!A2:H', [
        id,                 // 0
        chatId,             // 1
        nombre,             // 2
        fecha,              // 3
        hora,               // 4
        servicio.nombre,    // 5
        eventId,            // 6 ✅
        servicio.duracion   // 7 ✅
    ]);

    return {
        id,
        chatId,
        nombre,
        fecha,
        hora,
        servicio: servicio.nombre,
        eventId,
        duracion: servicio.duracion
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
        duracion: parseInt(r[6]),
        eventId: r[7]
    };
}

// ======================================================
// ✏️ ACTUALIZAR SOLO UNA FILA (PRO)
// ======================================================
async function updateBookingRow(booking) {
    const range = `Citas!A${booking.rowIndex}:H${booking.rowIndex}`;

    await replaceSheet(range, [[
        booking.id,
        booking.chatId,
        booking.nombre,
        booking.fecha,
        booking.hora,
        booking.servicio,
        booking.duracion,
        booking.eventId
    ]]);
}

// ======================================================
// ❌ CANCELAR (SIN BORRAR DATA)
// ======================================================
async function cancelBooking(id) {
    const booking = await getBookingById(id);
    if (!booking) return null;

    // puedes luego usar esto para métricas
    booking.estado = 'cancelado';

    await updateBookingRow(booking);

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