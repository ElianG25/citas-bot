const users = {};

const { saveClient } = require('../services/sheets.service');

function getUser(chatId) {
  if (!users[chatId]) {
    users[chatId] = {
      chatId,
      state: 'menu',
      data: {},
      lastInteraction: Date.now()
    };
  }

  return users[chatId];
}

async function updateUser(chatId, updates) {
  users[chatId] = {
    ...getUser(chatId),
    ...updates,
    lastInteraction: Date.now()
  };

  // 🔥 guardar en Sheets
  await saveClient(users[chatId]);

  return users[chatId];
}

function resetUser(chatId) {
  users[chatId] = {
    chatId,
    state: 'menu',
    data: {},
    lastInteraction: Date.now()
  };
}

module.exports = { getUser, updateUser, resetUser };