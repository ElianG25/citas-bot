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
const { notifyAdmin } = require('../utils/notify.util');
const { updateCalendarEvent } = require('../services/calendar.service');
const dayjs = require('dayjs');
const { formatHour12, formatDatePretty, parseHourTo24 } = require('../utils/slots.util');

// ===== MENU PRINCIPAL =====
async function showMainMenu(bot, chatId) {
    try {
        const config = await getConfig();

        const nombre = config?.nombre_negocio || 'Nuestro negocio';

        await bot.sendMessage(chatId, `
🏠 <b>Menú principal</b>

👋 Bienvenido a <b>${nombre}</b>

1️⃣ Agendar cita  
2️⃣ Ver servicios  
3️⃣ Mis citas  
4️⃣ Hablar con humano  

✍️ Escribe una opción
`, { parse_mode: 'HTML' });

    } catch (err) {
        console.error('Error cargando menú:', err);

        await bot.sendMessage(chatId, `
🏠 <b>Menú principal</b>

1️⃣ Agendar cita  
2️⃣ Ver servicios  
3️⃣ Mis citas  
4️⃣ Hablar con humano
`, { parse_mode: 'HTML' });
    }
}

async function handleFlow(bot, msg) {
    const chatId = msg.chat.id;
    const text = msg.text?.trim();

    if (!text) return;

    const user = getUser(chatId);

    // 🔒 evitar doble ejecución
    if (user.loading) return;

    const normalized = text.toLowerCase();

    try {
        await updateUser(chatId, { loading: true });

        // ===== COMANDO GLOBAL =====
        if (normalized === 'menu' || text === '0') {
            resetUser(chatId);
            await showMainMenu(bot, chatId);
            return;
        }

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

        // ===== RECORDATORIO =====
        else if (user.state === 'recordatorio_accion') {

            const { bookingId } = user.data;

            const booking = await getBookingById(bookingId);

            if (!booking) {
                await bot.sendMessage(chatId, '❌ Esta cita ya no existe');
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            // ✅ CONFIRMAR
            if (text === '1') {

                try {
                    if (booking.eventId && booking.eventId.length > 10) {
                        await updateCalendarEvent(booking.eventId, {
                            colorId: '2',
                            descripcion: `Cliente: ${booking.nombre} [CONFIRMADO] ✅`,
                        });
                    }

                    await bot.sendMessage(chatId, `
✅ <b>¡Cita confirmada!</b>

📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}

Te esperamos 🙌
`, { parse_mode: 'HTML' });

                } catch (err) {
                    console.error(err);
                    await bot.sendMessage(chatId, '❌ Error confirmando cita');
                }

                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            // 🔁 REAGENDAR
            if (text === '2') {

                await updateUser(chatId, {
                    state: 'reagendar_fecha',
                    data: {
                        bookingId: booking.id,
                        servicio: {
                            nombre: booking.servicio,
                            duracion: booking.duracion
                        },
                        descripcion: `Cliente: ${booking.nombre} [REAGENDADO]`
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

            // ❌ CANCELAR
            if (text === '3') {

                try {
                    await cancelBooking(bookingId);

                    await bot.sendMessage(chatId, `
❌ <b>Cita cancelada</b>

📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}

Gracias por avisar 🙏
`, { parse_mode: 'HTML' });

                    const booking = await getBookingById(bookingId);

                    await notifyAdmin(`
❌ <b>CITA CANCELADA</b>

👤 ${booking.nombre}
💇 ${booking.servicio}
📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}
`, { parse_mode: 'HTML' });

                } catch (err) {
                    console.error(err);
                    await bot.sendMessage(chatId, '❌ Error cancelando cita');
                }

                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            await bot.sendMessage(chatId, `
❌ <b>Opción inválida</b>

Responde con:
1️⃣ Confirmar  
2️⃣ Reagendar  
3️⃣ Cancelar
`, { parse_mode: 'HTML' });

            return;
        }

        // ===== MIS CITAS =====
        else if (user.state === 'mis_citas') {

            if (normalized === 'menu') {
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            const bookings = user.data.bookings || [];
            const index = parseInt(text) - 1;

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

            if (normalized === 'menu') {
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            const { bookingId } = user.data;
            const booking = await getBookingById(bookingId);

            if (!booking) {
                await bot.sendMessage(chatId, '❌ Cita no encontrada');
                resetUser(chatId);
                return;
            }

            // ===== CANCELAR (CONFIRMACION) =====
            if (text === '1') {

                await updateUser(chatId, {
                    state: 'confirmar_cancelacion',
                    data: { bookingId }
                });

                await bot.sendMessage(chatId, `
⚠️ <b>Vas a cancelar esta cita</b>

💇 ${booking.servicio}
📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}

Esta acción no se puede deshacer.

1️⃣ Sí, cancelar  
2️⃣ No
`, { parse_mode: 'HTML' });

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


        // ===== CONFIRMAR CANCELACION =====
        else if (user.state === 'confirmar_cancelacion') {

            if (normalized === 'menu') {
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            const { bookingId } = user.data;

            if (text === '2') {
                await bot.sendMessage(chatId, `
👍 <b>Cancelación abortada</b>

Tu cita sigue activa
`, { parse_mode: 'HTML' });

                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            if (text !== '1') {
                await bot.sendMessage(chatId, '❌ Opción inválida\n\n1️⃣ Sí\n2️⃣ No');
                return;
            }

            try {
                const booking = await cancelBooking(bookingId);

                await bot.sendMessage(chatId, `
❌ <b>Cita cancelada correctamente</b>

💇 ${booking.servicio}
📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}
`, { parse_mode: 'HTML' });

                resetUser(chatId);
                await showMainMenu(bot, chatId);
                await notifyAdmin(bot, `
❌ <b>CITA CANCELADA</b>

👤 ${booking.nombre}
💇 ${booking.servicio}
📅 ${formatDatePretty(booking.fecha)}
⏰ ${formatHour12(booking.hora)}
`, { parse_mode: 'HTML' });

            } catch (err) {
                console.error(err);
                await bot.sendMessage(chatId, '❌ Error cancelando cita');
            }

            return;
        }


        // ===== REAGENDAR FECHA =====
        else if (user.state === 'reagendar_fecha') {

            if (normalized === 'menu') {
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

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

            if (fecha === dayjs().format('YYYY-MM-DD')) {
                const now = dayjs();

                slots = slots.filter(slot => {
                    const slotTime = dayjs(`${fecha} ${slot}`);
                    return slotTime.isAfter(now);
                });
            }

            if (!slots.length) {
                await bot.sendMessage(chatId, `
😔 <b>No hay horarios disponibles ese día</b>

Prueba otro:

1️⃣ Mañana  
2️⃣ Pasado mañana  

(Escribe <b>menu</b> para salir)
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

✍️ <i>Ej: 2:30 PM</i>
`, { parse_mode: 'HTML' });

            return;
        }

        // ===== REAGENDAR HORA =====
        else if (user.state === 'reagendar_hora') {

            if (normalized === 'menu') {
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            const slots = user.data.slots || [];
            const parsed = parseHourTo24(text);

            if (!parsed || !slots.includes(parsed)) {
                await bot.sendMessage(chatId, `
❌ <b>Hora inválida</b>

${slots.map(s => `• ${formatHour12(s)}`).join('\n')}

✍️ <i>Ej: 2:30 PM</i>
`, { parse_mode: 'HTML' });
                return;
            }

            // 🔥 PASA A CONFIRMACION (tu lógica actual)
            await updateUser(chatId, {
                state: 'confirmar_reagendar',
                data: {
                    ...user.data,
                    nuevaHora: parsed
                }
            });

            await bot.sendMessage(chatId, `
⚠️ <b>Vas a mover tu cita</b>

📅 ${formatDatePretty(user.data.fecha)}
⏰ ${formatHour12(parsed)}

¿Todo correcto?

1️⃣ Sí  
2️⃣ No
`, { parse_mode: 'HTML' });

            return;
        }


        // ===== CONFIRMAR REAGENDAR =====
        else if (user.state === 'confirmar_reagendar') {

            const { bookingId, fecha, nuevaHora } = user.data;

            if (text === '2') {
                await bot.sendMessage(chatId, '❌ Reagendamiento cancelado');
                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            if (text !== '1') {
                await bot.sendMessage(chatId, '❌ Opción inválida\n\n1️⃣ Confirmar\n2️⃣ Cancelar');
                return;
            }

            const booking = await getBookingById(bookingId);

            if (!booking) {
                await bot.sendMessage(chatId, '❌ Esta cita ya no existe');
                resetUser(chatId);
                return;
            }

            try {

                let eventId = booking.eventId;

                // 🔥 sanitizar eventId
                if (!eventId || eventId.length < 10) {
                    eventId = null;
                }

                // 🔁 intentar actualizar evento existente
                if (eventId) {
                    try {
                        await updateCalendarEvent(eventId, {
                            servicio: {
                                nombre: booking.servicio,
                                duracion: booking.duracion
                            },
                            fecha,
                            hora: nuevaHora,
                            nombre: booking.nombre
                        });
                    } catch (err) {

                        // 🔥 si no existe → recrear
                        if (err.code === 404) {

                            const newEventId = await createCalendarEvent({
                                servicio: {
                                    nombre: booking.servicio,
                                    duracion: booking.duracion
                                },
                                fecha,
                                hora: nuevaHora,
                                nombre: booking.nombre
                            });

                            eventId = newEventId;
                        } else {
                            throw err;
                        }
                    }
                } else {
                    // 🔥 no había eventId → crear nuevo
                    const newEventId = await createCalendarEvent({
                        servicio: {
                            nombre: booking.servicio,
                            duracion: booking.duracion
                        },
                        fecha,
                        hora: nuevaHora,
                        nombre: booking.nombre
                    });

                    eventId = newEventId;
                }

                // 🔄 actualizar booking
                booking.fecha = fecha;
                booking.hora = nuevaHora;
                booking.eventId = eventId;
                booking.reminderSent = '0';

                await updateBookingRow(booking);

                await bot.sendMessage(chatId, `
✅ <b>Cita reagendada correctamente</b>

📅 ${formatDatePretty(fecha)}
⏰ ${formatHour12(nuevaHora)}

Te esperamos 👋
`, { parse_mode: 'HTML' });

                await notifyAdmin(bot, `
🔁 <b>CAMBIO DE CITA</b>

👤 <b>${booking.nombre}</b>
💇 ${booking.servicio}

📅 nueva: <b>${formatDatePretty(fecha)}</b>
⏰ nueva: <b>${formatHour12(nuevaHora)}</b>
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
            const selected = services.find(s => String(s.id) === String(text));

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

            const client = await getClient(chatId);

            const updatedData = {
                ...user.data,
                hora: parsed,
                nombre: client?.nombre
            };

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

            const updatedData = {
                ...user.data,
                nombre: text
            };

            await updateUser(chatId, {
                state: 'confirmacion',
                data: updatedData
            });

            const { servicio, fecha, hora } = updatedData;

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

                    const slots = await getAvailableSlots(
                        user.data.fecha,
                        await getConfig(),
                        user.data.servicio
                    );

                    if (!slots.includes(user.data.hora)) {
                        await bot.sendMessage(chatId, `
                            ⚠️ <b>Ese horario ya no está disponible</b>

                            Elige otro 🙏
                            `, { parse_mode: 'HTML' });

                        await updateUser(chatId, {
                            state: 'fecha',
                            data: user.data
                        });

                        return;
                    }

                    await createBooking({
                        ...user.data,
                        chatId
                    });

                    await bot.sendMessage(chatId, `
🎉 <b>¡Cita confirmada!</b>

Te esperamos 👋
`, { parse_mode: 'HTML' });

                    resetUser(chatId);
                    const { nombre, servicio, fecha, hora } = user.data;
                    await notifyAdmin(bot, `
🆕 <b>NUEVA CITA</b>

👤 <b>${nombre}</b>
💇 ${servicio.nombre}
📅 ${formatDatePretty(fecha)}
⏰ <b>${formatHour12(hora)}</b>
`);
                    await showMainMenu(bot, chatId);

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

Puedes agendar otra cuando quieras 🙌
`, { parse_mode: 'HTML' });

                resetUser(chatId);
                await showMainMenu(bot, chatId);
                return;
            }

            await bot.sendMessage(chatId, `
❌ Responde:

confirmar / cancelar
`, { parse_mode: 'HTML' });

            return;
        }

    } catch (err) {
        console.error('FLOW ERROR:', err);

        await bot.sendMessage(chatId, '❌ Ocurrió un error inesperado');

        resetUser(chatId);
    } finally {
        await updateUser(chatId, { loading: false });
    }
}

// EXPORT CORRECTO
module.exports = { handleFlow };