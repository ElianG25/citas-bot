const express = require('express');
const config = require('./config/app.config');
const { startReminder } = require('./services/reminder.service');

const bot = require('./controllers/bot.controller');

const app = express();

app.get('/', (req, res) => {
  res.send('Bot corriendo 🚀');
});

app.listen(config.port, () => {
  console.log(`Servidor en puerto ${config.port}`);
});

startReminder(bot);