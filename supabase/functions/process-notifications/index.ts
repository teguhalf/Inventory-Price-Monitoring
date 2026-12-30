import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import {
  formatDateID,
  formatPriceChangePercent,
  formatRupiah,
} from '../_shared/formatters.ts';
import { sendBrevoEmail, type PriceUpdateEmailPayload } from '../send-email/index.ts';

// Exponential backoff in seconds after attempt 1, 2, 3, 4:
// Attempt 1: immediate (at enqueue time)
// Attempt 2: +1 min (60s)
// Attempt 3: +5 min (300s)
// Attempt 4: +15 min (900s)
// Attempt 5: +1 hour (3600s)
const BACKOFF_SECONDS = [60, 300, 900, 3600];

async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  payload: PriceUpdateEmailPayload
): Promise<{ messageId: string | null; rawResponse: string }> {
  const pctText = formatPriceChangePercent(payload.old_price, payload.new_price);
  const text = [
    'INVENTORY PRICE UPDATE',
    '',
    `Nama Barang: ${payload.item_name}`,
    `Kode Barang: ${payload.item_code}`,
    `Harga Sebelumnya: ${formatRupiah(payload.old_price)}`,
    `Harga Terbaru: ${formatRupiah(payload.new_price)}`,
    `Perubahan: ${pctText}`,
    `Diubah Oleh: ${payload.changed_by_name}`,
    `Tanggal Perubahan: ${formatDateID(payload.changed_at)}`,
    `Catatan: ${payload.change_note || '-'}`,
  ].join('\n');

  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
  });

  const rawText = await response.text();
  if (!response.ok) {
    throw new Error(`Telegram API error (${response.status}): ${rawText}`);
  }

  let messageId: string | null = null;
  try {
    const parsed = JSON.parse(rawText);
    messageId = parsed?.result?.message_id ? String(parsed.result.message_id) : null;
  } catch {
    // ignore
  }

  return { messageId, rawResponse: rawText };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Hanya cron (service role) atau user aktif yang boleh memicu pengiriman
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    let allowed = token !== '' && token === serviceRoleKey;
    if (!allowed && token) {
      const { data: { user } } = await supabaseAdmin.auth.getUser(token);
      if (user) {
        const { data: profile } = await supabaseAdmin
          .from('profiles').select('is_active').eq('id', user.id).maybeSingle();
        allowed = Boolean(profile?.is_active);
      }
    }
    if (!allowed) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Atomically claim due outbox rows using FOR UPDATE SKIP LOCKED
    const { data: rows, error: claimError } = await supabaseAdmin.rpc(
      'claim_notification_outbox',
      { p_batch_size: 20 }
    );

    if (claimError) {
      throw new Error(`Failed to claim outbox: ${claimError.message}`);
    }

    const batch = (rows ?? []) as Array<{
      id: string;
      channel: 'telegram' | 'email';
      recipient: string;
      payload: PriceUpdateEmailPayload;
      attempt_count: number;
      max_attempts: number;
    }>;

    let sentCount = 0;
    let failedCount = 0;

    for (const item of batch) {
      const nextAttemptNumber = item.attempt_count + 1;

      try {
        let result: { messageId: string | null; rawResponse: string };

        if (item.channel === 'telegram') {
          if (!telegramBotToken) {
            throw new Error('TELEGRAM_BOT_TOKEN is not configured.');
          }
          result = await sendTelegramMessage(telegramBotToken, item.recipient, item.payload);
        } else {
          result = await sendBrevoEmail(item.recipient, item.payload);
        }

        await supabaseAdmin
          .from('notification_outbox')
          .update({
            status: 'sent',
            attempt_count: nextAttemptNumber,
            sent_at: new Date().toISOString(),
            locked_at: null,
            last_error: null,
          })
          .eq('id', item.id);

        await supabaseAdmin.from('notification_logs').insert({
          outbox_id: item.id,
          attempt_number: nextAttemptNumber,
          status: 'sent',
          provider_message_id: result.messageId,
          response_message: result.rawResponse.slice(0, 1000),
        });

        sentCount += 1;
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Unknown delivery error';
        const isFinalFailure = nextAttemptNumber >= item.max_attempts;
        const backoffSec = BACKOFF_SECONDS[Math.min(nextAttemptNumber - 1, BACKOFF_SECONDS.length - 1)];
        const nextAttemptAt = new Date(Date.now() + backoffSec * 1000).toISOString();

        await supabaseAdmin
          .from('notification_outbox')
          .update({
            status: isFinalFailure ? 'failed' : 'pending',
            attempt_count: nextAttemptNumber,
            next_attempt_at: nextAttemptAt,
            locked_at: null,
            last_error: errorMsg.slice(0, 1000),
          })
          .eq('id', item.id);

        await supabaseAdmin.from('notification_logs').insert({
          outbox_id: item.id,
          attempt_number: nextAttemptNumber,
          status: 'failed',
          provider_message_id: null,
          response_message: errorMsg.slice(0, 1000),
        });

        failedCount += 1;
      }
    }

    return new Response(
      JSON.stringify({
        processed: batch.length,
        sent: sentCount,
        failed: failedCount,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Dispatcher error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
