// Envio por WhatsApp oficial (Cloud API). Se activa al configurar en Vercel:
// WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID y plantillas aprobadas en Meta.
// Sin esas variables no envia nada y el sistema sigue por correo.
export async function enviarWhatsAppPlantilla(
  destino: string,
  plantilla: string,
  parametros: string[]
): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return false;
  const numero = String(destino || '').replace(/\D/g, '');
  if (numero.length < 10) return false;
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: numero,
        type: 'template',
        template: {
          name: plantilla,
          language: { code: 'es_MX' },
          components: parametros.length
            ? [{ type: 'body', parameters: parametros.map((t) => ({ type: 'text', text: String(t).slice(0, 900) })) }]
            : [],
        },
      }),
    });
    if (!res.ok) console.error('WhatsApp API error', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('WhatsApp API fallo', e);
    return false;
  }
}

export const WHATSAPP_ADMIN = process.env.WHATSAPP_ADMIN || '528124697382';
