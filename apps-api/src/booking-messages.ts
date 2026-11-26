export function readBookingMessage(text: string) {
  const fields = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^(name|service|date|time|address)\s*:\s*(.+)$/i.exec(
      line.trim(),
    );
    if (match) fields.set(match[1].toLowerCase(), match[2].trim());
  }
  const date = fields.get('date') || '';
  const time = fields.get('time') || '';
  const parsed = new Date(date + 'T00:00:00Z');
  return {
    name: fields.get('name') || '',
    service: fields.get('service') || '',
    address: fields.get('address') || '',
    date,
    time,
    complete: !!(
      fields.get('service') &&
      fields.get('address') &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(parsed.valueOf()) &&
      parsed.toISOString().slice(0, 10) === date &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ),
  };
}

export async function sendBookingReply(
  channel: 'email' | 'whatsapp',
  recipient: string,
  reply: string,
  eventId: string,
): Promise<
  | 'Submitted'
  | 'Provider not configured'
  | 'Provider rejected'
  | 'Delivery uncertain'
> {
  const email = channel === 'email';
  const token = email
    ? process.env.RESEND_API_KEY
    : process.env.WHATSAPP_ACCESS_TOKEN;
  const from = process.env.RESEND_FROM;
  const numberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const version = process.env.WHATSAPP_API_VERSION || '';
  if (
    !token ||
    (email ? !from : !/^\d+$/.test(numberId) || !/^v\d+\.\d+$/.test(version))
  )
    return 'Provider not configured';
  const url = email
    ? 'https://api.resend.com/emails'
    : `https://graph.facebook.com/${version}/${numberId}/messages`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(email ? { 'Idempotency-Key': 'zento-inquiry/' + eventId } : {}),
      },
      body: JSON.stringify(
        email
          ? {
              from,
              to: [recipient],
              subject: 'Your Zento cleaning request',
              headers: { 'Auto-Submitted': 'auto-replied' },
              text: reply,
            }
          : {
              messaging_product: 'whatsapp',
              to: recipient.replace(/^\+/, ''),
              type: 'text',
              text: { body: reply },
            },
      ),
    });
    if (response.ok) return 'Submitted';
    return response.status >= 500 ? 'Delivery uncertain' : 'Provider rejected';
  } catch {
    return 'Delivery uncertain';
  }
}
