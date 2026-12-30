import { corsHeaders } from '../_shared/cors.ts';
import {
  escapeHtml,
  formatDateID,
  formatPriceChangePercent,
  formatRupiah,
} from '../_shared/formatters.ts';

export interface PriceUpdateEmailPayload {
  item_id: string;
  item_code: string;
  item_name: string;
  category: string;
  old_price: number;
  new_price: number;
  changed_by_name: string;
  change_note: string;
  changed_at: string;
  recipient_name: string;
}

export async function sendBrevoEmail(
  recipientEmail: string,
  payload: PriceUpdateEmailPayload
): Promise<{ messageId: string | null; rawResponse: string }> {
  const apiKey = Deno.env.get('BREVO_API_KEY');
  const senderEmail = Deno.env.get('BREVO_SENDER_EMAIL');
  const senderName = Deno.env.get('BREVO_SENDER_NAME') || 'Inventory Price Monitoring';
  const appBaseUrl = (Deno.env.get('APP_BASE_URL') || '').replace(/\/$/, '');

  if (!apiKey || !senderEmail) {
    throw new Error('BREVO_API_KEY or BREVO_SENDER_EMAIL is not configured.');
  }

  const pctText = formatPriceChangePercent(payload.old_price, payload.new_price);
  const oldPriceText = formatRupiah(payload.old_price);
  const newPriceText = formatRupiah(payload.new_price);
  const dateText = formatDateID(payload.changed_at);
  const itemUrl = appBaseUrl ? `${appBaseUrl}/inventory/${payload.item_id}` : '#';

  const isIncrease = payload.new_price > payload.old_price;
  const badgeColor = isIncrease ? '#e11d48' : '#059669';
  const badgeBg = isIncrease ? '#fff1f2' : '#ecfdf5';

  const htmlContent = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Perubahan Harga Inventaris</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="background-color:#4f46e5;padding:24px 28px;color:#ffffff;">
              <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">Inventory Price Monitoring</p>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">Notifikasi Perubahan Harga</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
                Halo <strong>${escapeHtml(payload.recipient_name || 'User')}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                Terdapat perubahan harga pada salah satu barang inventaris perusahaan. Berikut rincian perubahannya:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;background-color:#f8fafc;margin-bottom:24px;">
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;width:40%;">Nama Barang</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(payload.item_name)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Kode Barang</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;font-family:monospace;color:#0f172a;">${escapeHtml(payload.item_code)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Kategori</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(payload.category || '-')}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Harga Sebelumnya</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;text-decoration:line-through;">${escapeHtml(oldPriceText)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Harga Terbaru</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:15px;font-weight:700;color:#0f172a;">${escapeHtml(newPriceText)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Persentase Perubahan</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;">
                    <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-weight:700;background-color:${badgeBg};color:${badgeColor};">${escapeHtml(pctText)}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Diubah Oleh</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(payload.changed_by_name)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Tanggal Perubahan</td>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(dateText)}</td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;font-size:13px;color:#64748b;">Catatan Perubahan</td>
                  <td style="padding:12px 16px;font-size:13px;color:#0f172a;">${escapeHtml(payload.change_note || '-')}</td>
                </tr>
              </table>

              <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#475569;">
                Silakan buka aplikasi Inventory Price Monitoring untuk melihat detail barang dan histori harga.
              </p>

              ${
                appBaseUrl
                  ? `<a href="${escapeHtml(itemUrl)}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">Lihat Detail Barang</a>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background-color:#f1f5f9;padding:16px 28px;font-size:11px;color:#64748b;text-align:center;">
              Email ini dikirim secara otomatis oleh Inventory Price Monitoring System.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: recipientEmail, name: payload.recipient_name || recipientEmail }],
      subject: `[Inventory Update] Perubahan Harga - ${payload.item_name}`,
      htmlContent,
    }),
  });

  const rawText = await response.text();
  if (!response.ok) {
    throw new Error(`Brevo API error (${response.status}): ${rawText}`);
  }

  let messageId: string | null = null;
  try {
    const parsed = JSON.parse(rawText);
    messageId = parsed?.messageId ?? null;
  } catch {
    // ignore JSON parse errors
  }

  return { messageId, rawResponse: rawText };
}

// Standalone Edge Function entry point (protected by service role)
if (import.meta.main) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    const authHeader = req.headers.get('Authorization');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!serviceRoleKey || authHeader !== `Bearer ${serviceRoleKey}`) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    try {
      const { recipientEmail, payload } = await req.json();
      const result = await sendBrevoEmail(recipientEmail, payload);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Email failed' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  });
}
