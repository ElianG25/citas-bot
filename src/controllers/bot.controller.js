const TelegramBot = require('node-telegram-bot-api');
const { handleFlow } = require('../flows/booking.flow');

const bot = new TelegramBot(process.env.BOT_TOKEN, {
  polling: true
});

// 🔥 CONTROL CENTRAL
bot.on('message', async (msg) => {
  try {
    // ignorar mensajes sin texto
    if (!msg.text) return;

    // normalizar
    msg.text = msg.text.trim();

    // evitar ejecuciones duplicadas rápidas
    if (msg.text === '') return;

    await handleFlow(bot, msg);

  } catch (err) {
    console.error('ERROR BOT:', err);
  }
});

module.exports = bot;