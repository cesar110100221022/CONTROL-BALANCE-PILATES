export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { supabaseServidor } from '../../../lib/supabase-server';
import { enviarWhatsAppPlantilla, WHATSAPP_ADMIN } from '../../../lib/whatsapp';

// Resumen de las 9:00 pm (Monterrey) para la encargada. Cron: 0 3 * * * UTC.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const supabase = supabaseServidor();
  const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Monterrey' }));
  const iso = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1);

  const [{ data: clasesHoy }, { data: clasesManana }, { data: reservas }, { data: txHoy }, { data: espera }] = await Promise.all([
    supabase.from('clases').select('*').eq('dia', iso(hoy)).eq('estatus', 'activa'),
    supabase.from('clases').select('*').eq('dia', iso(manana)).eq('estatus', 'activa'),
    supabase.from('reservas').select('*').in('estatus', ['confirmada', 'asistio', 'no_llego']),
    supabase.from('transacciones').select('*').gte('fecha_pago', `${iso(hoy)}T00:00:00-06:00`),
    supabase.from('lista_espera').select('*').eq('estatus', 'esperando'),
  ]);

  const idsHoy = new Set((clasesHoy || []).map((c: any) => c.id));
  const idsManana = new Set((clasesManana || []).map((c: any) => c.id));
  const asistieron = (reservas || []).filter((r: any) => idsHoy.has(r.clase_id) && r.estatus === 'asistio').length;
  const noLlegaron = (reservas || []).filter((r: any) => idsHoy.has(r.clase_id) && r.estatus === 'no_llego').length;
  const reservasManana = (reservas || []).filter((r: any) => idsManana.has(r.clase_id) && r.estatus === 'confirmada').length;
  const ventasHoy = (txHoy || []).filter((t: any) => t.estatus_pago === 'Pagado');
  const totalHoy = ventasHoy.reduce((a: number, t: any) => a + Number(t.monto_mxn || 0), 0);
  const pendienteHoy = (txHoy || []).filter((t: any) => t.estatus_pago === 'Pendiente')
    .reduce((a: number, t: any) => a + Number(t.monto_mxn || 0), 0);

  const texto = [
    `Resumen Control Balance ${iso(hoy)}`,
    `Clases hoy: ${(clasesHoy || []).length} · Asistieron: ${asistieron} · No llegaron: ${noLlegaron}`,
    `Ventas hoy: $${totalHoy.toLocaleString('es-MX')} (${ventasHoy.length}) · Pendiente: $${pendienteHoy.toLocaleString('es-MX')}`,
    `Reservas para manana: ${reservasManana} en ${(clasesManana || []).length} clases`,
    `Lista de espera activa: ${(espera || []).length}`,
  ].join('\n');

  const correoAdmin = process.env.ADMIN_EMAIL || 'controlbalancestudio26@gmail.com';
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: 'Control Balance <onboarding@resend.dev>',
    to: [correoAdmin],
    subject: `Resumen del dia ${iso(hoy)} - Control Balance`,
    text: texto,
  });
  await enviarWhatsAppPlantilla(WHATSAPP_ADMIN, 'resumen_dia', [texto.replace(/\n/g, ' · ')]);
  if (error) return NextResponse.json({ error: error.message, resumen: texto }, { status: 400 });
  return NextResponse.json({ ok: true, resumen: texto });
}
