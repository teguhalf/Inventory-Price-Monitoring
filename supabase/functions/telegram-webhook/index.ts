import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sha256Hex } from '../_shared/formatters.ts';

async function sendTelegramReply(botToken: string, chatId: string | number, text: string) {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  const incomingSecret = req.headers.get('X-Telegram-Bot-Api-Secret-Token');

  if (!webhookSecret || incomingSecret !== webhookSecret) {
    return new Response('Unauthorized webhook secret', { status: 401 });
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')!;
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  try {
    const update = await req.json();
    const message = update?.message;
    if (!message || typeof message.text !== 'string' || !message.chat?.id) {
      return new Response('ok', { status: 200 });
    }

    const chatId = String(message.chat.id);
    const text = message.text.trim();
    const match = text.match(/^\/start(?:\s+([A-Za-z0-9_-]+))?/);

    if (!match || !match[1]) {
      await sendTelegramReply(
        botToken,
        chatId,
        'Halo! Untuk menghubungkan akun Anda dengan Inventory Price Monitoring, silakan klik tombol "Hubungkan Telegram" di halaman Profil User aplikasi.'
      );
      return new Response('ok', { status: 200 });
    }

    const rawToken = match[1];
    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();

    // Find valid, unused, unexpired token
    const { data: tokenRow, error: tokenErr } = await supabaseAdmin
      .from('telegram_link_tokens')
      .select('id, user_id, expires_at, used_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (tokenErr || !tokenRow) {
      await sendTelegramReply(
        botToken,
        chatId,
        'Token penghubung tidak valid. Silakan buat tautan baru dari halaman Profil User.'
      );
      return new Response('ok', { status: 200 });
    }

    if (tokenRow.used_at) {
      await sendTelegramReply(
        botToken,
        chatId,
        'Token ini sudah pernah digunakan. Silakan buat tautan baru jika diperlukan.'
      );
      return new Response('ok', { status: 200 });
    }

    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      await sendTelegramReply(
        botToken,
        chatId,
        'Token sudah kedaluwarsa. Silakan klik "Hubungkan Telegram" kembali di halaman Profil User.'
      );
      return new Response('ok', { status: 200 });
    }

    // Mark token as used atomically (only if still unused)
    const { data: updatedToken, error: markErr } = await supabaseAdmin
      .from('telegram_link_tokens')
      .update({ used_at: nowIso })
      .eq('id', tokenRow.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (markErr || !updatedToken) {
      await sendTelegramReply(botToken, chatId, 'Token sudah digunakan. Silakan buat ulang.');
      return new Response('ok', { status: 200 });
    }

    // Upsert telegram_subscriptions for this user
    const { error: subErr } = await supabaseAdmin
      .from('telegram_subscriptions')
      .upsert(
        {
          user_id: tokenRow.user_id,
          chat_id: chatId,
          telegram_username: message.from?.username ?? null,
          telegram_first_name: message.from?.first_name ?? null,
          is_active: true,
          verified_at: nowIso,
        },
        { onConflict: 'user_id' }
      );

    if (subErr) {
      await sendTelegramReply(
        botToken,
        chatId,
        'Gagal menghubungkan akun Telegram (Chat ID mungkin sudah terhubung ke akun lain).'
      );
      return new Response('ok', { status: 200 });
    }

    await sendTelegramReply(
      botToken,
      chatId,
      'Berhasil! Akun Telegram Anda kini terhubung dengan Inventory Price Monitoring System. Anda akan menerima notifikasi otomatis setiap ada perubahan harga barang.'
    );

    return new Response('ok', { status: 200 });
  } catch (err) {
    console.error('Telegram webhook error:', err);
    return new Response('ok', { status: 200 });
  }
});
