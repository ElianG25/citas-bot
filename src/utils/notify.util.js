async function notifyAdmin(bot, message) {
    const adminId = process.env.ADMIN_CHAT_ID;

    if (!adminId || !bot) return;

    try {
        await bot.sendMessage(adminId, message, { parse_mode: 'HTML' });
    } catch (err) {
        console.error('ADMIN NOTIFY ERROR:', err);
    }
}

module.exports = { notifyAdmin };