const { google } = require('googleapis');

const auth = new google.auth.GoogleAuth({
  keyFile: 'credentials.json',
  scopes: ['https://www.googleapis.com/auth/spreadsheets']
});

const sheets = google.sheets({ version: 'v4', auth });

const SHEET_ID = process.env.SHEET_ID;

// ===== LEER =====
async function getSheet(range) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range
  });

  return res.data.values || [];
}

// ===== ESCRIBIR =====
async function appendSheet(range, values) {
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [values]
    }
  });
}

// ===== CLIENTES =====
async function saveClient(user) {

  const rows = await getSheet('Clientes!A2:F');

  const rowIndex = rows.findIndex(r => r[0] == user.chatId);

  const newRow = [
    user.chatId,
    user.data?.nombre || '',
    user.state,
    user.data?.fecha || '',
    user.data?.servicio?.nombre || '',
    user.data?.hora || ''
  ];

  if (rowIndex === -1) {
    // 👉 no existe → crear
    await appendSheet('Clientes!A2:F', newRow);
  } else {
    // 👉 existe → actualizar (sobrescribir fila)
    const updateRange = `Clientes!A${rowIndex + 2}:F${rowIndex + 2}`;

    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.SHEET_ID,
      range: updateRange,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [newRow]
      }
    });
  }
}

async function replaceSheet(range, values) {

    await sheets.spreadsheets.values.clear({
        spreadsheetId: process.env.SHEET_ID,
        range
    });

    await sheets.spreadsheets.values.update({
        spreadsheetId: process.env.SHEET_ID,
        range,
        valueInputOption: 'RAW',
        resource: {
            values
        }
    });
}

module.exports = {
  getSheet,
  appendSheet,
  saveClient,
  replaceSheet
};