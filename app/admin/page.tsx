"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";
import Swal from 'sweetalert2';
import { DollarSign, Users, CalendarCheck, Gift, Search, AlertTriangle, UserPlus, MessageCircle, CheckCircle, Check, CreditCard, ShieldAlert, List, Star, Zap, Clock, Calendar, X, Inbox, ArrowLeft } from "lucide-react";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState("hoy"); // clientas, reservas, horarios
  
  // Memorias para almacenar los datos
  const [clientes, setClientes] = useState<any[]>([]);
  const [reservas, setReservas] = useState<any[]>([]);
  const [clases, setClases] = useState<any[]>([]);
  const [listaEspera, setListaEspera] = useState<any[]>([]);

 // 🛡️ BLINDAJE DE ZONA HORARIA: Obligar al servidor a leer la hora de Monterrey
 const obtenerFechaLocal = (fecha: Date) => {
  const fechaOficial = new Date(fecha.toLocaleString("en-US", { timeZone: "America/Monterrey" }));
  const year = fechaOficial.getFullYear();
  const month = String(fechaOficial.getMonth() + 1).padStart(2, '0');
  const day = String(fechaOficial.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Generador dinámico de los próximos 7 días con fecha exacta local
const obtenerDias = () => [...Array(7)].map((_, i) => {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }));
  d.setDate(d.getDate() + i);
  return {
    id: obtenerFechaLocal(d),
    nombre: d.toLocaleDateString('es-MX', { weekday: 'short' }),
    numero: d.getDate(),
    completo: d.toLocaleDateString('es-MX', { weekday: 'long' })
  };
});

  const diasCalendario = obtenerDias();
  const [diaSeleccionado, setDiaSeleccionado] = useState(diasCalendario[0].id);

  // Formulario para crear nueva clase
  const [nuevoNombreClase, setNuevoNombreClase] = useState("Pilates Reformer");
  const [nuevoHorario, setNuevoHorario] = useState("08:00 AM");
  const [nuevoCupo, setNuevoCupo] = useState(6);
  const [isCreandoClase, setIsCreandoClase] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  
 // --- INICIO: CATÁLOGO DE PAQUETES ---
 const PAQUETES = [
  { id: 1, nombre: "Clase suelta", clases: 1, precio: 240, dias: 7 },
  { id: 2, nombre: "Paquete de 8 clases", clases: 8, precio: 1200, dias: 30 },
  { id: 3, nombre: "Paquete de 12 clases", clases: 12, precio: 1780, dias: 30 },
  { id: 4, nombre: "Paquete de 16 clases", clases: 16, precio: 2280, dias: 30 },
  { id: 5, nombre: "Paquete de 20 clases", clases: 20, precio: 2780, dias: 45 },
  { id: 6, nombre: "Clases ilimitadas", clases: 999, precio: 3200, dias: 60 },
  { id: 7, nombre: "Usuaria TotalPass", clases: 1, precio: 0, dias: 7 },
  { id: 8, nombre: "Clase de Prueba", clases: 1, precio: 0, dias: 7 },
];

// Función de Inteligencia Financiera (Calcula exacto por clienta)
const calcularFinanzasExactas = () => {
  let ingresosTotales = 0;
  let totalClasesVendidas = 0;
  
  clientes.forEach(cliente => {
    // 1. ¿Cuántas reservas activas tiene?
    const reservasCliente = reservas.filter(r => r.whatsapp === cliente.whatsapp).length;
    // 2. Sumamos sus reservas + los créditos que aún no usa
    const totalClases = (cliente.creditos || 0) + reservasCliente;
    
    if (totalClases > 0) {
      totalClasesVendidas += totalClases;
      let clasesPorCalcular = totalClases;
      
      // Ordenamos paquetes del más grande al más chico (ignorando los de $0)
      const paquetesOrdenados = PAQUETES.filter(p => p.precio > 0).sort((a, b) => b.clases - a.clases);
      
      // 3. Algoritmo: Empaqueta las clases de la clienta al precio exacto
      for (const paquete of paquetesOrdenados) {
        if (clasesPorCalcular >= paquete.clases) {
          const cantidadPaquetes = Math.floor(clasesPorCalcular / paquete.clases);
          ingresosTotales += cantidadPaquetes * paquete.precio;
          clasesPorCalcular -= cantidadPaquetes * paquete.clases;
        }
      }
    }
  });
  
  return { ingresosTotales, totalClasesVendidas };
};

