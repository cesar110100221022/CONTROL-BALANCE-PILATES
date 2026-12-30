import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { supabaseServidor } from '../../../lib/supabase-server';

// 1. Conectamos con Stripe y con tu Base de Datos (Supabase)
// El webhook escribe con la llave privada de servidor, no con la pública.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

export async function POST(request: Request) {
  const supabase = supabaseServidor();
  // 2. Recibimos el aviso de pago que manda Stripe
  const body = await request.text();
  const sig = request.headers.get('stripe-signature') as string;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

  let event;

  try {
    // 3. Verificamos que el aviso sea legítimo (Seguridad anti-hackers)
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: any) {
    console.error(`❌ Alerta de seguridad: ${err.message}`);
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
  }

  // 4. Si el pago fue EXITOSO, sumamos los créditos a la alumna
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId;
    
    if (userId) {
      // Le preguntamos a Stripe exactamente qué producto se pagó
      const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
      const priceId = lineItems.data[0]?.price?.id;

      let creditosComprados = 0;
      let diasVigencia = 0; // <-- NUEVO: Memoria para los días

      // 👇 RECUERDA REEMPLAZAR ESTOS POR TUS CÓDIGOS price_... REALES DE PRODUCCIÓN 👇
      if (priceId === 'price_1UCvY9PXqkbuRJkatIwCDBWw') { creditosComprados = 1; diasVigencia = 7; }
      else if (priceId === 'price_1UCvfNPXqkbuRJka0Trdg8UO') { creditosComprados = 8; diasVigencia = 30; }
      else if (priceId === 'price_1UCvjAPXqkbuRJkaF7V8zcEw') { creditosComprados = 12; diasVigencia = 30; }
      else if (priceId === 'price_1UCvo1PXqkbuRJkaOJUcfZ7M') { creditosComprados = 16; diasVigencia = 30; }
      else if (priceId === 'price_1UCvovPXqkbuRJkauMH3Ffkg') { creditosComprados = 20; diasVigencia = 45; }
      else if (priceId === 'price_1UCvq3PXqkbuRJkapXnB8gQ5') { creditosComprados = 999; diasVigencia = 60; }

      if (creditosComprados > 0) {
        const montoPagado = session.amount_total ? session.amount_total / 100 : 0;
        const { data: procesado, error } = await supabase.rpc('procesar_pago_stripe', {
          p_session_id: session.id,
          p_user_id: userId,
          p_creditos: creditosComprados,
          p_dias: diasVigencia,
          p_monto: montoPagado,
          p_paquete: creditosComprados === 999 ? 'Ilimitadas' : `${creditosComprados} Clases`,
          p_nombre: session.customer_details?.name || 'Venta Online',
        });
        if (error) {
          console.error('Error procesando pago Stripe:', error.message);
          return NextResponse.json({ error: 'No se pudo aplicar el pago' }, { status: 500 });
        }
        console.log(procesado ? 'Pago aplicado' : 'Pago ya procesado, sin duplicar');
      } else {
        console.error('PriceId no reconocido:', priceId);
        return NextResponse.json({ error: 'Paquete no reconocido' }, { status: 500 });
      }
    }
  }

  // Le avisamos a Stripe que recibimos el mensaje bien para que no lo vuelva a mandar
  return NextResponse.json({ received: true });
}