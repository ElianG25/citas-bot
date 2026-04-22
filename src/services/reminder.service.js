const cron = require('node-cron');
const dayjs = require('dayjs');

const { getSheet, replaceSheet } = require('../services/sheets.service');
const { getConfig } = require('../services/booking.service');
const { getUser, updateUser } = require('../models/user.model');

const { formatDatePretty, formatHour12 } = require('../utils/slots.util');

function startReminder(bot) {

    cron.schedule('*/5 * * * *', async () => {
        try {

            const rows = await getSheet('Citas!A2:I');
            const config = await getConfig();

            const now = dayjs();

            for (let i = 0; i < rows.length; i++) {

                const r = rows[i];

                const [
                    id,
                    chatId,
                    nombre,
                    fecha,
                    hora,
                    servicio,
                    eventId,
                    duracion,
                    reminderSent
                ] = r;

                const rowIndex = i + 2;

                // validación robusta
                if (!chatId || !fecha || !hora || String(reminderSent) === '1') continue;

                const user = getUser(chatId);

                // no interrumpir flujo activo
                if (!user || user.state !== 'menu') continue;

                const cita = dayjs(`${fecha} ${hora}`);
                const diff = cita.diff(now, 'minute');

                // ventana segura de envío
                if (diff <= 120 && diff > 0) {

                    await bot.sendMessage(chatId, `
⏰ <b>Recordatorio de tu cita</b>

👋 Hola <b>${nombre}</b>, te escribimos de <b>${config.nombre_negocio}</b>

💇 Servicio: <b>${servicio}</b>  
📅 Fecha: ${formatDatePretty(fecha)}  
⏰ Hora: ${formatHour12(hora)}

¿Podrás asistir?

1️⃣ Confirmar  
2️⃣ Reagendar  
3️⃣ Cancelar
`, { parse_mode: 'HTML' });

                    // conectar con flow
                    await updateUser(chatId, {
                        state: 'recordatorio_accion',
                        data: { bookingId: id }
                    });

                    // marcar como enviado
                    await replaceSheet(`Citas!I${rowIndex}`, [['1']]);
                }
            }

        } catch (err) {
            console.error('REMINDER ERROR:', err);
        }
    });
}

module.exports = { startReminder };