const finanzas = calcularFinanzasExactas();
// --- FIN: CATÁLOGO DE PAQUETES ---
// Memorias para los buscadores
const [busquedaCliente, setBusquedaCliente] = useState("");
const [busquedaReserva, setBusquedaReserva] = useState("");
const [filtroCeroCreditos, setFiltroCeroCreditos] = useState(false); // <-- AGREGAR ESTO
  const router = useRouter();

  // --- INICIO: FUNCIÓN CERRAR SESIÓN ---
  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };
  // --- FIN: FUNCIÓN CERRAR SESIÓN ---

  // --- INICIO: MÓDULO FINANCIERO (ESTADOS Y FUNCIÓN) ---
  const [isVentaModalOpen, setIsVentaModalOpen] = useState(false);
  const [clienteVenta, setClienteVenta] = useState<any>(null);
  const [paqueteSeleccionado, setPaqueteSeleccionado] = useState(PAQUETES[1]); // Por defecto Paquete de 8
  const [metodoPago, setMetodoPago] = useState("Transferencia");
  const [estatusPago, setEstatusPago] = useState("Pagado");
  const [isProcesandoVenta, setIsProcesandoVenta] = useState(false);
  const [deudas, setDeudas] = useState<any[]>([]); // MEMORIA DE DEUDAS

  const saldarDeuda = async (deudaId: string, nombre: string) => {
    const confirmacion = await Swal.fire({
      title: "¿Confirmas el pago?",
      text: `¿Confirmas que ${nombre} ya te transfirió o pagó en efectivo?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#059669", // Verde
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Sí, ya recibí el dinero",
      cancelButtonText: "Cancelar"
    });
    
    if (!confirmacion.isConfirmed) return;

    setIsLoading(true);
    try {
      const { error } = await supabase.from("transacciones").update({ estatus_pago: "Pagado" }).eq("id", deudaId);
      if (error) throw error;
      setDeudas(deudas.filter(d => d.id !== deudaId));
      Swal.fire("¡Saldado!", "La deuda ha sido marcada como pagada.", "success");
    } catch (error) {
      Swal.fire("Error", "No se pudo actualizar el pago.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const procesarVenta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteVenta) return;
    if (isProcesandoVenta) return; // 🛡️ CANDADO ANTI-REBOTE: Bloquea doble clic accidental
    setIsProcesandoVenta(true);

    try {
      // Operacion atomica: recibo + creditos + vigencia juntos
      const { data: venta, error: errorVenta } = await supabase.rpc("vender_paquete", {
        p_cliente_id: clienteVenta.id,
        p_paquete: paqueteSeleccionado.nombre,
        p_monto: paqueteSeleccionado.precio,
        p_metodo: metodoPago,
        p_estatus: estatusPago,
        p_clases: paqueteSeleccionado.clases,
        p_dias: paqueteSeleccionado.dias || 30,
      });
      if (errorVenta) throw errorVenta;
      const nuevosCreditos = venta?.creditos ?? (clienteVenta.creditos || 0) + paqueteSeleccionado.clases;
      const fechaExpiracionSQL = venta?.fecha_expiracion;
      if (estatusPago === "Pendiente" && venta) {
        setDeudas(prev => [...prev, { id: venta.transaccion_id, cliente_nombre: venta.cliente_nombre, cliente_whatsapp: venta.cliente_whatsapp, paquete_comprado: paqueteSeleccionado.nombre, monto_mxn: paqueteSeleccionado.precio, metodo_pago: metodoPago, estatus_pago: estatusPago }]);
      }
      setClientes(clientes.map(c => c.id === clienteVenta.id ? { ...c, creditos: nuevosCreditos, fecha_expiracion: fechaExpiracionSQL } : c));
      await cargarEstadisticas();
      setIsVentaModalOpen(false); // Cerramos el modal tuyo primero
      Swal.fire({
        title: "¡Venta Exitosa!",
        text: `Se sumaron ${paqueteSeleccionado.clases} créditos a ${clienteVenta.nombre}.`,
        icon: "success",
        confirmButtonColor: "#059669"
      });
    } catch (error) {
      console.error("Error en la venta:", error);
      Swal.fire({
        title: "Error",
        text: "Hubo un error al procesar la venta: " + ((error as any)?.message || "revisa la conexión."),
        icon: "error",
        confirmButtonColor: "#dc2626"
      });
    } finally {
      setIsProcesandoVenta(false);
    }
  };
  // --- FIN: MÓDULO FINANCIERO ---
// --- INICIO: BOTÓN CONCIERGE (AGENDAR MANUAL) ---
const [isConciergeOpen, setIsConciergeOpen] = useState(false);
const [claseConciergeId, setClaseConciergeId] = useState<string | null>(null);

// Estados para Modo Existente
const [clienteConciergeId, setClienteConciergeId] = useState("");

// Estados para Modo Invitada
const [tipoConcierge, setTipoConcierge] = useState("existente"); // "existente" | "nueva"
const [nuevoNombreConcierge, setNuevoNombreConcierge] = useState("");
const [nuevoWhatsappConcierge, setNuevoWhatsappConcierge] = useState("");

const ejecutarConcierge = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!claseConciergeId) return;
  setIsLoading(true);

  try {
    if (tipoConcierge === "existente") {
      if (!clienteConciergeId) { setIsLoading(false); return; }
      const clienta = clientes.find(c => c.id === clienteConciergeId);
      if (!clienta) { setIsLoading(false); return; }

      if ((clienta.creditos || 0) <= 0) {
        const forzar = confirm(`⚠️ ${clienta.nombre} NO tiene créditos. ¿Deseas agendarla de todos modos y que su saldo quede en números rojos?`);
        if (!forzar) { setIsLoading(false); return; }
      }

      const forzar = (clienta.creditos || 0) <= 0;
      const { data: concierge, error } = await supabase.rpc("agendar_concierge", {
        p_clase_id: claseConciergeId, p_cliente_id: clienta.id, p_nombre: null, p_whatsapp: null, p_forzar: forzar,
      });
      if (error) throw error;
      const nuevosCreditos = concierge?.creditos ?? (clienta.creditos || 0) - 1;
      setClientes(clientes.map(c => c.id === clienta.id ? { ...c, creditos: nuevosCreditos } : c));
      if (concierge) setReservas([{ id: concierge.reserva_id, nombre_cliente: concierge.nombre_cliente, whatsapp: concierge.whatsapp, clase_id: concierge.clase_id }, ...reservas]);
      
      Swal.fire(`🛎️ ¡Servicio VIP exitoso! ${clienta.nombre} fue agregada.`);
    } else {
      // MODO INVITADA (No tiene cuenta de créditos)
      if (!nuevoNombreConcierge || !nuevoWhatsappConcierge) {
        Swal.fire("Por favor llena el nombre y WhatsApp de la invitada.");
        setIsLoading(false); return;
      }

      const { data: concierge, error } = await supabase.rpc("agendar_concierge", {
        p_clase_id: claseConciergeId, p_cliente_id: null,
        p_nombre: nuevoNombreConcierge + " (Invitada)", p_whatsapp: nuevoWhatsappConcierge, p_forzar: true,
      });
      if (error) throw error;
      if (concierge) setReservas([{ id: concierge.reserva_id, nombre_cliente: concierge.nombre_cliente, whatsapp: concierge.whatsapp, clase_id: concierge.clase_id }, ...reservas]);
      
      Swal.fire(`🛎️ ¡Invitada registrada! ${nuevoNombreConcierge} ocupará la cama. (Recuerda cobrarle en el estudio o enviarle link de pago).`);
    }

    setIsConciergeOpen(false);
    setClienteConciergeId("");
    setNuevoNombreConcierge("");
    setNuevoWhatsappConcierge("");
    setTipoConcierge("existente");
  } catch (error) {
    Swal.fire("Error al agendar manualmente.");
  } finally {
    setIsLoading(false);
  }
};
// --- FIN: BOTÓN CONCIERGE ---
// --- INICIO: GESTOR DE LISTA DE ESPERA ---
const [isListaEsperaOpen, setIsListaEsperaOpen] = useState(false);
const [personasEnEspera, setPersonasEnEspera] = useState<any[]>([]);
const [claseEsperaInfo, setClaseEsperaInfo] = useState<any>(null);

const abrirListaEspera = async (clase: any) => {
  setIsLoading(true);
  try {
    // Buscamos quién está formado para esta clase específica
    const { data, error } = await supabase.from("lista_espera").select("*").eq("clase_id", clase.id).eq("estatus","esperando").order("fecha_solicitud", { ascending: true });
    if (error) throw error;
    
    setPersonasEnEspera(data || []);
    setClaseEsperaInfo(clase);
    setIsListaEsperaOpen(true);
  } catch (error) {
    Swal.fire("Error al cargar la lista de espera.");
  } finally {
    setIsLoading(false);
  }
};

const quitarDeLista = async (id: string) => {
  try {
    const { error } = await supabase.from("lista_espera").update({ estatus: "descartada" }).eq("id", id);
    if (error) throw error;
    setPersonasEnEspera(personasEnEspera.filter(p => p.id !== id));
  } catch (error) {
    console.error("Error al borrar de la lista");
  }
};
// --- FIN: GESTOR DE LISTA DE ESPERA ---
// --- INICIO: MÓDULO DE ESTADÍSTICAS GERENCIALES ---
const [cumpleañerasMes, setCumpleañerasMes] = useState<any[]>([]);
const [isCumpleañosModalOpen, setIsCumpleañosModalOpen] = useState(false);
const [corteHoy, setCorteHoy] = useState<any>(null);
const [movimientosMes, setMovimientosMes] = useState<any[]>([]);
const [filtroMetodo, setFiltroMetodo] = useState("Todos");
const [estadisticas, setEstadisticas] = useState({
  ingresosMes: 0,
  paqueteEstrella: "Calculando..."
});

const cargarEstadisticas = async () => {
  try {
    // 🛡️ BLINDAJE CONTABLE: Calculamos el inicio y fin de mes exacto
    const fechaOficial = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }));
    const year = fechaOficial.getFullYear();
    const month = fechaOficial.getMonth() + 1; 
    
    const mesActualStr = String(month).padStart(2, '0');
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonthStr = String(month === 12 ? 1 : month + 1).padStart(2, '0');

    const inicioMes = `${year}-${mesActualStr}-01T00:00:00`;
    const finMes = `${nextYear}-${nextMonthStr}-01T00:00:00`;
    
    // 1. Calcular Ingresos Reales usando comandos de fecha válidos (.gte y .lt)
    const { data: transacciones, error } = await supabase
      .from("transacciones")
      .select("*")
      .gte("fecha_pago", inicioMes) // Cambiado a fecha_pago
      .lt("fecha_pago", finMes);    // Cambiado a fecha_pago

    if (error) console.error("Error al leer transacciones:", error);

    const ingresosReales = transacciones
      ?.filter(tx => tx.estatus_pago === "Pagado")
      .reduce((acc, tx) => acc + (tx.monto_mxn || 0), 0) || 0;

    let paqueteTop = "Ninguno";
    let maxVentas = 0;
    const conteoPaquetes: any = {};
    
    transacciones?.filter(tx => tx.estatus_pago === "Pagado" && Number(tx.monto_mxn||0) > 0).forEach(tx => {
      if (tx.paquete_comprado) {
        conteoPaquetes[tx.paquete_comprado] = (conteoPaquetes[tx.paquete_comprado] || 0) + 1;
        if (conteoPaquetes[tx.paquete_comprado] > maxVentas) {
          maxVentas = conteoPaquetes[tx.paquete_comprado];
          paqueteTop = tx.paquete_comprado;
        }
      }
    });

    // 2. Buscar cumpleañeras del mes
    const mesActualNumero = String(fechaOficial.getMonth() + 1).padStart(2, '0');
    const { data: perfiles } = await supabase.from("perfiles").select("nombre, fecha_nacimiento, whatsapp");
    const cumpleañeras = (perfiles || []).filter(p => p.fecha_nacimiento && p.fecha_nacimiento.split('-')[1] === mesActualNumero);
    setCumpleañerasMes(cumpleañeras);

    setMovimientosMes([...(transacciones||[])].sort((a:any,b:any)=>String(b.fecha_pago).localeCompare(String(a.fecha_pago))));
    setEstadisticas({
      ingresosMes: ingresosReales,
      paqueteEstrella: paqueteTop
    });
    const { data: corte } = await supabase.rpc("corte_diario");
    if (corte) setCorteHoy(corte);
  } catch (error) {
    console.error("Error al cargar estadísticas", error);
  }
};

useEffect(() => {
  cargarEstadisticas();
}, []);
// --- FIN: MÓDULO DE ESTADÍSTICAS GERENCIALES ---
  useEffect(() => {
    cargarDatosGenerales();
  }, []);

  const cargarDatosGenerales = async () => {
    // 4. Cargamos la lista de espera
    const { data: dataEspera } = await supabase.from("lista_espera").select("*").eq("estatus","esperando").order("fecha_solicitud", { ascending: true });
    if (dataEspera) setListaEspera(dataEspera);
    setIsLoading(true);
    
    // Candado VIP
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    const { data: perfilValidador } = await supabase
      .from("perfiles")
      .select("rol")
      .eq("id", user.id)
      .single();

    if (perfilValidador?.rol !== "admin") {
      Swal.fire("Acceso denegado. Esta zona es exclusiva para administración.");
      router.push("/dashboard");
      return;
    }

    // Cargar datos
    const { data: dataClientes } = await supabase.from("perfiles").select("*").order("nombre", { ascending: true });
    if (dataClientes) setClientes(dataClientes);

    const { data: dataClases } = await supabase.from("clases").select("*").eq("estatus","activa");
    if (dataClases) setClases(dataClases);

    const { data: dataReservas } = await supabase.from("reservas").select("*").in("estatus",["confirmada","asistio","no_llego"]).order("fecha_reserva", { ascending: false });
    if (dataReservas) setReservas(dataReservas);

    // BÚSQUEDA DE DEUDORAS FINANCIERAS (BLINDADA CONTRA FANTASMAS)
    const { data: dataDeudas } = await supabase.from("transacciones").select("*").eq("estatus_pago", "Pendiente");
    if (dataDeudas && dataClientes) {
      // Solo guardamos las deudas cuyo WhatsApp coincida con una clienta real de tu lista actual
      const deudasReales = dataDeudas.filter(deuda => dataClientes.some(c => c.id === deuda.cliente_id || c.whatsapp === deuda.cliente_whatsapp));
      setDeudas(deudasReales);
    }

    setIsLoading(false);
  };

  const modificarCreditos = async (id: string, creditosActuales: number, cambio: number) => {
    if (creditosActuales + cambio < 0) return;
    const { data: nuevosCreditos, error } = await supabase.rpc("ajustar_creditos", { p_cliente_id: id, p_cambio: cambio });
    if (error) {
      Swal.fire("Hubo un error al actualizar los créditos.");
      return;
    }
    setClientes(clientes.map(c => c.id === id ? { ...c, creditos: nuevosCreditos } : c));
  };
// --- INICIO: SISTEMA DE REFERIDOS ---
const premiarReferido = async (whatsappReferente: string, clientaId: string, nombreClienta: string) => {
  const confirmacion = await Swal.fire({
    title: "🚨 PREVENCIÓN DE FRAUDE 🚨",
    text: `¿Estás 100% segura de que ${nombreClienta} ya PAGÓ su primer paquete?\n\nNunca des este premio si solo vino a su clase de prueba gratis.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#f59e0b", // Color ámbar
    cancelButtonColor: "#6b7280",
    confirmButtonText: "Sí, ya pagó. Aprobar Premio.",
    cancelButtonText: "Cancelar"
  });
  
  if (!confirmacion.isConfirmed) return;

  setIsLoading(true);
  try {
    const { data: premio, error } = await supabase.rpc("premiar_referido", {
      p_whatsapp_referente: whatsappReferente, p_cliente_id: clientaId,
    });
    if (error) { Swal.fire("Error", error.message, "error"); setIsLoading(false); return; }
    const referente = { id: premio.referente_id, nombre: premio.referente_nombre };
    const nuevosCreditos = premio.creditos;
    const marcaPremiado = `¡PREMIADO! (${whatsappReferente})`;
    setClientes(clientes.map(c => {
      if (c.id === referente.id) return { ...c, creditos: nuevosCreditos };
      if (c.id === clientaId) return { ...c, referido_por: marcaPremiado };
      return c;
    }));

    Swal.fire("¡Premio Entregado!", `Se le regaló 1 clase a ${referente.nombre} exitosamente.`, "success");
  } catch (error) {
    Swal.fire("Error", "Hubo un error al procesar el premio.", "error");
  } finally {
    setIsLoading(false);
  }
};
// --- FIN: SISTEMA DE REFERIDOS ---
  const crearClase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoNombreClase || !nuevoHorario) {
      Swal.fire("Por favor llena el nombre y horario de la clase.");
      return;
    }

    // Candado anti-duplicados manual
    const yaExiste = clases.some(c => c.dia === diaSeleccionado && c.horario === nuevoHorario);
    if (yaExiste) {
      Swal.fire(`Bloqueo de seguridad: Ya existe una clase a las ${nuevoHorario} para este día.`);
      return;
    }

    setIsCreandoClase(true);
    const { data, error } = await supabase
      .from("clases")
      .insert([{ nombre: nuevoNombreClase, horario: nuevoHorario, dia: diaSeleccionado, cupo_max: nuevoCupo }])
      .select();

    setIsCreandoClase(false);

    if (error) {
      Swal.fire("Error al guardar la clase.");
    } else if (data) {
      setClases([...clases, data[0]]);
      Swal.fire("¡Clase agregada con éxito!");
    }
  };

  const eliminarClase = async (id: string) => {
    const confirmacion = await Swal.fire({
      title: "¿Eliminar clase?",
      text: "Esta acción borrará la clase del calendario.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626", // Rojo
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar"
    });
    
    if (!confirmacion.isConfirmed) return;

    const { error } = await supabase.from("clases").update({ estatus: "cancelada" }).eq("id", id);
    if (error) {
      Swal.fire("Error", "No se pudo eliminar la clase.", "error");
    } else {
      setClases(clases.filter(c => String(c.id) !== String(id)));
      Swal.fire({ title: "Eliminada", text: "La clase desapareció del calendario.", icon: "success", timer: 2000, showConfirmButton: false });
    }
  };

  const marcarAsistencia = async (reserva: any, estatus: string) => {
    const { error } = await supabase.rpc("marcar_asistencia", { p_reserva_id: reserva.id, p_estatus: estatus });
    if (error) { Swal.fire("No se pudo marcar: " + error.message); return; }
    setReservas(reservas.map(r => r.id === reserva.id ? { ...r, estatus } : r));
  };

  const cancelarReserva = async (reserva: any) => {
    const clase = clases.find(c => String(c.id) === String(reserva.clase_id));
    const clienta = clientes.find(c => c.whatsapp === reserva.whatsapp);

    let devuelveCredito = false;

    if (clase) {
      // Calcular horas faltantes para la clase
      const [year, month, day] = clase.dia.split('-');
      const [horaMin, ampm] = clase.horario.split(' ');
      let h = parseInt(horaMin.split(':')[0], 10);
      const m = parseInt(horaMin.split(':')[1], 10);
      if (ampm.toUpperCase() === 'PM' && h !== 12) h += 12;
      if (ampm.toUpperCase() === 'AM' && h === 12) h = 0;
      
      const fechaClase = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), h, m);
      const ahora = new Date();
      const horasFaltantes = (fechaClase.getTime() - ahora.getTime()) / (1000 * 60 * 60);

      // Regla de Oro: Más de 12 horas = Devolución. Menos de 12 horas = Penalización.
      devuelveCredito = horasFaltantes >= 12;
    }

    const confirmacion = await Swal.fire({
      title: devuelveCredito ? "¿Devolver crédito?" : "⚠️ Cancelación Tardía",
      text: devuelveCredito 
        ? `Faltan MÁS de 12 horas. Al cancelar a ${reserva.nombre_cliente}, se le devolverá 1 crédito automáticamente a su cuenta.`
        : `Faltan MENOS de 12 horas. Al cancelar a ${reserva.nombre_cliente}, NO se le devolverá el crédito por política del estudio.`,
      icon: devuelveCredito ? "question" : "warning",
      showCancelButton: true,
      confirmButtonColor: devuelveCredito ? "#059669" : "#dc2626", // Verde si devuelve, rojo si castiga
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Sí, cancelar clase",
      cancelButtonText: "Regresar"
    });

    if (!confirmacion.isConfirmed) return;

    setIsLoading(true);
    try {
      const { error } = await supabase.rpc("cancelar_reserva_admin", { p_reserva_id: reserva.id, p_devolver: devuelveCredito });
      if (error) throw error;
      if (devuelveCredito && clienta) {
        const nuevosCreditos = (clienta.creditos || 0) + 1;
        setClientes(clientes.map(c => c.id === clienta.id ? { ...c, creditos: nuevosCreditos } : c));
      }

      setReservas(reservas.filter(r => r.id !== reserva.id));
      Swal.fire(`Reserva cancelada con éxito.${devuelveCredito ? " El crédito fue devuelto a la clienta." : " (Sin devolución de crédito)"}`);
    } catch (error) {
      console.error("Error al cancelar reserva:", error);
      Swal.fire("Hubo un problema al cancelar la reserva.");
    } finally {
      setIsLoading(false);
    }
  };
  // --- INICIO: CONTROL DE LISTA DE ESPERA ---
  const promoverListaEspera = async (espera: any, claseId: string) => {
    if (!confirm(`¿Estás segura de agendar a ${espera.nombre_cliente} en esta clase?\n\nAl confirmar, se le restará 1 crédito y pasará a ser una reserva oficial.`)) return;

    setIsLoading(true);
    try {
      const clienta = clientes.find(c => c.whatsapp === espera.whatsapp);
      let forzar = false;
      if (clienta && clienta.creditos <= 0) {
        forzar = confirm(`⚠️ ${clienta.nombre} NO tiene créditos. ¿Quieres agendarla de todos modos y que su saldo quede en números rojos?`);
        if (!forzar) { setIsLoading(false); return; }
      }
      const { data: promovida, error } = await supabase.rpc("promover_espera", { p_espera_id: espera.id, p_forzar: forzar });
      if (error) throw error;
      if (promovida?.cliente_id && promovida.creditos !== null && promovida.creditos !== undefined) {
        setClientes(clientes.map(c => c.id === promovida.cliente_id ? { ...c, creditos: promovida.creditos } : c));
      }
      if (promovida) setReservas([{ id: promovida.reserva_id, nombre_cliente: promovida.nombre_cliente, whatsapp: promovida.whatsapp, clase_id: promovida.clase_id }, ...reservas]);
      setListaEspera(listaEspera.filter(e => e.id !== espera.id));

      Swal.fire(`¡Listo! ${espera.nombre_cliente} ha sido agendada con éxito.`);
    } catch (error) {
      console.error("Error al promover:", error);
      Swal.fire("Hubo un error al agendar a la clienta.");
    } finally {
      setIsLoading(false);
    }
  };

  const descartarListaEspera = async (esperaId: string, nombre: string) => {
    if (!confirm(`¿Deseas descartar a ${nombre} de la fila?\nSimplemente desaparecerá de la lista y NO se le cobrará ningún crédito.`)) return;
    
    setIsLoading(true);
    try {
      const { error } = await supabase.from("lista_espera").update({ estatus: "descartada" }).eq("id", esperaId);
      if (error) throw error;
      setListaEspera(listaEspera.filter(e => e.id !== esperaId));
    } catch (error) {
      Swal.fire("Error al limpiar la lista.");
    } finally {
      setIsLoading(false);
    }
  };
  // --- FIN: CONTROL DE LISTA DE ESPERA ---

  // --- INICIO: FUNCIÓN WHATSAPP 1-CLIC ---
  const abrirWhatsApp = (nombre: string, telefono: string, claseNombre: string, horario: string) => {
    // Limpiamos el teléfono de guiones, espacios o símbolos
    const numeroLimpio = telefono.replace(/\D/g, ''); 
    const mensaje = `¡Hola ${nombre}! Se liberó un lugar para la clase de ${claseNombre} a las ${horario}. ¿Deseas que te reservemos la cama?`;
    const url = `https://wa.me/${numeroLimpio}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank');
  };
  // --- FIN: FUNCIÓN WHATSAPP 1-CLIC ---

  // --- INICIO: BOTÓN DE PÁNICO (CANCELAR DÍA COMPLETO) ---
  const ejecutarBotonPanico = async () => {
    const clasesAfectadas = clases.filter(c => c.dia === diaSeleccionado);
    
    if (clasesAfectadas.length === 0) {
      Swal.fire(`No hay clases programadas para el ${diaSeleccionado}.`);
      return;
    }

    const confirmacion = await Swal.fire({
      title: "🚨 BOTÓN DE PÁNICO 🚨",
      text: `¿Estás 100% segura de cancelar TODAS las clases del ${diaSeleccionado}?\n\nEl sistema borrará la agenda del día y devolverá 1 crédito a cada alumna afectada. Esta acción NO se puede deshacer.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626", // Rojo peligro
      cancelButtonColor: "#6b7280", // Gris
      confirmButtonText: "Sí, cancelar TODO el día",
      cancelButtonText: "Abortar"
    });
    
    if (!confirmacion.isConfirmed) return;

    setIsLoading(true);

    try {
      const { error } = await supabase.rpc("boton_panico", { p_dia: diaSeleccionado });
      if (error) throw error;

      // 4. Refrescar datos
      await cargarDatosGenerales();
      Swal.fire(`✅ Pánico resuelto: El día ${diaSeleccionado} ha sido cancelado y los créditos fueron devueltos a las clientas afectadas.`);

    } catch (error) {
      console.error("Error en Botón de Pánico:", error);
      Swal.fire("Hubo un error de conexión al intentar cancelar el día.");
    } finally {
      setIsLoading(false);
    }
  };
  // --- FIN: BOTÓN DE PÁNICO ---
  const obtenerInfoClase = (claseId: string) => {
    const clase = clases.find(c => String(c.id) === String(claseId));
    return clase ? `${clase.nombre} - ${clase.horario}` : "Clase no encontrada";
  };

  const convertirAMinutos = (horario: string) => {
    if (!horario) return 0;
    const partes = horario.trim().split(' ');
    if (partes.length < 2) return 0;
    
    const [horaMin, ampm] = [partes[0], partes[1]];
    const [h, m] = horaMin.split(':');
    
    let hora = parseInt(h, 10);
    let minutos = m ? parseInt(m, 10) : 0; // Evita el error "NaN" si no escriben los minutos
    
    if (isNaN(hora)) hora = 0;
    if (isNaN(minutos)) minutos = 0;
    
    if (ampm.toUpperCase() === 'PM' && hora !== 12) hora += 12;
    if (ampm.toUpperCase() === 'AM' && hora === 12) hora = 0;
    
    return hora * 60 + minutos;
  };

  const clasesDelDia = clases
    .filter(c => c.dia === diaSeleccionado || c.horario?.includes(diaSeleccionado) || c.nombre?.includes(diaSeleccionado))
    .sort((a, b) => convertirAMinutos(a.horario) - convertirAMinutos(b.horario));

  const contarReservasClase = (claseId: string) => reservas.filter(r => String(r.clase_id) === String(claseId)).length;

  const HORARIOS_FIJOS = [
    { diaNum: 1, nombre: "Pilates Reformer", horario: "07:00 AM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "08:00 AM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "11:00 AM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "05:00 PM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "06:00 PM" }, { diaNum: 1, nombre: "Pilates Reformer", horario: "07:00 PM" },
    { diaNum: 2, nombre: "Pilates Reformer", horario: "07:00 AM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "08:00 AM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "11:00 AM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "05:00 PM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "06:00 PM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "07:00 PM" }, { diaNum: 2, nombre: "Pilates Reformer", horario: "08:00 PM" },
    { diaNum: 3, nombre: "Pilates Reformer", horario: "07:00 AM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "08:00 AM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "11:00 AM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "05:00 PM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "06:00 PM" }, { diaNum: 3, nombre: "Pilates Reformer", horario: "07:00 PM" },
    { diaNum: 4, nombre: "Pilates Reformer", horario: "07:00 AM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "08:00 AM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "11:00 AM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "05:00 PM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "06:00 PM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "07:00 PM" }, { diaNum: 4, nombre: "Pilates Reformer", horario: "08:00 PM" },
    { diaNum: 5, nombre: "Pilates Reformer", horario: "07:00 AM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "08:00 AM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "11:00 AM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "05:00 PM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "06:00 PM" }, { diaNum: 5, nombre: "Pilates Reformer", horario: "07:00 PM" },
    { diaNum: 6, nombre: "Pilates Reformer", horario: "09:00 AM" }, { diaNum: 6, nombre: "Pilates Reformer", horario: "10:00 AM" }, { diaNum: 6, nombre: "Pilates Reformer", horario: "11:00 AM" },
  ];

  const generarHorariosFijosSemana = async () => {
    setIsLoading(true);
    let clasesCreadas = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const fechaIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const diaSemanaNum = d.getDay();

      const plantillaParaHoy = HORARIOS_FIJOS.filter(h => h.diaNum === diaSemanaNum);

      for (const item of plantillaParaHoy) {
        const yaExiste = clases.some(c => c.dia === fechaIso && c.horario === item.horario);
        if (!yaExiste) {
          const { data, error } = await supabase.from("clases").insert([{ nombre: item.nombre, horario: item.horario, dia: fechaIso, cupo_max: 6 }]).select();
          if (!error && data) clasesCreadas++;
        }
      }
    }
    await cargarDatosGenerales();
    setIsLoading(false);
    if (clasesCreadas > 0) Swal.fire(`¡Éxito! Se generaron ${clasesCreadas} clases fijas automáticamente.`);
    else Swal.fire("Todos los horarios fijos ya estaban cargados. No se duplicó nada.");
  };
 const descargarCorteCaja = async () => {
    setIsLoading(true);
    try {
      // 🛡️ Mismo escudo matemático de Monterrey para el Excel
      const fechaOficial = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }));
      const year = fechaOficial.getFullYear();
      const month = fechaOficial.getMonth() + 1; 
      
      const mesActualStr = String(month).padStart(2, '0');
      const nextYear = month === 12 ? year + 1 : year;
      const nextMonthStr = String(month === 12 ? 1 : month + 1).padStart(2, '0');

      const inicioMes = `${year}-${mesActualStr}-01T00:00:00`;
      const finMes = `${nextYear}-${nextMonthStr}-01T00:00:00`;
      const mesActual = `${year}-${mesActualStr}`;
      
      const { data: transacciones } = await supabase
        .from("transacciones")
        .select("*")
        .gte("fecha_pago", inicioMes) // Cambiado a fecha_pago y gte
        .lt("fecha_pago", finMes)     // Cambiado a fecha_pago y lt
        .order('fecha_pago', { ascending: true }); // Cambiado a fecha_pago

      if (!transacciones || transacciones.length === 0) {
        Swal.fire("Sin datos", "No hay ventas registradas este mes.", "info");
        return;
      }


      let csvContent = "data:text/csv;charset=utf-8,%EF%BB%BF"; 
      csvContent += "Fecha,Clienta,Paquete,Monto Pagado,Metodo de Pago,Estatus\n";

     transacciones.forEach(tx => {
        const fecha = new Date(tx.fecha_pago).toLocaleDateString('es-MX'); 
        // 👇 AGREGAR ESTO: La línea que construye las columnas del Excel
        const fila = `"${fecha}","${tx.cliente_nombre}","${tx.paquete_comprado}",${tx.monto_mxn},"${tx.metodo_pago}","${tx.estatus_pago}"`;
        csvContent += fila + "\n";
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Corte_ControlBalance_${mesActual}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      Swal.fire("Error", "No se pudo generar el archivo Excel.", "error");
    } finally {
      setIsLoading(false);
    }
  };
  // --- FIN: FUNCIÓN EXPORTAR A EXCEL ---
