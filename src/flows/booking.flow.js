const { getUser, updateUser, resetUser } = require('../models/user.model');
const {
    getServices,
    getConfig,
    createBooking,
    getAvailableSlots,
    getClient,
    saveClient,
    getUserBookings,
    getBookingById,
    updateBookingRow,
    cancelBooking
} = require('../services/booking.service');

const { updateCalendarEvent } = require('../services/calendar.service');
const dayjs = require('dayjs');
const { formatHour12, formatDatePretty, parseHourTo24 } = require('../utils/slots.util');

// 🔥 NECESARIO
async function showMainMenu(bot, chatId) {
    const config = await getConfig();

    await bot.sendMessage(chatId, `
🏠 <b>Menú principal</b>

👋 Bienvenido a <b>${config.nombre_negocio}</b>

1️⃣ Agendar cita  
2️⃣ Ver servicios  
3️⃣ Mis citas  
4️⃣ Hablar con humano  

✍️ Escribe una opción
`, { parse_mode: 'HTML' });
}

async function handleFlow(bot, msg) {
    const chatId = msg.chat.id;
    const text = msg.text?.trim();

    if (!text) return;

    const user = getUser(chatId);
    const normalized = text.toLowerCase();

    // ===== MENU =====
    if (user.state === 'menu') {

        if (!['1', '2', '3', '4'].includes(text)) {
            await showMainMenu(bot, chatId);
            return;
        }

        // ===== AGENDAR =====
        if (text === '1') {
            const services = await getServices();

            const list = services
                .map(s => `• <b>${s.id}</b> — ${s.nombre} (${s.duracion} min) — <b>RD$${s.precio}</b>`)
                .join('\n');

            await updateUser(chatId, {
                state: 'servicio',
                data: {}
            });

            await bot.sendMessage(chatId, `
💇 <b>Selecciona un servicio</b>

${list}

✍️ <i>Responde con el número</i>
`, { parse_mode: 'HTML' });

            return;
        }

        // ===== SERVICIOS =====
        if (text === '2') {
            const services = await getServices();

            const list = services
                .map(s => `• <b>${s.id}</b> — ${s.nombre} (${s.duracion} min) — <b>RD$${s.precio}</b>`)
                .join('\n');

            await bot.sendMessage(chatId, `
💇 <b>Servicios disponibles</b>

${list}

(Escribe <b>menu</b> para volver)
`, { parse_mode: 'HTML' });

            return;
        }

        // ===== MIS CITAS =====
        if (text === '3') {

            const bookings = await getUserBookings(chatId);

            if (!bookings.length) {
                await bot.sendMessage(chatId, `
📭 <b>No tienes citas registradas</b>
`, { parse_mode: 'HTML' });

                await showMainMenu(bot, chatId);
                return;
            }

            const list = bookings.map((b, i) =>
                `<b>${i + 1}️⃣ ${b.servicio}</b>
📅 ${formatDatePretty(b.fecha)}
<b>⏰ ${formatHour12(b.hora)}</b>`
            ).join('\n\n');

            await updateUser(chatId, {
                state: 'mis_citas',
                data: { bookings }
            });

            await bot.sendMessage(chatId, `
📅 <b>Tus citas</b>

${list}

✍️ Escribe:
• número de cita para opciones
• o "menu" para salir
`, { parse_mode: 'HTML' });

            return;
        }

        // ===== HUMANO =====
        if (text === '4') {
            await bot.sendMessage(chatId, `
📞 Un humano te contactará pronto
`, { parse_mode: 'HTML' });

            return;
        }
    }


    // ===== MIS CITAS =====
    else if (user.state === 'mis_citas') {

        const bookings = user.data.bookings || [];
        const index = parseInt(text) - 1;

        if (normalized === 'menu') {
            resetUser(chatId);
            await showMainMenu(bot, chatId);
            return;
        }

        if (isNaN(index) || !bookings[index]) {
            await bot.sendMessage(chatId, '❌ Selección inválida');
            return;
        }

        const selected = bookings[index];

        await updateUser(chatId, {
            state: 'accion_cita',
            data: { bookingId: selected.id }
        });

        await bot.sendMessage(chatId, `
    📌 <b>Cita seleccionada</b>

    💇 ${selected.servicio}
    📅 ${formatDatePretty(selected.fecha)}
    ⏰ ${formatHour12(selected.hora)}

    ¿Qué deseas hacer?

    1️⃣ Cancelar
    2️⃣ Reagendar
    `, { parse_mode: 'HTML' });

        return;
    }


    // ===== ACCION CITA =====
    else if (user.state === 'accion_cita') {

        const { bookingId } = user.data;

        const booking = await getBookingById(bookingId);

        if (!booking) {
            await bot.sendMessage(chatId, '❌ Cita no encontrada');
            resetUser(chatId);
            return;
        }

        // ===== CANCELAR =====
        if (text === '1') {

            try {
                await cancelBooking(booking);

                await bot.sendMessage(chatId, `
    ❌ <b>Cita cancelada correctamente</b>
    `, { parse_mode: 'HTML' });

                resetUser(chatId);
                await showMainMenu(bot, chatId);

            } catch (err) {
                console.error(err);
                await bot.sendMessage(chatId, '❌ Error cancelando cita');
            }

            return;
        }

        // ===== REAGENDAR =====
        if (text === '2') {

            await updateUser(chatId, {
                state: 'reagendar_fecha',
                data: {
                    bookingId: booking.id,
                    servicio: {
                        nombre: booking.servicio,
                        duracion: booking.duracion
                    }
                }
            });

            await bot.sendMessage(chatId, `
    🔁 <b>Reagendar cita</b>

    📅 Elige nuevo día:

    1️⃣ Hoy  
    2️⃣ Mañana  
    3️⃣ Pasado mañana  
    `, { parse_mode: 'HTML' });

            return;
        }

        await bot.sendMessage(chatId, '❌ Opción inválida');
        return;
    }


    // ===== REAGENDAR FECHA =====
    else if (user.state === 'reagendar_fecha') {

        let fecha;

        if (text === '1') fecha = dayjs().format('YYYY-MM-DD');
        else if (text === '2') fecha = dayjs().add(1, 'day').format('YYYY-MM-DD');
        else if (text === '3') fecha = dayjs().add(2, 'day').format('YYYY-MM-DD');
        else {
            await bot.sendMessage(chatId, '❌ Opción inválida');
            return;
        }

        const config = await getConfig();

        let slots = await getAvailableSlots(
            fecha,
            config,
            user.data.servicio
        );

        // 🔥 FILTRO HORAS PASADAS (IGUAL QUE AGENDAR)
        if (fecha === dayjs().format('YYYY-MM-DD')) {
            const now = dayjs();

            slots = slots.filter(slot => {
                const slotTime = dayjs(`${fecha} ${slot}`);
                return slotTime.isAfter(now);
            });
        }

        if (!slots.length) {
            await bot.sendMessage(chatId, `
😔 <b>No hay disponibilidad</b>

Intenta otro día 🙏
`, { parse_mode: 'HTML' });
            return;
        }

        await updateUser(chatId, {
            state: 'reagendar_hora',
            data: { ...user.data, fecha, slots }
        });

        await bot.sendMessage(chatId, `
📅 ${formatDatePretty(fecha)}

⏰ Horarios disponibles:

${slots.map(s => `• ${formatHour12(s)}`).join('\n')}
`, { parse_mode: 'HTML' });

        return;
    }


    // ===== REAGENDAR HORA =====
    else if (user.state === 'reagendar_hora') {

        const slots = user.data.slots || [];
        const parsed = parseHourTo24(text);

        if (!parsed || !slots.includes(parsed)) {
            await bot.sendMessage(chatId, '❌ Hora inválida');
            return;
        }

        const { bookingId } = user.data;

        const booking = await getBookingById(bookingId);

        if (!booking || !booking.rowIndex) {
            await bot.sendMessage(chatId, '❌ Esta cita ya no existe');
            resetUser(chatId);
            return;
        }

        try {

            const nuevaFecha = user.data.fecha;
            const nuevaHora = parsed;

            // 🔥 1. ACTUALIZAR CALENDAR (solo si existe eventId válido)
            if (booking.eventId && booking.eventId.length > 10) {
                await updateCalendarEvent(booking.eventId, {
                    servicio: {
                        nombre: booking.servicio,
                        duracion: booking.duracion
                    },
                    fecha: nuevaFecha,
                    hora: nuevaHora,
                    nombre: booking.nombre
                });
            }

            // 🔥 2. ACTUALIZAR SHEETS (solo fecha y hora)
            await updateBookingRow({
                ...booking, // 👈 mantiene todo igual
                fecha: nuevaFecha,
                hora: nuevaHora,
                chatId: booking.chatId || booking.chat_id // 👈 blindaje por si no has unificado
            });

            await bot.sendMessage(chatId, `
🔁 <b>Cita reagendada correctamente</b>

📅 ${formatDatePretty(nuevaFecha)}
⏰ ${formatHour12(nuevaHora)}
`, { parse_mode: 'HTML' });

            resetUser(chatId);
            await showMainMenu(bot, chatId);

        } catch (err) {
            console.error(err);
            await bot.sendMessage(chatId, '❌ Error reagendando');
        }

        return;
    }


    // ===== SERVICIO =====
    else if (user.state === 'servicio') {

        const services = await getServices();
        const selected = services.find(s => s.id == text);

        if (!selected) {
            await bot.sendMessage(chatId, `
    ❌ <b>Servicio inválido</b>

    Intenta nuevamente
    `, { parse_mode: 'HTML' });
            return;
        }

        await updateUser(chatId, {
            state: 'fecha',
            data: { servicio: selected }
        });

        await bot.sendMessage(chatId, `
    ✅ <b>${selected.nombre}</b>

    📅 <b>Selecciona el día</b>

    1️⃣ Hoy  
    2️⃣ Mañana  
    3️⃣ Pasado mañana  
    `, { parse_mode: 'HTML' });

        return;
    }

    // ===== FECHA =====
    else if (user.state === 'fecha') {

        let fecha;

        if (text === '1') fecha = dayjs().format('YYYY-MM-DD');
        else if (text === '2') fecha = dayjs().add(1, 'day').format('YYYY-MM-DD');
        else if (text === '3') fecha = dayjs().add(2, 'day').format('YYYY-MM-DD');
        else {
            await bot.sendMessage(chatId, `
    ❌ <b>Opción inválida</b>

    1️⃣ Hoy  
    2️⃣ Mañana  
    3️⃣ Pasado mañana
    `, { parse_mode: 'HTML' });
            return;
        }

        const config = await getConfig();

        let slots = await getAvailableSlots(
            fecha,
            config,
            user.data.servicio
        );

        // 🔥 FILTRO HORAS PASADAS
        if (fecha === dayjs().format('YYYY-MM-DD')) {
            const now = dayjs();

            slots = slots.filter(slot => {
                const slotTime = dayjs(`${fecha} ${slot}`);
                return slotTime.isAfter(now);
            });
        }

        if (!slots.length) {
            await bot.sendMessage(chatId, `
    😔 <b>No hay disponibilidad</b>

    Intenta otro día 🙏
    `, { parse_mode: 'HTML' });
            return;
        }

        await updateUser(chatId, {
            state: 'hora',
            data: { ...user.data, fecha, slots }
        });

        await bot.sendMessage(chatId, `
    📅 <b>${formatDatePretty(fecha)}</b>

    ⏰ <b>Horarios disponibles</b>

    ${slots.map(s => `• ${formatHour12(s)}`).join('\n')}

    ✍️ <i>Ej: 2:30 PM</i>
    `, { parse_mode: 'HTML' });

        return;
    }

    // ===== HORA =====
    else if (user.state === 'hora') {

        const slots = user.data.slots || [];
        const parsed = parseHourTo24(text);

        if (!parsed || !slots.includes(parsed)) {
            await bot.sendMessage(chatId, `
    ❌ <b>Hora inválida</b>

    ${slots.map(s => `• ${formatHour12(s)}`).join('\n')}
    `, { parse_mode: 'HTML' });
            return;
        }

        const currentUser = getUser(chatId);
        const client = await getClient(chatId);

        const updatedData = {
            ...currentUser.data,
            hora: parsed,
            nombre: client?.nombre
        };

        // ===== CLIENTE YA EXISTE =====
        if (client?.nombre) {

            await updateUser(chatId, {
                state: 'confirmacion',
                data: updatedData
            });

            const { servicio, fecha } = updatedData;

            await bot.sendMessage(chatId, `
    🧾 <b>Confirma tu cita</b>

    💇 ${servicio.nombre} — RD$${servicio.precio}
    📅 ${formatDatePretty(fecha)}  
    ⏰ ${formatHour12(parsed)}  
    👤 ${client.nombre}

    ✅ confirmar  
    ❌ cancelar
    `, { parse_mode: 'HTML' });

            return;
        }

        // ===== PEDIR NOMBRE =====
        await updateUser(chatId, {
            state: 'nombre',
            data: updatedData
        });

        await bot.sendMessage(chatId, `
    👤 <b>¿Cómo te llamas?</b>
    `, { parse_mode: 'HTML' });

        return;
    }

    // ===== NOMBRE =====
    else if (user.state === 'nombre') {

        if (text.length < 2) {
            await bot.sendMessage(chatId, '❌ Nombre inválido');
            return;
        }

        await saveClient(chatId, text);

        await updateUser(chatId, {
            state: 'confirmacion',
            data: { ...user.data, nombre: text }
        });

        const { servicio, fecha, hora } = getUser(chatId).data;

        await bot.sendMessage(chatId, `
    🧾 <b>Confirma tu cita</b>

    💇 ${servicio.nombre}  
    📅 ${formatDatePretty(fecha)}  
    ⏰ ${formatHour12(hora)}  
    👤 ${text}

    ✅ confirmar  
    ❌ cancelar
    `, { parse_mode: 'HTML' });

        return;
    }

    // ===== CONFIRMACION =====
    else if (user.state === 'confirmacion') {

        if (normalized === 'confirmar') {
            try {

                await createBooking({
                    ...user.data,
                    chatId
                });

                await bot.sendMessage(chatId, `
    🎉 <b>¡Cita confirmada!</b>

    Te esperamos 👋
    `, { parse_mode: 'HTML' });

                resetUser(chatId);
            } catch (err) {

                if (err.message === 'SLOT_TAKEN') {
                    await bot.sendMessage(chatId, `
    ⚠️ <b>Ese horario ya fue tomado</b>

    Elige otro 🙏
    `, { parse_mode: 'HTML' });

                    await updateUser(chatId, {
                        state: 'fecha',
                        data: user.data
                    });
                } else {
                    console.error(err);
                    await bot.sendMessage(chatId, '❌ Error inesperado');
                }
            }

            return;
        }

        if (normalized === 'cancelar') {
            await bot.sendMessage(chatId, `
    ❌ <b>Cita cancelada</b>
    `, { parse_mode: 'HTML' });

            resetUser(chatId);
            return;
        }

        await bot.sendMessage(chatId, `
    ❌ Responde:

    confirmar / cancelar
    `, { parse_mode: 'HTML' });

        return;
    }
}

module.exports = { handleFlow };

