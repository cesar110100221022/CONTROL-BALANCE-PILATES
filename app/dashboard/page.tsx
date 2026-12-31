"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";
import { ModalReserva } from "../../components/modal-reserva";
import Swal from 'sweetalert2';
import { AlertTriangle } from "lucide-react"; // 👇 ESTA ES LA LÍNEA NUEVA

export default function DashboardClienta() {
  const [perfil, setPerfil] = useState<any>(null);
  const [misReservas, setMisReservas] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalReagendar, setModalReagendar] = useState<any>({ isOpen:false, reserva:null, clases:[], dia:"", cargando:false, procesando:false });
  // NUEVO: Memoria para la ventana de cancelación elegante
  const [modalCancelacion, setModalCancelacion] = useState<any>({ 
    isOpen: false, 
    reserva: null, 
    devuelveCredito: false, 
    titulo: "", 
    mensaje: "",
    isCanceling: false // <-- AGREGAR ESTO
  });

  useEffect(() => {
    cargarDatos();
  }, []);
  // 👇 AGREGAR ESTO: RECUPERACIÓN DE CARRITO STRIPE 👇
  useEffect(() => {
    // Solo se ejecuta cuando el perfil ya terminó de cargar
    if (!perfil) return;
    
    // Busca si la clienta dejó un paquete pendiente antes de loguearse
    const paquetePendiente = localStorage.getItem("paquetePendienteStripe");
    
    if (paquetePendiente) {
      // 1. Lo borramos al instante para evitar que se ejecute dos veces (ciclo infinito)
      localStorage.removeItem("paquetePendienteStripe");
      
      // 2. Le avisamos a la clienta para que no se asuste con el salto de pantalla
      Swal.fire({
        title: "¡Cuenta creada con éxito!",
        text: "Te estamos redirigiendo al pago seguro de tu paquete...",
        icon: "info",
        showConfirmButton: false,
        allowOutsideClick: false,
        timer: 2500
      });

      // 3. Disparamos la pasarela de Stripe automáticamente
      supabase.auth.getSession().then(({ data }) => fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
        body: JSON.stringify({ priceId: paquetePendiente })
      }))
      .then(res => res.json())
      .then(datos => {
        if (datos.url) {
          window.location.href = datos.url;
        }
      })
      .catch(err => console.error("Error al recuperar compra:", err));
    }
  }, [perfil]);
  // 👆 FIN DEL AGREGADO 👆

  const cargarDatos = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    // Traer Perfil
    const { data: dataPerfil } = await supabase.from("perfiles").select("*").eq("id", user.id).single();
    if (dataPerfil) setPerfil(dataPerfil);

    // Traer Reservas + Clases (Para saber la fecha y hora exacta de la clase)
    if (dataPerfil) {
      const { data: reservas } = await supabase.from("reservas").select("*").eq("user_id", dataPerfil.id).eq("estatus","confirmada").order("fecha_reserva", { ascending: false });
      const { data: clases } = await supabase.from("clases").select("*").eq("estatus","activa");
      
      if (reservas && clases) {
        // Unimos la reserva con la información de su clase
        const reservasArmadas = reservas.map(r => ({
          ...r,
          claseInfo: clases.find(c => String(c.id) === String(r.clase_id))
        })).filter(r => r.claseInfo); // Solo mostrar si la clase aún existe
        setMisReservas(reservasArmadas);
      }
    }
    setIsLoading(false);
  };

  // --- INICIO: INTELIGENCIA DE TIEMPO BLINDADA (ESPEJO NEUTRAL MTY) ---
  const calcularHorasFaltantes = (dia: string, horario: string) => {
    const [year, month, day] = dia.split('-');
    const [horaMin, ampm] = horario.split(' ');
    let h = parseInt(horaMin.split(':')[0], 10);
    const m = parseInt(horaMin.split(':')[1], 10);
    if (ampm.toUpperCase() === 'PM' && h !== 12) h += 12;
    if (ampm.toUpperCase() === 'AM' && h === 12) h = 0;
    
    // 1. Forzar a JavaScript a darnos los números exactos de Monterrey AHORA mismo
    const formatter = new Intl.DateTimeFormat('en-US', { 
      timeZone: 'America/Monterrey', 
      year: 'numeric', month: 'numeric', day: 'numeric', 
      hour: 'numeric', minute: 'numeric', second: 'numeric', 
      hour12: false 
    });
    
    const partesMTY = formatter.formatToParts(new Date());
    const mty: any = {};
    partesMTY.forEach(p => mty[p.type] = p.value);
    
    // 2. Armamos ambas fechas como un "espejo" abstracto sin importar dónde esté el celular
    const fechaActualMonterrey = new Date(mty.year, mty.month - 1, mty.day, mty.hour, mty.minute, mty.second);
    const fechaDeLaClase = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), h, m, 0);
    
    // 3. Calculamos la diferencia matemáticamente perfecta
    return (fechaDeLaClase.getTime() - fechaActualMonterrey.getTime()) / (1000 * 60 * 60);
  };

  const abrirModalCancelacion = (reserva: any) => {
    const horasFaltantes = calcularHorasFaltantes(reserva.claseInfo.dia, reserva.claseInfo.horario);
    const devuelveCredito = horasFaltantes >= 12;

    setModalCancelacion({
      isOpen: true,
      reserva,
      devuelveCredito,
      titulo: devuelveCredito ? "¿Cancelar Reserva?" : "Penalización por Tiempo",
      mensaje: devuelveCredito 
        ? `¿Deseas cancelar tu clase de ${reserva.claseInfo.nombre}?\n\nAl cancelar con más de 12 horas de anticipación, tu crédito será devuelto a tu cuenta inmediatamente.` 
        : `Faltan menos de 12 horas para tu clase. Si cancelas ahora, perderás tu lugar y NO se te devolverá el crédito.\n\n¿Confirmas que deseas cancelar de todos modos?`
    });
  };

  const confirmarCancelacion = async () => {
    const { reserva, devuelveCredito } = modalCancelacion;
    if (!reserva) return;

    setModalCancelacion({ ...modalCancelacion, isCanceling: true });

    try {
      // Operacion atomica: la base valida que sea su reserva, aplica la regla
      // de 12 horas, borra y devuelve el credito si corresponde, todo junto.
      const { data: resultado, error: errorRPC } = await supabase
        .rpc('cancelar_reserva', { p_reserva_id: reserva.id });

      if (errorRPC) throw new Error(errorRPC.message);

      const fila = Array.isArray(resultado) ? resultado[0] : resultado;
      const devueltoReal = fila?.devuelto ?? devuelveCredito;
      const creditosFinales = fila?.creditos ?? perfil.creditos;
      setPerfil({ ...perfil, creditos: creditosFinales });

      // 3. LIMPIEZA VISUAL DE LA PANTALLA
      setMisReservas(misReservas.filter(r => r.id !== reserva.id));
      setModalCancelacion({ ...modalCancelacion, isOpen: false, isCanceling: false });
      
      Swal.fire({
        title: "Clase Cancelada",
        text: devueltoReal ? "Tu crédito ha sido devuelto." : "No hubo devolución.",
        icon: devueltoReal ? "success" : "info",
        confirmButtonColor: "#059669"
      });

      // 4. DISPARADOR DE CORREO
      try {
        await fetch('/api/notificacion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ''}` },
          body: JSON.stringify({
            tipo: 'CANCELACION',
            datos: {
              nombreCliente: perfil?.nombre || "Clienta",
              telefono: perfil?.whatsapp || "",
              dia: reserva.claseInfo?.dia || "Día",
              clase: reserva.claseInfo?.nombre || "Clase",
              horario: reserva.claseInfo?.horario || "Horario",
              creditosRestantes: creditosFinales
            }
          })
        });
      } catch (error) {
        // Log interno para que Vercel te avise si falla el proveedor de correos
        console.error("⚠️ Aviso Interno: El correo de cancelación no se pudo enviar a la administradora.", error);
      }

    } catch (error: any) {
      console.error("Fallo crítico:", error);
      setModalCancelacion({ ...modalCancelacion, isCanceling: false });
      
      Swal.fire({
        title: "Aviso de Sistema",
        text: error.message || "Hubo un error interno.",
        icon: "error",
        confirmButtonColor: "#dc2626"
      });
    }
  };
  // --- FIN: INTELIGENCIA DE TIEMPO ---

  const abrirReagendar = async (reserva:any) => {
    setModalReagendar({ isOpen:true, reserva, clases:[], dia:"", cargando:true, procesando:false });
    const [{ data: clases }, { data: cupos }] = await Promise.all([
      supabase.from("clases").select("*").eq("estatus","activa"),
      supabase.rpc("cupos_clases"),
    ]);
    const ocupadas:any = {};
    (cupos||[]).forEach((c:any)=>{ ocupadas[c.clase_id]=Number(c.ocupadas)||0; });
    const yaReservadas = new Set(misReservas.map((r:any)=>String(r.clase_id)));
    const disponibles = (clases||[])
      .filter((c:any)=> String(c.id)!==String(reserva.clase_id) && !yaReservadas.has(String(c.id)))
      .filter((c:any)=> calcularHorasFaltantes(c.dia,c.horario) > 0)
      .filter((c:any)=> (ocupadas[c.id]||0) < (c.cupo_max||6))
      .sort((a:any,b:any)=> calcularHorasFaltantes(a.dia,a.horario)-calcularHorasFaltantes(b.dia,b.horario));
    setModalReagendar({ isOpen:true, reserva, clases:disponibles, dia:disponibles[0]?.dia||"", cargando:false, procesando:false });
  };

  const confirmarReagendar = async (claseNueva:any) => {
    setModalReagendar((m:any)=>({ ...m, procesando:true }));
    const { error } = await supabase.rpc("reagendar_reserva", { p_reserva_id: modalReagendar.reserva.id, p_clase_nueva_id: claseNueva.id });
    if (error) {
      setModalReagendar((m:any)=>({ ...m, procesando:false }));
      Swal.fire({ title:"No se pudo reagendar", text:error.message, icon:"error", confirmButtonColor:"#dc2626" });
      return;
    }
    setModalReagendar({ isOpen:false, reserva:null, clases:[], dia:"", cargando:false, procesando:false });
    await cargarDatos();
    Swal.fire({ title:"¡Clase reagendada!", text:`Tu lugar quedó en ${claseNueva.nombre}, ${claseNueva.dia} a las ${claseNueva.horario}. No se te cobró crédito extra.`, icon:"success", confirmButtonColor:"#059669" });
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  // --- INICIO: SKELETON LOADER PREMIUM ---
  if (isLoading) return (
    <div className="min-h-screen bg-background relative z-10 max-w-[1000px] mx-auto p-6 md:p-12 pt-20">
      <div className="flex flex-col md:flex-row justify-between items-center mb-16 gap-6 animate-pulse">
        <div className="space-y-3 w-full md:w-1/3">
          <div className="h-3 w-32 bg-secondary/80 rounded"></div>
          <div className="h-10 w-48 bg-secondary/60 rounded-xl"></div>
        </div>
        <div className="h-10 w-32 bg-secondary/50 rounded-full"></div>
      </div>
      <div className="grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 h-[350px] bg-secondary/40 rounded-[2rem] animate-pulse"></div>
        <div className="lg:col-span-7 space-y-4">
          <div className="h-4 w-40 bg-secondary/50 rounded mb-6 animate-pulse"></div>
          <div className="h-28 bg-secondary/30 rounded-3xl animate-pulse"></div>
          <div className="h-28 bg-secondary/30 rounded-3xl animate-pulse"></div>
        </div>
      </div>
    </div>
  );
  // --- FIN: SKELETON LOADER PREMIUM ---

 // Filtramos y ORDENAMOS cronológicamente las clases (las más próximas primero)
 const misClasesActivas = misReservas
 .filter(r => calcularHorasFaltantes(r.claseInfo.dia, r.claseInfo.horario) > -2)
 .sort((a, b) => calcularHorasFaltantes(a.claseInfo.dia, a.claseInfo.horario) - calcularHorasFaltantes(b.claseInfo.dia, b.claseInfo.horario));
// --- INICIO: LÓGICA DE ALERTA DE CADUCIDAD PARA LA CLIENTA ---
let expiraPronto = false;
let diasFaltantes = 0;
if (perfil?.creditos > 0 && perfil?.fecha_expiracion) {
  const hoy = new Date();
  // Extraemos la fecha exacta ignorando zonas horarias
  const [y, m, d] = perfil.fecha_expiracion.split('-');
  const fechaExp = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
  const diffTime = fechaExp.getTime() - hoy.getTime();
  diasFaltantes = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  // Si le faltan 7 días o menos (y no es un número negativo), encendemos la alerta
  if (diasFaltantes >= 0 && diasFaltantes <= 7) expiraPronto = true;
}
// --- FIN: LÓGICA DE ALERTA ---
 return (
  <main className="min-h-screen bg-background text-foreground bg-[url('/images/studio-hero.png')] bg-cover bg-fixed bg-center relative">
    <div className="absolute inset-0 bg-background/95 backdrop-blur-3xl"></div>
    
    <div className="relative z-10 max-w-[1000px] mx-auto p-6 md:p-12 pt-20">
      
      {/* --- INICIO: ENCABEZADO VIP --- */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-16 gap-6">
        <div className="text-center md:text-left">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2 font-bold">Mi Espacio Balance</p>
          <h1 className="font-serif text-5xl text-foreground">Hola, {perfil?.nombre?.split(' ')[0] || "Atleta"}</h1>
        </div>
        <div className="flex flex-wrap justify-center items-center gap-4 md:gap-6">
          <button onClick={() => router.push("/")} className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer">← Inicio</button>
          <button onClick={cerrarSesion} className="text-[10px] uppercase tracking-widest font-bold text-red-500 hover:text-red-700 transition-colors cursor-pointer border border-red-500/30 px-4 py-2 rounded-full hover:bg-red-500/10">Cerrar Sesión</button>
        </div>
      </header>
      {/* --- FIN: ENCABEZADO VIP --- */}

      <div className="grid lg:grid-cols-12 gap-10">
        
       {/* COLUMNA IZQUIERDA: TARJETA DE CRÉDITOS CLARA Y LIMPIA */}
       <div className="lg:col-span-5 space-y-6">
            <div className="bg-card border border-border p-10 rounded-[2rem] shadow-xl relative overflow-hidden">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2 font-bold">Créditos Disponibles</p>
              <div className="flex items-baseline gap-3">
                <span className="text-8xl font-sans font-light tracking-tighter text-foreground">{perfil?.creditos || 0}</span>
                <span className="text-xs uppercase tracking-widest text-muted-foreground font-bold">Clases</span>
              </div>

              {/* 👇 AGREGAR ESTO: ALERTA DE VENCIMIENTO VISUAL 👇 */}
              {expiraPronto && (
                <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 shadow-sm animate-in fade-in zoom-in duration-500">
                  <AlertTriangle className="text-amber-500 shrink-0" size={18} />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-800 mb-0.5">Aviso Importante</p>
                    <p className="text-xs text-amber-700/90 leading-relaxed">
                      Tus clases vencen en <b>{diasFaltantes} {diasFaltantes === 1 ? 'día' : 'días'}</b>. Asegúrate de agendarlas antes de que expiren.
                    </p>
                  </div>
                </div>
              )}
              {/* 👆 FIN DEL AGREGADO 👆 */}
              
              <div className="mt-12 flex flex-col gap-3">
                {/* BOTÓN LIMPIO Y DE ALTO CONTRASTE */}
                <button 
                  onClick={() => setIsModalOpen(true)} 
                  className="w-full bg-foreground text-background py-4 rounded-xl text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-all cursor-pointer shadow-md hover:shadow-lg transform hover:-translate-y-1"
                >
                  + Reservar Clase
                </button>
                {perfil?.creditos > 0 && perfil?.creditos <= 2 && !expiraPronto && (
                <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 shadow-sm">
                  <AlertTriangle className="text-amber-500 shrink-0" size={18} />
                  <div><p className="text-[10px] font-bold uppercase tracking-widest text-amber-800 mb-0.5">Te quedan pocos créditos</p>
                  <p className="text-xs text-amber-700/90 leading-relaxed">Tienes <b>{perfil.creditos} {perfil.creditos===1?'clase':'clases'}</b>. Renueva tu paquete para no quedarte sin lugar.</p></div>
                </div>
              )}
              {perfil?.creditos <= 0 && (
                  <button onClick={() => window.open("https://wa.me/528124697382", "_blank")} className="w-full bg-secondary text-foreground py-4 rounded-xl text-xs uppercase tracking-widest font-bold hover:bg-secondary/80 transition-colors cursor-pointer border border-border">
                    Recargar Paquete
                  </button>
                )}
              </div>
            </div>

          {/* AVISO DE POLÍTICAS (AHORA ES SUTIL Y ELEGANTE) */}
          <div className="bg-card/30 backdrop-blur-md border border-border p-6 rounded-3xl flex items-start gap-4">
            <span className="text-2xl mt-1 text-muted-foreground/50">⚖️</span>
            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-widest mb-1 text-foreground">Política de Cancelación</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Cancela con al menos <b>12 horas de anticipación</b> para no perder tu crédito.
              </p>
            </div>
          </div>
        </div>
        {/* --- FIN: TARJETA NEGRA --- */}

        {/* --- INICIO: LISTA DE CLASES LIMPIA --- */}
        <div className="lg:col-span-7">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-6">Tus Próximas Reservas</h3>
          
          {misClasesActivas.length === 0 ? (
            <div className="bg-card/10 backdrop-blur-sm border border-dashed border-border/60 p-12 rounded-[2rem] text-center flex flex-col items-center justify-center h-64">
              <span className="text-4xl mb-4 opacity-40 block filter grayscale">🍃</span>
              <p className="text-muted-foreground text-sm font-medium">Tu agenda está libre.</p>
              <button onClick={() => setIsModalOpen(true)} className="mt-4 text-[10px] uppercase tracking-widest font-bold text-primary hover:underline cursor-pointer">
                Ver horarios disponibles
              </button>
            </div>
          ) : (
            <div className="space-y-4">
             {misClasesActivas.map((reserva) => {
                const horasFaltantes = calcularHorasFaltantes(reserva.claseInfo.dia, reserva.claseInfo.horario);
                const estaEnPenalizacion = horasFaltantes > 0 && horasFaltantes < 12;
                
                const [year, month, day] = reserva.claseInfo.dia.split('-');
                const fechaLocalExacta = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));

                return (
                  <div key={reserva.id} className="bg-card/40 backdrop-blur-md border border-border p-6 rounded-3xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6 transition-transform hover:-translate-y-1">
                    <div>
                      <div className="flex items-center gap-3 mb-3">
                        <span className="bg-foreground text-background px-3 py-1 rounded-full text-[9px] uppercase font-bold tracking-wider">
                          {reserva.claseInfo.nombre}
                        </span>
                        {estaEnPenalizacion && (
                          <span className="text-[9px] bg-red-100 text-red-600 px-2 py-1 rounded-full font-bold uppercase tracking-wider flex items-center gap-1 border border-red-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                            Penalización Activa
                          </span>
                        )}
                      </div>
                      <h4 className="font-serif text-2xl mt-1 text-foreground capitalize">
                        {fechaLocalExacta.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}
                      </h4>
                      <p className="text-primary font-bold text-sm tracking-wider mt-1">{reserva.claseInfo.horario}</p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <button
                      onClick={() => abrirReagendar(reserva)}
                      className="w-full sm:w-auto px-5 py-3 border border-border text-foreground rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-secondary/60 transition-colors cursor-pointer text-center"
                    >
                      Reagendar
                    </button>
                    <button 
                      onClick={() => abrirModalCancelacion(reserva)}
                      className="w-full sm:w-auto px-5 py-3 border border-red-200 text-red-500 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-red-50 hover:border-red-300 transition-colors cursor-pointer text-center"
                    >
                      Cancelar Clase
                    </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {/* --- FIN: LISTA DE CLASES LIMPIA --- */}
      </div>
    </div>
    {/* --- INICIO: MODAL DE CANCELACIÓN ELEGANTE --- */}
    {modalCancelacion.isOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in p-4">
        <div className="bg-card w-full max-w-sm rounded-[2rem] shadow-2xl border border-border overflow-hidden text-center p-8 transform transition-all animate-in zoom-in-95 duration-200">
          
          <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-6 shadow-inner border ${modalCancelacion.devuelveCredito ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
            <span className="text-3xl">{modalCancelacion.devuelveCredito ? '✨' : '⚠️'}</span>
          </div>
          
          <h3 className={`font-serif text-2xl mb-3 ${modalCancelacion.devuelveCredito ? 'text-foreground' : 'text-red-600'}`}>
            {modalCancelacion.titulo}
          </h3>
          
          <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line mb-8">
            {modalCancelacion.mensaje}
          </p>
          
          <div className="flex flex-col gap-3">
            <button 
              onClick={confirmarCancelacion} 
              disabled={modalCancelacion.isCanceling}
              className={`w-full py-4 rounded-xl text-xs uppercase tracking-widest font-bold text-white transition-all cursor-pointer shadow-md hover:shadow-lg hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:-translate-y-0 ${modalCancelacion.devuelveCredito ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
            >
              {modalCancelacion.isCanceling ? "Cancelando..." : "Sí, Cancelar Clase"}
            </button>
            <button 
              onClick={() => setModalCancelacion({ ...modalCancelacion, isOpen: false })} 
              className="w-full py-4 rounded-xl text-xs uppercase tracking-widest font-bold text-muted-foreground bg-secondary/50 hover:bg-secondary border border-transparent hover:border-border transition-all cursor-pointer"
            >
              Conservar mi lugar
            </button>
          </div>
        </div>
      </div>
    )}
    {/* --- FIN: MODAL DE CANCELACIÓN ELEGANTE --- */}
    

    {modalReagendar.isOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-card w-full max-w-md rounded-[2rem] shadow-2xl border border-border p-8 max-h-[85vh] overflow-y-auto">
          <h3 className="font-serif text-2xl mb-2 text-foreground">Reagendar clase</h3>
          <p className="text-sm text-muted-foreground mb-6">Elige tu nuevo horario. No se te cobra crédito extra.</p>
          {modalReagendar.cargando ? (
            <p className="text-sm text-muted-foreground">Cargando horarios...</p>
          ) : modalReagendar.clases.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay clases con lugar disponible por ahora.</p>
          ) : (
            <>
              <div className="flex gap-2 flex-wrap mb-4">
                {Array.from(new Set(modalReagendar.clases.map((c:any)=>c.dia))).map((dia:any)=>(
                  <button key={dia} onClick={()=>setModalReagendar((m:any)=>({...m,dia}))}
                    className={`px-3 py-2 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer border ${modalReagendar.dia===dia ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground"}`}>
                    {new Date(dia.split('-')[0], dia.split('-')[1]-1, dia.split('-')[2]).toLocaleDateString('es-MX',{weekday:'short',day:'numeric',month:'short'})}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {modalReagendar.clases.filter((c:any)=>c.dia===modalReagendar.dia).map((c:any)=>(
                  <button key={c.id} disabled={modalReagendar.procesando} onClick={()=>confirmarReagendar(c)}
                    className="px-4 py-3 rounded-xl border border-border text-sm font-bold hover:bg-secondary/60 transition-colors cursor-pointer disabled:opacity-50">
                    {c.horario}
                    <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{c.nombre}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <button onClick={()=>setModalReagendar({ isOpen:false, reserva:null, clases:[], dia:"", cargando:false, procesando:false })}
            className="w-full mt-6 py-4 rounded-xl text-xs uppercase tracking-widest font-bold text-muted-foreground bg-secondary/50 hover:bg-secondary cursor-pointer">
            Conservar mi lugar
          </button>
        </div>
      </div>
    )}

    {/* AQUÍ INYECTAMOS EL MODAL FLOTANTE QUE YA TENÍAS */}
    <ModalReserva 
      isOpen={isModalOpen} 
      onClose={() => setIsModalOpen(false)} 
      perfil={perfil}
      onActualizarPerfil={(nuevoPerfil: any) => setPerfil(nuevoPerfil)}
      onReservaExitosa={cargarDatos}
    />
  </main>
);
}