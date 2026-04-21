const cron = require('node-cron');
const dayjs = require('dayjs');
const { getSheet } = require('./sheets.service');

function startReminder(bot) {

  // cada 5 minutos
  cron.schedule('*/5 * * * *', async () => {

    const rows = await getSheet('Citas!A2:F');

    const now = dayjs();

    for (const r of rows) {
      const [id, nombre, fecha, hora, servicio, eventId] = r;

      const dateTime = dayjs(`${fecha} ${hora}`);

      const diff = dateTime.diff(now, 'minute');

      // 🔥 2 horas antes
      if (diff <= 120 && diff > 115) {

        const chatId = await findChatIdByName(nombre); // luego lo mejoramos

        if (!chatId) continue;

        await bot.sendMessage(chatId, `
⏰ <b>Recordatorio de cita</b>

💇 ${servicio}
📅 ${fecha}
⏰ ${hora}

¿Confirmas tu asistencia?

✅ confirmar  
❌ cancelar
`, { parse_mode: 'HTML' });

      }
    }

  });
}

module.exports = { startReminder };