// --- INICIO: LÓGICA DE BUSCADORES Y LIMPIEZA VISUAL ---
  // 1. Filtrar Clientas por nombre, WhatsApp y Filtro de 0 Créditos
  const clientesFiltrados = clientes.filter(c => {
    const coincideBusqueda = (c.nombre || "").toLowerCase().includes(busquedaCliente.toLowerCase()) || 
                             (c.whatsapp || "").includes(busquedaCliente);
    
    // Si el filtro está activo, solo mostramos las que tienen 0 créditos
    const creditosActuales = c.creditos || 0;
    const coincideFiltro = filtroCeroCreditos ? creditosActuales <= 0 : true;
    
    return coincideBusqueda && coincideFiltro;
  });

  // 2. Limpieza y Búsqueda en Reservas
  const diasValidos = diasCalendario.map(d => d.id); // Solo los 7 días actuales
  const reservasActivasFiltradas = reservas.filter(r => {
    // Busca por nombre o número
    const coincideBusqueda = (r.nombre_cliente || "").toLowerCase().includes(busquedaReserva.toLowerCase()) || (r.whatsapp || "").includes(busquedaReserva);
    // Identifica la clase a la que pertenece
    const clase = clases.find(c => String(c.id) === String(r.clase_id));
    // Si la clase ya pasó (su fecha no está en los 7 días), la oculta visualmente
    const esClaseFutura = clase && diasValidos.includes(clase.dia);
    return coincideBusqueda && esClaseFutura;
  });
  // 👇 AGREGAR ESTO: Escáner Inteligente de Lista de Espera 👇
  const alertasListaEspera = clases.map(clase => {
    // Solo revisar clases futuras
    if (!diasValidos.includes(clase.dia)) return null;

    const ocupadas = reservas.filter(r => String(r.clase_id) === String(clase.id) && r.estatus === "confirmada").length;
    const maxCamas = clase.cupo_max || 6;
    const disponibles = maxCamas - ocupadas;
    const enEspera = listaEspera.filter(e => String(e.clase_id) === String(clase.id));

    // Si hay camas vacías Y hay gente esperando, disparamos la alerta
    if (disponibles > 0 && enEspera.length > 0) {
      return { clase, disponibles, enEspera };
    }
    return null;
  }).filter(Boolean);
  // 👆 FIN DEL ESCÁNER 👆
  
  // --- FIN: LÓGICA DE BUSCADORES ---
  // --- INICIO: CÁLCULOS GERENCIALES EN TIEMPO REAL ---
  // A. Tasa de Ocupación (Próximos 7 días)
  const clasesFuturas = clases.filter(c => diasValidos.includes(c.dia));
  const capacidadTotal = clasesFuturas.reduce((acc, c) => acc + (c.cupo_max || 6), 0);
  const camasOcupadas = reservasActivasFiltradas.length;
  const tasaOcupacion = capacidadTotal > 0 ? Math.round((camasOcupadas / capacidadTotal) * 100) : 0;

  // B. Oportunidades de Renovación (Créditos por expirar en 7 días)
  const hoyDateObj = new Date();
  const en7DiasObj = new Date();
  en7DiasObj.setDate(hoyDateObj.getDate() + 7);

  const clientasPorExpirar = clientes.filter(c => {
    if ((c.creditos || 0) <= 0 || !c.fecha_expiracion) return false;
    const [year, month, day] = c.fecha_expiracion.split('-');
    const fechaExp = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    return fechaExp >= hoyDateObj && fechaExp <= en7DiasObj;
  }).length;
  // --- FIN: CÁLCULOS GERENCIALES EN TIEMPO REAL ---
  if (isLoading) return <div className="min-h-screen flex items-center justify-center bg-background text-foreground tracking-widest uppercase text-xs">Cargando panel operativo...</div>;

  return (
    <main className="min-h-screen bg-background text-foreground p-6 md:p-12">
      <div className="max-w-[1200px] mx-auto">
        
        <header className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            {/* --- INICIO: BOTONES DE NAVEGACIÓN --- */}
            <div className="flex gap-3 mb-4">
              <button 
                onClick={() => router.push("/")} 
                className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors cursor-pointer flex items-center gap-1.5 bg-secondary/30 hover:bg-secondary/80 px-4 py-2 rounded-full shadow-sm"
              >
                <ArrowLeft size={14} strokeWidth={2} /> Volver al inicio
              </button>
              <button 
                onClick={cerrarSesion} 
                className="text-[10px] font-bold uppercase tracking-widest text-red-500 hover:text-red-700 transition-colors cursor-pointer flex items-center border border-red-500/30 hover:bg-red-500/10 px-4 py-2 rounded-full shadow-sm"
              >
                Cerrar Sesión
              </button>
            </div>
            {/* --- FIN: BOTONES DE NAVEGACIÓN --- */}
            
            <span className="font-serif text-3xl tracking-tight block">Panel de Administración</span>
            <p className="text-muted-foreground font-light text-sm mt-2">Control total del estudio Control Balance</p>
          </div>
        </header>
        {/* 👇 AGREGAR ESTO: BANNER DEL ASISTENTE VIRTUAL 👇 */}
        {alertasListaEspera.length > 0 && (
          <div className="mb-8 bg-amber-50 border-l-4 border-amber-500 p-5 rounded-r-xl shadow-md animate-in fade-in slide-in-from-top-4">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="text-amber-600 animate-pulse" size={20} />
              <h3 className="font-bold text-amber-800 uppercase tracking-widest text-sm">Oportunidad de Recuperación de Espacios</h3>
            </div>
            <div className="space-y-3">
              {alertasListaEspera.map((alerta: any, idx) => {
                const primerLugar = alerta.enEspera[0];
                return (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-lg border border-amber-200 shadow-sm">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Se liberó <span className="font-bold text-amber-600">{alerta.disponibles} cama(s)</span> en <b>{alerta.clase.nombre}</b> ({alerta.clase.horario}, {alerta.clase.dia})
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">El lugar #1 de la fila es <b>{primerLugar.nombre_cliente}</b>.</p>
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                      <button 
                        onClick={() => abrirWhatsApp(primerLugar.nombre_cliente, primerLugar.whatsapp, alerta.clase.nombre, alerta.clase.horario)}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-1.5 bg-[#25D366] text-white px-4 py-2 rounded text-[10px] font-bold uppercase tracking-wider hover:bg-[#1ebd5a] transition-colors shadow-sm"
                      >
                        <MessageCircle size={14}/> Avisarle
                      </button>
                      <button 
                        onClick={() => promoverListaEspera(primerLugar, alerta.clase.id)}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-1.5 bg-amber-500 text-white px-4 py-2 rounded text-[10px] font-bold uppercase tracking-wider hover:bg-amber-600 transition-colors shadow-sm"
                      >
                        <Check size={14}/> Agendarla
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {/* 👆 FIN: BANNER DEL ASISTENTE VIRTUAL 👆 */}
        {/* --- INICIO: PANEL ESTRATÉGICO GERENCIAL (SCORECARDS) --- */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
          
          {/* 1. Ingresos del Mes */}
          <div className="bg-card border border-border p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1 col-span-2">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 shadow-inner">
                <DollarSign size={20} strokeWidth={2} />
              </div>
              <span className="bg-emerald-50 text-emerald-600 text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded-full border border-emerald-100">Este mes</span>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Ingresos (Pagados)</p>
              <p className="text-2xl md:text-3xl font-sans font-light tracking-tight text-foreground">${estadisticas.ingresosMes.toLocaleString('es-MX')}</p>
            </div>
          </div>

          {/* 2. Tasa de Ocupación */}
          <div className="bg-card border border-border p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1 col-span-2 md:col-span-1 lg:col-span-2">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-600 shadow-inner">
                <Users size={20} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Ocupación (7 días)</p>
              <div className="flex items-end gap-2 mb-1.5">
                <p className="text-2xl md:text-3xl font-sans font-light tracking-tight text-foreground">{tasaOcupacion}%</p>
                <span className="text-xs text-muted-foreground mb-1">({camasOcupadas}/{capacidadTotal})</span>
              </div>
              <div className="w-full bg-secondary rounded-full h-1.5">
                <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${Math.min(tasaOcupacion, 100)}%` }}></div>
              </div>
            </div>
          </div>

          {/* 3. Paquete Estrella */}
          <div className="bg-card border border-border p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center text-purple-600 shadow-inner">
                <Star size={20} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Top Ventas</p>
              <p className="text-sm font-bold text-foreground leading-tight">{estadisticas.paqueteEstrella}</p>
            </div>
          </div>

          {/* 4. Oportunidades (Por Expirar) */}
          <div className="bg-card border border-border p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-600 shadow-inner">
                <Clock size={20} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Por Expirar</p>
              <p className="text-2xl font-sans font-light tracking-tight text-foreground">{clientasPorExpirar} <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">atletas</span></p>
            </div>
          </div>

          {/* 5. Fricción Financiera (Deudas) */}
          <div className="bg-card border border-border p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-red-600 shadow-inner">
                <AlertTriangle size={20} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Adeudos</p>
              <p className="text-2xl font-sans font-light tracking-tight text-red-600 font-bold">{deudas.length} <span className="text-[10px] uppercase tracking-widest text-red-400 font-bold">pendientes</span></p>
            </div>
          </div>

          {/* 6. Cumpleaños */}
          <div onClick={() => setIsCumpleañosModalOpen(true)} className="bg-card border border-pink-100 hover:border-pink-300 p-4 md:p-5 rounded-2xl shadow-sm flex flex-col justify-between transition-transform hover:-translate-y-1 cursor-pointer">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-full bg-pink-500/10 flex items-center justify-center text-pink-500 shadow-inner">
                <Gift size={20} strokeWidth={2} />
              </div>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-pink-600 font-bold mb-1">Cumpleaños</p>
              <p className="text-2xl font-sans font-light tracking-tight text-foreground">{cumpleañerasMes.length} <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">este mes</span></p>
            </div>
          </div>

        </div>
        {/* --- FIN: PANEL ESTRATÉGICO GERENCIAL --- */}

        {/* TABS */}
        <div className="flex border-b border-border mb-8 overflow-x-auto">
          <button onClick={() => setActiveTab("hoy")} className={`px-6 py-4 text-sm uppercase tracking-widest font-bold transition-colors whitespace-nowrap cursor-pointer ${activeTab === "hoy" ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Hoy
          </button>
          <button onClick={() => setActiveTab("clientas")} className={`px-6 py-4 text-sm uppercase tracking-widest font-medium transition-colors whitespace-nowrap cursor-pointer ${activeTab === "clientas" ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Clientas y Créditos
          </button>
          <button onClick={() => setActiveTab("reservas")} className={`px-6 py-4 text-sm uppercase tracking-widest font-medium transition-colors whitespace-nowrap cursor-pointer ${activeTab === "reservas" ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Recepción (Reservas)
          </button>
          <button onClick={() => setActiveTab("horarios")} className={`px-6 py-4 text-sm uppercase tracking-widest font-medium transition-colors whitespace-nowrap cursor-pointer ${activeTab === "horarios" ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Gestor de Horarios
          </button>
          <button onClick={() => setActiveTab("finanzas")} className={`px-6 py-4 text-sm uppercase tracking-widest font-medium transition-colors whitespace-nowrap cursor-pointer ${activeTab === "finanzas" ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            Finanzas 
            
          </button>
        </div>


       {activeTab === "hoy" && (() => {
          const hoyIso = diasCalendario[0]?.id;
          const clasesHoy = clases.filter(c => c.dia === hoyIso)
            .sort((a,b) => new Date(`2000/01/01 ${a.horario}`).getTime() - new Date(`2000/01/01 ${b.horario}`).getTime());
          const reservasHoy = reservas.filter(r => clasesHoy.some(c => String(c.id) === String(r.clase_id)));
          const vencenPronto = clientes.filter(c => c.fecha_expiracion && c.fecha_expiracion >= hoyIso && c.fecha_expiracion <= diasCalendario[6]?.id && (c.creditos || 0) > 0);
          const fantasmas = clientes.filter(c => (c.creditos || 0) > 0 && reservas.filter(r => r.user_id === c.id && r.estatus === "no_llego").length >= 2);
          const resumenTexto = `Resumen Control Balance ${hoyIso}\nClases hoy: ${clasesHoy.length} · Reservas: ${reservasHoy.filter(r=>r.estatus==="confirmada").length} · Asistieron: ${reservasHoy.filter(r=>r.estatus==="asistio").length} · No llegaron: ${reservasHoy.filter(r=>r.estatus==="no_llego").length}\nCorte hoy: $${(corteHoy?.total_pagado || 0).toLocaleString("es-MX")} · Pendiente: $${(corteHoy?.pendiente || 0).toLocaleString("es-MX")}\nLista de espera: ${listaEspera.length} · Deudas: ${deudas.length}`;
          return (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="grid md:grid-cols-4 gap-4">
              <div className="bg-card p-6 rounded-lg border border-border text-center"><p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Clases hoy</p><span className="text-4xl font-light">{clasesHoy.length}</span></div>
              <div className="bg-card p-6 rounded-lg border border-border text-center"><p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Reservas hoy</p><span className="text-4xl font-light">{reservasHoy.filter(r=>r.estatus==="confirmada").length}</span></div>
              <div className="bg-card p-6 rounded-lg border border-border text-center"><p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Corte hoy</p><span className="text-4xl font-light">${(corteHoy?.total_pagado || 0).toLocaleString("es-MX")}</span></div>
              <div className="bg-card p-6 rounded-lg border border-border text-center"><p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">En espera</p><span className="text-4xl font-light">{listaEspera.length}</span></div>
            </div>
            <a href={`https://wa.me/528124697382?text=${encodeURIComponent(resumenTexto)}`} target="_blank" rel="noopener noreferrer" className="inline-block bg-emerald-600 text-white px-6 py-3 rounded-md text-xs font-bold uppercase tracking-widest">Enviar resumen por WhatsApp</a>
            <div className="bg-card rounded-lg border border-border p-6">
              <h3 className="font-serif text-xl mb-4">Clases de hoy</h3>
              {clasesHoy.length === 0 && <p className="text-sm text-muted-foreground">Sin clases hoy.</p>}
              <div className="space-y-3">
                {clasesHoy.map(c => {
                  const rs = reservasHoy.filter(r => String(r.clase_id) === String(c.id));
                  return <div key={c.id} className="flex flex-wrap items-center gap-3 border-b border-border/50 pb-3">
                    <span className="font-serif font-bold w-24">{c.horario}</span>
                    <span className="text-xs uppercase tracking-wider text-muted-foreground">{rs.filter(r=>r.estatus==="confirmada").length}/{c.cupo_max || 6} camas</span>
                    <span className="text-sm">{rs.map(r => `${r.nombre_cliente}${r.estatus==="asistio" ? " ✓" : r.estatus==="no_llego" ? " (no llegó)" : ""}`).join(", ") || "Sin reservas"}</span>
                  </div>;
                })}
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-5"><h4 className="font-bold text-sm mb-2">Vencen en 7 días ({vencenPronto.length})</h4><p className="text-sm text-muted-foreground">{vencenPronto.map(c=>`${c.nombre} (${c.creditos} créditos, vence ${c.fecha_expiracion})`).join(" · ") || "Nadie por vencer."}</p></div>
              <div className="bg-red-50 border border-red-200 rounded-lg p-5"><h4 className="font-bold text-sm mb-2">Deudas pendientes ({deudas.length})</h4><p className="text-sm text-muted-foreground">{deudas.map(d=>`${d.cliente_nombre}: $${Number(d.monto_mxn).toLocaleString("es-MX")}`).join(" · ") || "Sin deudas."}</p></div>
              <div className="bg-secondary/40 border border-border rounded-lg p-5"><h4 className="font-bold text-sm mb-2">Fantasmas: 2+ no-shows ({fantasmas.length})</h4><p className="text-sm text-muted-foreground">{fantasmas.map(c=>c.nombre).join(" · ") || "Nadie con 2 o más faltas."}</p></div>
            </div>
          </div>);
       })()}

       {/* PESTAÑA 1 (CLIENTAS) */}
       {activeTab === "clientas" && (
          <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden animate-in fade-in duration-300">
            {/* BUSCADOR DE CLIENTAS Y FILTRO DE COBRANZA */}
            <div className="p-4 border-b border-border bg-secondary/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center w-full">
                <Search className="mr-3 text-muted-foreground" size={20} />
                <input 
                  type="text" 
                  placeholder="Buscar por nombre o número..." 
                  value={busquedaCliente}
                  onChange={(e) => setBusquedaCliente(e.target.value)}
                  className="w-full bg-transparent border-none focus:outline-none text-foreground text-sm font-medium"
                />
              </div>
              <div className="flex gap-2 w-full sm:w-auto">

                <button 
                  onClick={() => setFiltroCeroCreditos(!filtroCeroCreditos)}
                  className={`whitespace-nowrap px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors shadow-sm cursor-pointer border ${filtroCeroCreditos ? 'bg-red-100 text-red-700 border-red-200' : 'bg-card text-muted-foreground border-border hover:bg-secondary/50'}`}
                >
                  {filtroCeroCreditos ? <span className="flex items-center gap-1.5"><AlertTriangle size={14}/> 0 Créditos</span> : <span className="flex items-center gap-1.5"><AlertTriangle size={14}/> 0 Créditos</span>}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto w-full pb-4">
              <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="border-b border-border bg-secondary/30 text-xs uppercase tracking-widest text-muted-foreground">
                  <th className="p-5 font-medium">Nombre de la Clienta</th>
                  <th className="p-5 font-medium text-center">Créditos</th>
                  <th className="p-5 font-medium text-right">Ajustar</th>
                </tr>
              </thead>
              <tbody>
                {clientesFiltrados.map((cliente) => {
                  // --- INICIO: LÓGICA DE DETECCIÓN AISLADA ---
                  const totalReservasHistoricas = reservas.filter(r => r.whatsapp === cliente.whatsapp).length;
                  const esTotalmenteNueva = (cliente.creditos || 0) === 0 && totalReservasHistoricas === 0;
              
                // 👇 AGREGAR ESTO: Detector de Caducidad (7 días) 👇
                let expiraPronto = false;
                let diasFaltantes = 0;
                if ((cliente.creditos || 0) > 0 && cliente.fecha_expiracion) {
                  const hoy = new Date();
                  const [y, m, d] = cliente.fecha_expiracion.split('-');
                  const fechaExp = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
                  const diffTime = fechaExp.getTime() - hoy.getTime();
                  diasFaltantes = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                  if (diasFaltantes >= 0 && diasFaltantes <= 7) expiraPronto = true;
                }
                // 👆 FIN DEL AGREGADO 👆
                // --- FIN: LÓGICA ---

                return (
                <tr key={cliente.id} className="border-b border-border last:border-0 hover:bg-secondary/10 transition-colors">
                  <td className="p-5">
                    <p className="font-medium text-lg">{cliente.nombre || "Sin nombre"}</p>
                    <p className="text-xs text-muted-foreground mt-1 tracking-wider">{cliente.whatsapp || "Registrada por email"}</p>
                    
                    {/* ETIQUETA VISUAL DE CLASE DE PRUEBA */}
                    {esTotalmenteNueva && (
                      <span className="inline-block mt-2 bg-emerald-100 text-emerald-800 text-[10px] uppercase tracking-widest font-bold px-2.5 py-1 rounded border border-emerald-200 shadow-sm">
                        <span className="flex items-center gap-1.5"><UserPlus size={12}/> Nueva: Dar Prueba</span>
                      </span>
                    )}
                    {/* 👇 AGREGAR ESTO: AVISO DE EXPIRACIÓN TEMPRANA 👇 */}
                    {expiraPronto && (
                      <div className="mt-3 flex flex-col gap-1.5 items-start">
                        <span className="inline-block bg-amber-100 text-amber-800 text-[10px] uppercase tracking-widest font-bold px-2.5 py-1 rounded border border-amber-200 shadow-sm">
                          <span className="flex items-center gap-1.5"><Clock size={12}/> Vence en {diasFaltantes} días</span>
                        </span>
                        <a 
                          href={`https://wa.me/${(cliente.whatsapp || "").replace(/\D/g, '')}?text=${encodeURIComponent(`¡Hola ${cliente.nombre.split(' ')[0]}! 🌟 Te escribo de Control Balance para recordarte amablemente que tus clases actuales vencen en ${diasFaltantes} días. ¡Aprovecha para agendarte esta semanita antes de que expiren! Un abrazo.`)}`} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded text-[10px] uppercase tracking-widest font-bold hover:bg-amber-100 transition-colors shadow-sm cursor-pointer"
                        >
                          <MessageCircle size={12}/> Recordatorio x WA
                        </a>
                      </div>
                    )}
                    {/* 👆 FIN DEL AGREGADO 👆 */}
                    {/* --- INICIO: ASISTENTE DE RENOVACIÓN DE PAQUETES --- */}
                    {(() => {
                      // Si tiene 0 créditos y NO es nueva (es decir, ya ha venido antes)
                      if ((cliente.creditos || 0) <= 0 && totalReservasHistoricas > 0) {
                        const mensajeRenovacion = `¡Hola ${cliente.nombre.split(' ')[0]}! 🌟 Te escribo de Control Balance. Notamos que se han terminado tus clases. ¿Te gustaría que te apoyemos renovando tu paquete para que no pierdas el ritmo esta semana?`;
                        const linkRenovacionWA = `https://wa.me/${(cliente.whatsapp || "").replace(/\D/g, '')}?text=${encodeURIComponent(mensajeRenovacion)}`;
                        
                        return (
                          <div className="mt-2">
                            <a href={linkRenovacionWA} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-600 border border-blue-200 px-2.5 py-1 rounded text-[10px] uppercase tracking-widest font-bold hover:bg-blue-100 transition-colors shadow-sm cursor-pointer">
                              <MessageCircle size={12}/> Recordatorio de Renovación
                            </a>
                          </div>
                        );
                      }
                      return null;
                    })()}
                    {/* --- FIN: ASISTENTE DE RENOVACIÓN --- */}

                    {/* --- INICIO: CONTROL DE DEUDORAS --- */}
                    {(() => {
                      const deuda = deudas.find(d => d.cliente_whatsapp === cliente.whatsapp);
                      if (!deuda) return null;
                      
                      const mensajeCobro = `¡Hola ${cliente.nombre}! Te escribo de Control Balance para recordarte amablemente que tienes un pago pendiente de $${deuda.monto_mxn} por tu ${deuda.paquete_comprado}. Cuando te sea posible, ¿me apoyarías con el comprobante? ¡Mil gracias!`;
                      const linkWA = `https://wa.me/${(cliente.whatsapp || "").replace(/\D/g, '')}?text=${encodeURIComponent(mensajeCobro)}`;

                      return (
                        <div className="mt-3 flex flex-col items-start gap-2 bg-red-50 p-2.5 rounded border border-red-200 shadow-sm">
                          <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-red-700">
                            <AlertTriangle size={12}/> ADEUDO: ${deuda.monto_mxn} ({deuda.paquete_comprado})
                          </span>
                          <div className="flex gap-2">
                            <a href={linkWA} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 bg-[#25D366] text-white px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider hover:bg-[#1ebd5a] transition-colors shadow-sm cursor-pointer">
                              <MessageCircle size={12}/> Cobrar x WA
                            </a>
                            <button onClick={() => saldarDeuda(deuda.id, cliente.nombre)} className="flex items-center gap-1.5 bg-white text-red-600 border border-red-200 px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider hover:bg-red-50 transition-colors shadow-sm cursor-pointer">
                              <Check size={12}/> Marcar Pagado
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                    {/* --- FIN: CONTROL DE DEUDORAS --- */}
                    
                    {/* --- FIN AVISO --- */}

                  </td>
                  <td className="p-5 text-center"><span className="text-3xl font-sans font-light tracking-tight text-primary">{cliente.creditos || 0}</span></td>
                    <td className="p-5 text-right">
                    <div className="flex justify-end items-center gap-2">
                        <button 
                          onClick={() => { setClienteVenta(cliente); setIsVentaModalOpen(true); }}
                          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-md text-[10px] font-bold uppercase tracking-widest transition-colors shadow-sm cursor-pointer whitespace-nowrap"
                        >
                          <CreditCard size={14}/> Vender
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              
              {clientesFiltrados.length === 0 && (
                <tr><td colSpan={3} className="p-10 text-center text-muted-foreground">No se encontraron clientas con esa búsqueda.</td></tr>
              )}
            </tbody>
            </table>
            </div>
          </div>
        )}

        {/* PESTAÑA 2 (RESERVAS) */}
        {activeTab === "reservas" && (
          <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden animate-in fade-in duration-300">
            {/* BUSCADOR DE RESERVAS */}
            <div className="p-4 border-b border-border bg-secondary/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center w-full">
                <Search className="mr-3 text-muted-foreground" size={20} />
                <input 
                  type="text" 
                  placeholder="Buscar reserva por alumna..." 
                  value={busquedaReserva}
                  onChange={(e) => setBusquedaReserva(e.target.value)}
                  className="w-full bg-transparent border-none focus:outline-none text-foreground text-sm font-medium"
                />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-primary font-bold whitespace-nowrap bg-primary/10 px-3 py-1.5 rounded-full">
                Ocultando Historial Pasado
              </span>
            </div>

            <div className="overflow-x-auto w-full pb-4">
              <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-border bg-secondary/30 text-xs uppercase tracking-widest text-muted-foreground">
                  <th className="p-5 font-medium">Alumna</th>
                  <th className="p-5 font-medium">Clase Reservada</th>
                  <th className="p-5 font-medium text-right">Fecha de Registro</th>
                  <th className="p-5 font-medium text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservasActivasFiltradas.map((reserva) => (
                  <tr key={reserva.id} className="border-b border-border last:border-0 hover:bg-secondary/10 transition-colors">
                    <td className="p-5">
                      <p className="font-medium text-lg">{reserva.nombre_cliente}</p>
                      <p className="text-xs text-muted-foreground mt-1 tracking-wider">WA: {reserva.whatsapp}</p>
                    </td>
                    <td className="p-5">
                      {(() => {
                        const claseAsignada = clases.find(c => String(c.id) === String(reserva.clase_id));
                        
                        // Formateador seguro de fecha (Evita saltos de zona horaria)
                        let fechaFormateada = "Día pendiente";
                        if (claseAsignada?.dia) {
                          const [year, month, day] = claseAsignada.dia.split('-');
                          const fechaObj = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
                          fechaFormateada = fechaObj.toLocaleDateString('es-MX', { 
                            weekday: 'long', 
                            day: '2-digit', 
                            month: '2-digit', 
                            year: 'numeric' 
                          });
                        }
                        
                        return (
                          <div className="flex flex-col gap-1.5">
                            <span className="font-serif font-bold text-slate-800 text-sm md:text-base">
                              {claseAsignada?.nombre || "Clase Eliminada/No encontrada"}
                            </span>
                            
                            <div className="flex flex-wrap items-center gap-2 text-[10px] md:text-xs">
                              <span className="flex items-center gap-1.5 bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-medium border border-amber-200 shadow-sm capitalize">
                                <Calendar size={12}/> {fechaFormateada}
                              </span>
                              <span className="flex items-center gap-1.5 bg-primary/10 text-primary px-2 py-0.5 rounded font-medium border border-primary/20 shadow-sm">
                                <Clock size={12}/> {claseAsignada?.horario || "Horario pendiente"}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-5 text-right text-sm text-muted-foreground font-light">
                      {new Date(reserva.fecha_reserva).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="p-5 text-center">
                      <div className="flex flex-wrap gap-1.5 justify-center">
                        {reserva.estatus === "asistio" && <span className="text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700 px-2 py-1.5 rounded">Asistió ✓</span>}
                        {reserva.estatus === "no_llego" && <span className="text-[10px] font-bold uppercase bg-red-100 text-red-600 px-2 py-1.5 rounded">No llegó</span>}
                        {reserva.estatus === "confirmada" && (<>
                          <button onClick={() => marcarAsistencia(reserva, "asistio")} className="text-xs text-emerald-700 px-3 py-1.5 border border-emerald-200 rounded cursor-pointer">Asistió</button>
                          <button onClick={() => marcarAsistencia(reserva, "no_llego")} className="text-xs text-amber-700 px-3 py-1.5 border border-amber-200 rounded cursor-pointer">No llegó</button>
                          <button onClick={() => cancelarReserva(reserva)} className="text-xs text-red-500 hover:text-red-700 hover:underline px-3 py-1.5 border border-red-200/60 rounded transition-colors cursor-pointer">Cancelar</button>
                        </>)}
                      </div>
                    </td>
                  </tr>
                ))}
                {reservasActivasFiltradas.length === 0 && (
                  <tr><td colSpan={4} className="p-10 text-center text-muted-foreground">No hay reservas activas en los próximos días o para esta búsqueda.</td></tr>
                )}
              </tbody>
            </table>
            </div>
          </div>
        )}

        {/* PESTAÑA 3 (HORARIOS) */}
        {activeTab === "horarios" && (
          <div className="space-y-8">
            <div className="flex gap-2 overflow-x-auto pb-2 border-b border-border">
              {diasCalendario.map((dia) => (
                <button key={dia.id} onClick={() => setDiaSeleccionado(dia.id)} className={`min-w-[75px] p-3 rounded-lg text-center transition-all cursor-pointer ${diaSeleccionado === dia.id ? "bg-primary text-primary-foreground shadow-md" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
                  <span className="block text-[10px] uppercase tracking-widest">{dia.nombre}</span>
                  {/* Actualizamos la fuente del número del día */}
                  <span className="block font-sans font-light tracking-tight text-2xl mt-1">{dia.numero}</span>
                </button>
              ))}
            </div>

            <div className="bg-secondary/30 p-4 rounded-lg border border-border mb-6 mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="font-medium text-sm text-foreground">¿Generar agenda semanal automática?</h4>
                <p className="text-xs text-muted-foreground mt-0.5">Carga las clases fijas de Liliana para los próximos 7 días con un solo clic.</p>
              </div>
              <button type="button" onClick={generarHorariosFijosSemana} className="flex items-center gap-1.5 bg-primary text-primary-foreground px-5 py-2.5 rounded text-xs font-medium uppercase tracking-widest hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap">
                <Zap size={14}/> Cargar Horarios Fijos
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-8 items-start">
              <div className="bg-card p-6 rounded-lg border border-border shadow-sm md:col-span-1">
                <h3 className="font-serif text-xl mb-4 text-foreground">Agregar Clase para el {diaSeleccionado}</h3>
                <form onSubmit={crearClase} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Nombre / Nivel</label>
                    <input type="text" value={nuevoNombreClase} onChange={(e) => setNuevoNombreClase(e.target.value)} className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary text-sm" placeholder="Ej. Pilates Reformer Básico" />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Horario</label>
                    <input type="text" value={nuevoHorario} onChange={(e) => setNuevoHorario(e.target.value)} className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary text-sm" placeholder="Ej. 08:00 AM" />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Capacidad Máxima (Camas)</label>
                    <input type="number" value={nuevoCupo} onChange={(e) => setNuevoCupo(parseInt(e.target.value) || 6)} className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary text-sm font-bold text-primary" />
                  </div>
                  <button type="submit" disabled={isCreandoClase} className="mt-2 bg-primary text-primary-foreground py-3 text-xs uppercase tracking-widest font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50">
                    {isCreandoClase ? "Guardando..." : `+ Añadir a ${diaSeleccionado}`}
                  </button>
                </form>
              </div>

              <div className="md:col-span-2 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border pb-4">
                  <h3 className="font-serif text-2xl text-foreground">Clases programadas para el <span className="text-primary italic">{diaSeleccionado}</span></h3>
                  
                  {/* --- BOTÓN DE PÁNICO VISUAL --- */}
                  <button 
                    type="button"
                    onClick={ejecutarBotonPanico}
                    className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded text-xs font-bold uppercase tracking-widest transition-colors shadow-md cursor-pointer"
                  >
                    <ShieldAlert size={14}/> Cancelar Todo el Día
                  </button>
                </div>
                {clasesDelDia.length === 0 ? (
                  <div className="bg-card p-10 text-center rounded-lg border border-border text-muted-foreground font-light">
                    No hay clases registradas para esta fecha.
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {clasesDelDia.map((clase) => {
                      const ocupadas = contarReservasClase(clase.id);
                      const maxCamas = clase.cupo_max || 6;
                      const disponibles = maxCamas - ocupadas;
                      const reservasDeEstaClase = reservas.filter(r => String(r.clase_id) === String(clase.id));

                      return (
                        <div key={clase.id} className="bg-card p-6 rounded-lg border border-border shadow-sm flex flex-col gap-4">
                          {/* Modificado para celular: apila los elementos (flex-col) y en PC los separa (sm:flex-row) */}
                          <div className="flex flex-col sm:flex-row sm:justify-between items-start gap-5">
                            <div className="w-full">
                              <h4 className="font-serif text-2xl text-foreground">{clase.nombre}</h4>
                              <p className="text-sm font-medium text-primary mt-1">{clase.horario}</p>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${disponibles > 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                  {ocupadas} / {maxCamas} Camas ocupadas
                                </span>
                                {disponibles > 0 && <span className="text-xs text-muted-foreground">({disponibles} disponibles)</span>}
                              </div>
                            </div>
                            <div className="flex flex-row flex-wrap sm:flex-col gap-2 items-start sm:items-end w-full sm:w-auto">
                              <button 
                                onClick={() => abrirListaEspera(clase)} 
                                className="flex items-center justify-center gap-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 px-3 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-colors shadow-sm cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
                              >
                                <List size={12}/> Ver Fila de Espera
                              </button>
                              <button 
                                onClick={() => { setClaseConciergeId(clase.id); setIsConciergeOpen(true); }} 
                                className="flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-3 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-colors shadow-sm cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
                              >
                                <Star size={12}/> Agendar VIP
                              </button>
                              <button onClick={() => eliminarClase(clase.id)} className="w-full sm:w-auto text-center text-[10px] text-red-500 hover:text-red-700 hover:underline cursor-pointer px-2 py-1.5 border border-red-200/50 rounded transition-colors mt-1 sm:mt-0">
                                Eliminar Clase
                              </button>
                            </div>
                          </div>
                          {reservasDeEstaClase.length > 0 && (
                            <div className="pt-4 border-t border-border">
                              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Alumnas Registradas:</p>
                              {/* Grid de 1 columna en celular y 2 en computadora */}
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {reservasDeEstaClase.map(reserva => (
                                  <li key={reserva.id} className="flex items-center gap-3 bg-secondary/5 p-3 rounded-lg border border-border/50 hover:border-primary/40 transition-colors shadow-sm">
                                    {/* Avatar con la inicial del nombre */}
                                    <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0 uppercase">
                                      {(reserva.nombre_cliente || "A").charAt(0)}
                                    </div>
                                    <div className="flex-1 overflow-hidden">
                                      <p className="text-sm font-semibold text-foreground truncate">{reserva.nombre_cliente}</p>
                                      <p className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">
                                        WA: {reserva.whatsapp}
                                      </p>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* --- INICIO: LISTA DE ESPERA Y WHATSAPP 1-CLIC --- */}
                          {(() => {
                            const enEspera = listaEspera.filter(e => String(e.clase_id) === String(clase.id));
                            if (enEspera.length === 0) return null;
                            return (
                              <div className="pt-4 border-t border-border">
                                <p className="text-xs font-bold uppercase tracking-widest text-amber-600 mb-3 flex items-center gap-2">
                                  <Clock size={14}/> Fila de Espera ({enEspera.length})
                                </p>
                                <ul className="space-y-2">
                                  {enEspera.map(espera => (
                                    <li key={espera.id} className="text-sm flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 text-foreground bg-amber-500/10 px-3 py-3 rounded border border-amber-500/20">
                                    <div>
                                      <span className="font-medium block">{espera.nombre_cliente}</span>
                                      <span className="text-xs text-muted-foreground font-mono">{espera.whatsapp}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <button 
                                        type="button"
                                        onClick={() => abrirWhatsApp(espera.nombre_cliente, espera.whatsapp, clase.nombre, clase.horario)}
                                        className="flex items-center gap-1.5 bg-[#25D366] hover:bg-[#1ebd5a] text-white px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-colors shadow-sm cursor-pointer"
                                        title="Preguntar por WhatsApp"
                                      >
                                        <MessageCircle size={12}/> WA
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={() => promoverListaEspera(espera, clase.id)}
                                        className="flex items-center gap-1.5 bg-primary hover:opacity-90 text-primary-foreground px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-colors shadow-sm cursor-pointer"
                                        title="Agendar en la clase y cobrar crédito"
                                      >
                                        <Check size={12}/> Agendar
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={() => descartarListaEspera(espera.id, espera.nombre_cliente)}
                                        className="bg-card hover:bg-red-50 border border-red-200 text-red-600 px-2.5 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center"
                                        title="Sacar de la lista sin cobrar"
                                      >
                                        <X size={12}/>
                                      </button>
                                    </div>
                                  </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })()}
                          {/* --- FIN: LISTA DE ESPERA Y WHATSAPP 1-CLIC --- */}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {/* PESTAÑA 4 (FINANZAS) */}
        {activeTab === "finanzas" && (
          <div className="space-y-6 animate-in fade-in zoom-in duration-500">
            
            <div className="grid md:grid-cols-3 gap-6">
              {/* Tarjeta 1: Total de Reservas */}
              <div className="bg-card p-8 rounded-lg border border-border shadow-sm flex flex-col justify-center items-center text-center">
                <p className="text-xs uppercase tracking-widest text-muted-foreground mb-4">Reservas Activas</p>
                <span className="text-6xl font-sans font-light tracking-tighter text-foreground">{reservas.filter(r => r.estatus === "confirmada").length}</span>
                <p className="text-[10px] text-muted-foreground mt-4 uppercase">Reservas confirmadas</p>
              </div>

              {/* Tarjeta 2: Clases Vendidas (Créditos + Reservas) */}
              <div className="bg-card p-8 rounded-lg border border-border shadow-sm flex flex-col justify-center items-center text-center">
                <p className="text-xs uppercase tracking-widest text-muted-foreground mb-4">Corte de Hoy</p>
                <span className="text-6xl font-sans font-light tracking-tighter text-primary">${(corteHoy?.total_pagado || 0).toLocaleString('es-MX')}</span>
                <p className="text-[10px] text-muted-foreground mt-4 uppercase">{corteHoy ? Object.entries(corteHoy.por_metodo || {}).map(([m,t]:any)=>`${m}: $${Number(t).toLocaleString('es-MX')}`).join(' · ') || 'Sin ventas hoy' : 'Cargando...'}</p>
              </div>

              {/* Tarjeta 3: Ingresos Exactos Calculados */}
              <div className="bg-primary p-8 rounded-lg shadow-lg flex flex-col justify-center items-center text-center text-primary-foreground transform transition-all hover:scale-105">
                <p className="text-xs uppercase tracking-widest text-primary-foreground/80 mb-4">Ingresos del Mes</p>
                <span className="text-6xl font-sans font-light tracking-tighter">${estadisticas.ingresosMes.toLocaleString('es-MX')}</span>
                <p className="text-[10px] text-primary-foreground/70 mt-4 uppercase">Pagos reales registrados</p>
              </div>
            </div>

            <div className="bg-secondary/30 p-6 rounded-lg border border-border">
              <h4 className="font-serif text-xl mb-2 text-foreground">Dinero real, sin estimaciones</h4>
              <p className="text-sm text-muted-foreground">
                El corte de hoy y los ingresos del mes salen de las <b>transacciones registradas</b> (tarjeta, transferencia y efectivo), no de un cálculo. Lo pendiente de cobro hoy: <b>${(corteHoy?.pendiente || 0).toLocaleString('es-MX')}</b>.
              </p>
            </div>
            {/* --- BOTÓN DE EXCEL PARA EL CONTADOR --- */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-emerald-50/50 p-6 rounded-lg border border-emerald-100 mb-6 gap-4">
              <div>
                <h4 className="font-serif text-xl text-emerald-900">Corte de Caja Mensual (Excel)</h4>
                <p className="text-sm text-emerald-700/80 mt-1">Descarga todas las transacciones de este mes en formato Excel para enviarlas a tu contador.</p>
              </div>
              <button 
                onClick={descargarCorteCaja} 
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-md text-xs font-bold uppercase tracking-widest transition-colors shadow-sm cursor-pointer whitespace-nowrap"
              >
                <DollarSign size={16}/> Descargar Reporte
              </button>
            </div>
            {(() => {
              const pagadas = movimientosMes.filter((tx:any)=>tx.estatus_pago==="Pagado");
              const porMetodo: any = {}; pagadas.forEach((tx:any)=>{ porMetodo[tx.metodo_pago||"Otro"]=(porMetodo[tx.metodo_pago||"Otro"]||0)+Number(tx.monto_mxn||0); });
              const pendienteMes = movimientosMes.filter((tx:any)=>tx.estatus_pago==="Pendiente").reduce((a:number,tx:any)=>a+Number(tx.monto_mxn||0),0);
              const metodos = ["Todos", ...Array.from(new Set(movimientosMes.map((tx:any)=>tx.metodo_pago||"Otro")))];
              const visibles = filtroMetodo==="Todos" ? movimientosMes : movimientosMes.filter((tx:any)=>(tx.metodo_pago||"Otro")===filtroMetodo);
              const recibo = (tx:any) => `Recibo Control Balance Studio\nClienta: ${tx.cliente_nombre}\nPaquete: ${tx.paquete_comprado}\nMonto: $${Number(tx.monto_mxn||0).toLocaleString('es-MX')} MXN\nMétodo: ${tx.metodo_pago}\nEstatus: ${tx.estatus_pago}\nFecha: ${new Date(tx.fecha_pago).toLocaleString('es-MX')}\n¡Gracias por tu confianza!`;
              return (<>
              <div className="bg-card rounded-lg border border-border p-6">
                <h4 className="font-serif text-xl mb-3">Reporte del mes</h4>
                <p className="text-sm text-muted-foreground">Total pagado: <b>${estadisticas.ingresosMes.toLocaleString('es-MX')}</b> · Ventas: <b>{pagadas.length}</b> · Pendiente: <b>${pendienteMes.toLocaleString('es-MX')}</b> · Paquete top: <b>{estadisticas.paqueteEstrella}</b></p>
                <p className="text-sm text-muted-foreground mt-1">Por método: {Object.entries(porMetodo).map(([m,v]:any)=>`${m}: $${Number(v).toLocaleString('es-MX')}`).join(' · ') || 'Sin pagos este mes'}</p>
              </div>
              <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden">
                <div className="p-5 border-b border-border bg-secondary/20 flex flex-wrap gap-3 items-center justify-between">
                  <div><h4 className="font-serif text-lg">Movimientos del mes</h4><p className="text-xs text-muted-foreground">Tarjeta, transferencia y efectivo registrados.</p></div>
                  <div className="flex gap-2 flex-wrap">{metodos.map((m:string)=>(<button key={m} onClick={()=>setFiltroMetodo(m)} className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer ${filtroMetodo===m?'bg-primary text-primary-foreground':'bg-secondary text-muted-foreground'}`}>{m}</button>))}</div>
                </div>
                {visibles.length===0 && <p className="p-5 text-sm text-muted-foreground">Sin movimientos con este filtro.</p>}
                <div className="divide-y divide-border">{visibles.slice(0,50).map((tx:any)=>(
                  <div key={tx.id} className="p-4 flex flex-wrap items-center gap-3 justify-between">
                    <div className="min-w-[200px]"><p className="font-medium text-sm">{tx.cliente_nombre} · {tx.paquete_comprado}</p><p className="text-xs text-muted-foreground">{new Date(tx.fecha_pago).toLocaleString('es-MX')} · {tx.metodo_pago} · {tx.estatus_pago}</p></div>
                    <span className="font-bold">${Number(tx.monto_mxn||0).toLocaleString('es-MX')}</span>
                    <div className="flex gap-2">
                      <button onClick={async()=>{ await navigator.clipboard.writeText(recibo(tx)); Swal.fire('Recibo copiado','Pégalo donde lo necesites.','success'); }} className="px-3 py-1.5 rounded bg-secondary text-[10px] font-bold uppercase tracking-wider cursor-pointer">Copiar recibo</button>
                      {tx.cliente_whatsapp && <a href={`https://wa.me/${String(tx.cliente_whatsapp).replace(/\D/g,'')}?text=${encodeURIComponent(recibo(tx))}`} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">Enviar recibo</a>}
                    </div>
                  </div>))}</div>
              </div></>);
            })()}
            {/* --- NUEVA SECCIÓN: LISTA DE PAQUETES --- */}
            <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden">
              <div className="p-5 border-b border-border bg-secondary/20">
                <h4 className="font-serif text-lg text-foreground">Tus Paquetes y Precios</h4>
                <p className="text-xs text-muted-foreground">Precios vigentes de tus paquetes.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-widest text-muted-foreground">
                      <th className="p-4 font-medium">Paquete</th>
                      <th className="p-4 font-medium text-center">Créditos</th>
                      <th className="p-4 font-medium text-right">Precio Total</th>
                      <th className="p-4 font-medium text-right">Costo x Clase</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PAQUETES.map((paquete) => (
                      <tr key={paquete.id} className="border-b border-border last:border-0 hover:bg-secondary/10 transition-colors">
                        <td className="p-4 font-medium">{paquete.nombre}</td>
                        <td className="p-4 text-center">
                          <span className="bg-primary/10 text-primary px-2 py-1 rounded text-xs font-bold">{paquete.clases}</span>
                        </td>
                        <td className="p-4 text-right font-medium">
                          {paquete.precio === 0 ? "GRATIS" : `$${paquete.precio.toLocaleString('es-MX')}`}
                        </td>
                        <td className="p-4 text-right text-muted-foreground">
                          {paquete.precio === 0 ? "-" : `$${Math.round(paquete.precio / paquete.clases)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            
            </div>
        )}
      </div>

      {/* --- INICIO: MODAL DE VENTAS --- */}
      {isVentaModalOpen && clienteVenta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in p-4">
          <div className="bg-card w-full max-w-md rounded-xl shadow-2xl border border-border overflow-hidden">
            
            <div className="bg-secondary/30 p-5 border-b border-border flex justify-between items-center">
              <h3 className="font-serif text-xl">Vender a <span className="text-primary italic">{clienteVenta.nombre}</span></h3>
              <button onClick={() => setIsVentaModalOpen(false)} className="text-muted-foreground hover:text-foreground text-xl cursor-pointer">✕</button>
            </div>
            
            <form onSubmit={procesarVenta} className="p-6 space-y-5">
              <div>
                <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-2">Paquete a vender</label>
                <select 
                  className="w-full border border-border rounded-lg bg-background p-3 text-sm focus:outline-none focus:border-primary"
                  onChange={(e) => setPaqueteSeleccionado(PAQUETES.find(p => p.id === parseInt(e.target.value)) || PAQUETES[1])}
                >
                  {PAQUETES.map(p => (
                    <option key={p.id} value={p.id}>{p.nombre} - ${p.precio.toLocaleString('es-MX')}</option>
                  ))}
                </select>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-2">Método de pago</label>
                  <select 
                    value={metodoPago}
                    onChange={(e) => setMetodoPago(e.target.value)}
                    className="w-full border border-border rounded-lg bg-background p-3 text-sm focus:outline-none focus:border-primary"
                  >
                    <option value="Transferencia">Transferencia</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="TotalPass">TotalPass</option>
                    <option value="Cortesía">Cortesía</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-2">Estatus</label>
                  <select 
                    value={estatusPago}
                    onChange={(e) => setEstatusPago(e.target.value)}
                    className={`w-full border rounded-lg bg-background p-3 text-sm focus:outline-none focus:border-primary font-bold ${estatusPago === "Pagado" ? "text-emerald-600 border-emerald-200" : "text-amber-600 border-amber-200"}`}
                  >
                    <option value="Pagado">Pagado</option>
                    <option value="Pendiente">Pendiente</option>
                  </select>
                </div>
              </div>
              
              <div className="pt-4 mt-6 border-t border-border flex justify-end gap-3">
                <button type="button" onClick={() => setIsVentaModalOpen(false)} className="px-5 py-2.5 rounded text-xs uppercase tracking-widest font-medium text-muted-foreground hover:bg-secondary transition-colors cursor-pointer">Cancelar</button>
                <button type="submit" disabled={isProcesandoVenta} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded text-xs uppercase tracking-widest font-bold shadow-md transition-colors disabled:opacity-50 cursor-pointer">
                  {isProcesandoVenta ? "Guardando..." : <><CheckCircle size={14}/> Confirmar Venta</>}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
      {/* --- FIN: MODAL DE VENTAS --- */}
{/* --- INICIO: MODAL CONCIERGE --- */}
{isConciergeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in p-4">
          <div className="bg-card w-full max-w-md rounded-xl shadow-2xl border border-border overflow-hidden">
            <div className="bg-amber-500/10 p-5 border-b border-amber-500/20 flex justify-between items-center">
              <h3 className="flex items-center gap-2 font-serif text-xl text-amber-700"><Star size={20}/> Servicio Concierge VIP</h3>
              <button onClick={() => setIsConciergeOpen(false)} className="text-muted-foreground hover:text-foreground text-xl cursor-pointer">✕</button>
            </div>
            <form onSubmit={ejecutarConcierge} className="p-6 space-y-5">
              {/* TABS DE SELECCIÓN */}
              <div className="flex bg-secondary/30 rounded-lg p-1 border border-border">
                <button type="button" onClick={() => setTipoConcierge("existente")} className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-colors cursor-pointer ${tipoConcierge === "existente" ? "bg-card shadow text-amber-700" : "text-muted-foreground hover:text-foreground"}`}>Ya es Clienta</button>
                <button type="button" onClick={() => setTipoConcierge("nueva")} className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-colors cursor-pointer ${tipoConcierge === "nueva" ? "bg-card shadow text-amber-700" : "text-muted-foreground hover:text-foreground"}`}>Nueva (Invitada)</button>
              </div>

              {tipoConcierge === "existente" ? (
                <div>
                  <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-2">Selecciona a la Alumna</label>
                  <select 
                    value={clienteConciergeId}
                    onChange={(e) => setClienteConciergeId(e.target.value)}
                    className="w-full border border-border rounded-lg bg-background p-3 text-sm focus:outline-none focus:border-amber-500"
                    required={tipoConcierge === "existente"}
                  >
                    <option value="">-- Buscar clienta en el sistema --</option>
                    {clientes.map(c => (
                      <option key={c.id} value={c.id}>{c.nombre} ({c.creditos || 0} créditos)</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-4 animate-in fade-in zoom-in duration-200">
                  <div className="bg-amber-500/10 p-3 rounded border border-amber-500/20 text-xs text-amber-700 mb-2 leading-relaxed">
                    Agendarás a alguien que no usa la plataforma. Se apartará su cama, pero <b>no tendrá cuenta de créditos</b>. Deberás cobrarle manualmente.
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Nombre de la Invitada</label>
                    <input type="text" value={nuevoNombreConcierge} onChange={e => setNuevoNombreConcierge(e.target.value)} className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-amber-500 text-sm" placeholder="Ej. Doña Carmen" required={tipoConcierge === "nueva"} />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">WhatsApp</label>
                    <input type="text" value={nuevoWhatsappConcierge} onChange={e => setNuevoWhatsappConcierge(e.target.value)} className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-amber-500 text-sm" placeholder="10 dígitos (Ej. 8100000000)" required={tipoConcierge === "nueva"} />
                  </div>
                </div>
              )}
              
              <div className="pt-4 mt-6 border-t border-border flex justify-end gap-3">
                <button type="button" onClick={() => setIsConciergeOpen(false)} className="px-5 py-2.5 rounded text-xs uppercase tracking-widest font-medium text-muted-foreground hover:bg-secondary transition-colors cursor-pointer">Cancelar</button>
                <button type="submit" className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-6 py-2.5 rounded text-xs uppercase tracking-widest font-bold shadow-md transition-colors disabled:opacity-50 cursor-pointer">
                  <Check size={14}/> Apartar Cama
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* --- FIN: MODAL CONCIERGE --- */}
      {/* --- INICIO: MODAL LISTA DE ESPERA --- */}
      {isListaEsperaOpen && claseEsperaInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in p-4">
          <div className="bg-card w-full max-w-lg rounded-xl shadow-2xl border border-border overflow-hidden flex flex-col max-h-[85vh]">
          <div className="bg-emerald-600/10 p-5 border-b border-emerald-600/20 flex justify-between items-center">
              <div>
                <h3 className="font-serif text-xl text-emerald-800">Fila de Espera</h3>
                <p className="flex items-center gap-1.5 text-xs text-emerald-700/80 mt-1 font-bold uppercase tracking-widest">
                  <Calendar size={12}/> {claseEsperaInfo.dia} • {claseEsperaInfo.horario}
                </p>
              </div>
              <button onClick={() => setIsListaEsperaOpen(false)} className="text-muted-foreground hover:text-foreground text-xl cursor-pointer">✕</button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              {personasEnEspera.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground border border-dashed border-border rounded-lg">
                  <Inbox className="mx-auto mb-3 opacity-50" size={32} />
                  <p className="text-sm">Nadie está en espera para esta clase.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                    Estas personas se formaron al ver la clase llena. El orden de arriba hacia abajo es como fueron llegando.
                  </p>
                  {personasEnEspera.map((persona, index) => {
                    // AQUÍ AGREGAMOS EL DÍA EXACTO AL MENSAJE DE WHATSAPP
                    const mensajeWA = `¡Hola ${persona.nombre.split(' ')[0]}! Te escribo de Control Balance. Se acaba de liberar un lugar para la clase del *${claseEsperaInfo.dia}* a las *${claseEsperaInfo.horario}*. ¿Te anoto para apartarlo?`;
                    const linkWA = `https://wa.me/${(persona.whatsapp || "").replace(/\D/g, '')}?text=${encodeURIComponent(mensajeWA)}`;

                    return (
                      <div key={persona.id} className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 p-4 bg-secondary/20 border border-border rounded-lg">
                        <div>
                          <span className="inline-block bg-primary text-primary-foreground w-5 h-5 rounded-full text-[10px] text-center leading-5 font-bold mr-2 shadow-sm">
                            {index + 1}
                          </span>
                          <span className="font-medium text-sm">{persona.nombre}</span>
                          <span className="block ml-7 text-xs text-muted-foreground">{persona.whatsapp}</span>
                        </div>
                        <div className="flex gap-2 ml-7 sm:ml-0">
                        <a href={linkWA} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 flex-1 sm:flex-none bg-[#25D366] text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider hover:bg-[#1ebd5a] transition-colors shadow-sm cursor-pointer">
                                        <MessageCircle size={12}/> Avisar
                                      </a>
                          <button onClick={() => quitarDeLista(persona.id)} className="flex items-center justify-center px-3 py-1.5 border border-border text-muted-foreground hover:bg-red-50 hover:text-red-500 hover:border-red-200 rounded text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer" title="Quitar de la lista">
                            <X size={12}/>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* --- FIN: MODAL LISTA DE ESPERA --- */}
      {/* --- INICIO: MODAL DE CUMPLEAÑOS --- */}
      {isCumpleañosModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in p-4">
          <div className="bg-card w-full max-w-lg rounded-xl shadow-2xl border border-border overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-pink-500/10 p-5 border-b border-pink-500/20 flex justify-between items-center">
              <div>
                <h3 className="font-serif text-xl text-pink-700">Cumpleaños del Mes</h3>
                <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest">Atletas a felicitar</p>
              </div>
              <button onClick={() => setIsCumpleañosModalOpen(false)} className="text-muted-foreground hover:text-foreground text-xl cursor-pointer">✕</button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              {cumpleañerasMes.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground border border-dashed border-border rounded-lg">
                  <Inbox className="mx-auto mb-3 opacity-50 text-muted-foreground" size={32} />
                  <p className="text-sm">No hay cumpleaños registrados este mes.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cumpleañerasMes.map((persona, index) => {
                    // Extraemos solo el día de nacimiento de "YYYY-MM-DD"
                    const dia = persona.fecha_nacimiento.split('-')[2];
                    const mensajeWA = `¡Hola ${persona.nombre.split(' ')[0]}! 🎂✨ De parte de Control Balance te deseamos un muy feliz cumpleaños. Que este nuevo año esté lleno de salud, movimiento y cosas hermosas. ¡Te mandamos un abrazo grande!`;
                    const linkWA = `https://wa.me/${(persona.whatsapp || "").replace(/\D/g, '')}?text=${encodeURIComponent(mensajeWA)}`;

                    return (
                      <div key={index} className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 p-4 bg-secondary/20 border border-border rounded-lg">
                        <div>
                          <span className="font-medium text-sm text-foreground">{persona.nombre}</span>
                          <span className="block text-xs text-muted-foreground mt-0.5">Día del mes: <span className="font-bold text-pink-600">{dia}</span></span>
                        </div>
                        <a href={linkWA} target="_blank" rel="noreferrer" className="text-center bg-[#25D366] text-white px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-[#1ebd5a] transition-colors shadow-sm cursor-pointer flex items-center justify-center gap-1.5">
                          <MessageCircle size={14}/> Felicitar
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* --- FIN: MODAL DE CUMPLEAÑOS --- */}
      
    </main>
  );
}