"use client";

import React, { useState } from "react";
import { supabase } from "../../lib/supabase"; 
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowLeft } from "lucide-react"; // Usaremos iconos limpios

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState(""); 
  const [fechaNacimiento, setFechaNacimiento] = useState(""); // <-- NUEVA MEMORIA
  const [whatsapp, setWhatsapp] = useState("");
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [showPassword, setShowPassword] = useState(false); // Memoria para ver/ocultar password
  const [isLoading, setIsLoading] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const router = useRouter();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setMensaje("");

    try {
      if (isLogin) {
        // INICIO DE SESIÓN
        const { error } = await supabase.auth.signInWithPassword({ 
          email, 
          password 
        });
        if (error) throw error;
        
        setMensaje("¡Acceso exitoso! Entrando a tu cuenta...");
        router.push("/dashboard");
        
      } else {
        const digitos = whatsapp.replace(/\D/g, "");
        if (digitos.length < 10) throw new Error("Escribe tu WhatsApp a 10 dígitos para poder avisarte de tus clases.");
        if (!aceptaTerminos) throw new Error("Acepta los Términos y el Aviso de Privacidad para crear tu cuenta.");
        const whatsappNormalizado = digitos.length === 10 ? `52${digitos}` : digitos;
        // --- INICIO: REGISTRO DE NUEVA CUENTA ---
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { 
              nombre,
              whatsapp: whatsappNormalizado,
              fecha_nacimiento: fechaNacimiento
            } 
          }
        });

        if (error) throw error;

        // 🛡️ BLINDAJE: Usamos 'upsert' (Actualizar o Insertar) para ganarle a la base de datos.
        // Si el servidor va lento y el perfil no existe, esto lo crea. Si ya existe, lo actualiza.
        if (data.user) {
          await supabase.from("perfiles").upsert({ 
            id: data.user.id,
            nombre: nombre,
            whatsapp: whatsappNormalizado,
            fecha_nacimiento: fechaNacimiento || null
          }, { onConflict: 'id' });
        }
        
        if (data.session) {
          router.push("/dashboard");
        } else {
          setMensaje("¡Registro exitoso! Tu perfil ha sido creado. Ya puedes iniciar sesión.");
          setIsLogin(true); 
        }
        // --- FIN: REGISTRO DE NUEVA CUENTA ---
      }
    } catch (error: any) {
      let errorAmigable = "Ocurrió un error. Verifica tus datos e intenta de nuevo.";
      if (error.message.includes("Invalid login")) errorAmigable = "Correo o contraseña incorrectos.";
      if (error.message.includes("already registered")) errorAmigable = "Este correo ya está registrado. Inicia sesión.";
      if (error.message.includes("Password should be")) errorAmigable = "La contraseña debe ser de al menos 8 caracteres.";
      if (error.message.includes("WhatsApp") || error.message.includes("Términos")) errorAmigable = error.message;
      
      setMensaje(errorAmigable);
    } finally {
      setIsLoading(false);
    }
  };
  // --- INICIO: FUNCIÓN DE ACCESO MÁGICO (SIN CONTRASEÑA) ---
  const enviarEnlaceMagico = async () => {
    if (!email) {
      setMensaje("Por favor, escribe tu correo arriba para enviarte el acceso rápido.");
      return;
    }
    setIsLoading(true);
    setMensaje("");
    
    const { error } = await supabase.auth.signInWithOtp({ 
      email,
      options: { 
        // Obliga a Supabase a aterrizarla en el dashboard después de hacer clic en el correo
        emailRedirectTo: `${window.location.origin}/dashboard` 
      }
    });
    
    setIsLoading(false);
    
    if (error) {
      setMensaje("Hubo un error al enviar el enlace. Revisa que tu correo esté bien escrito.");
    } else {
      setMensaje("✨ ¡Magia! Revisa tu correo. Te enviamos un enlace seguro para entrar con un solo clic.");
    }
  };
  // --- FIN: FUNCIÓN DE ACCESO MÁGICO ---
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4 relative">
      
      {/* Botón flotante para regresar al inicio */}
      <button 
        onClick={() => router.push("/")}
        className="absolute top-6 left-6 flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      >
        <ArrowLeft size={16} /> Volver al Inicio
      </button>

      <div className="w-full max-w-md bg-card p-8 md:p-10 rounded-2xl shadow-2xl border border-border">
        
        <div className="text-center mb-8">
          <span className="text-[10px] uppercase tracking-[0.25em] text-primary font-bold block mb-2">Control Balance</span>
          <h1 className="font-serif text-3xl text-foreground mb-1">
            {isLogin ? "Te damos la bienvenida" : "Crea tu cuenta"}
          </h1>
          <p className="text-muted-foreground text-xs">
            {isLogin ? "Ingresa para gestionar tus clases y créditos" : "Empieza tu camino en el estudio"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="flex flex-col gap-5">
          
        {!isLogin && (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">Nombre Completo</label>
                <input 
                  type="text" 
                  required 
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary transition-colors text-sm" 
                  placeholder="Ej. Ana Sofía Garza"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">Fecha de Nacimiento (opcional)</label>
                <input 
                  type="date" 
                   
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary transition-colors text-sm cursor-pointer" 
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">WhatsApp</label>
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary transition-colors text-sm"
                  placeholder="81 1234 5678"
                />
                <p className="text-[10px] text-muted-foreground mt-1">Para confirmarte reservas y avisarte cambios.</p>
              </div>
            </>
          )}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">Correo Electrónico</label>
            <input 
              type="email" 
              required 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border-b border-border bg-transparent py-2 text-foreground focus:outline-none focus:border-primary transition-colors text-sm" 
              placeholder="tucorreo@ejemplo.com"
            />
          </div>

          <div>
            <div className="flex justify-between items-end mb-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Contraseña</label>
              {/* Botón sutil de recuperación mágica (solo aparece en Iniciar Sesión) */}
              {isLogin && (
                <button 
                  type="button" 
                  onClick={enviarEnlaceMagico}
                  className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}
            </div>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                required 
                minLength={isLogin ? 6 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border-b border-border bg-transparent py-2 pr-10 text-foreground focus:outline-none focus:border-primary transition-colors text-sm" 
                placeholder={isLogin ? "Tu contraseña" : "Mínimo 8 caracteres"}
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {mensaje && (
            <div className={`text-xs text-center p-3 rounded-lg font-medium border ${mensaje.includes("exitoso") || mensaje.includes("Entrando") ? "bg-emerald-500/10 text-emerald-700 border-emerald-200" : "bg-red-500/10 text-red-700 border-red-200"}`}>
              {mensaje}
            </div>
          )}

          {!isLogin && (
            <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
              <input type="checkbox" required checked={aceptaTerminos} onChange={(e) => setAceptaTerminos(e.target.checked)} className="mt-0.5" />
              <span>Acepto los Términos y Condiciones, las Políticas de Cancelación y el Aviso de Privacidad de Control Balance.</span>
            </label>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="mt-2 bg-primary text-primary-foreground py-3.5 rounded-lg text-xs font-bold tracking-[0.2em] uppercase hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer shadow-md"
          >
            {isLoading ? "Procesando..." : (isLogin ? "Iniciar Sesión" : "Crear Mi Cuenta")}
          </button>
        </form>

        <div className="mt-8 text-center pt-6 border-t border-border/50">
          <button 
            type="button" 
            onClick={() => {
              setIsLogin(!isLogin);
              setMensaje(""); 
            }}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {isLogin ? (
              <>¿No tienes cuenta? <span className="text-primary font-bold underline">Regístrate aquí</span></>
            ) : (
              <>¿Ya tienes cuenta? <span className="text-primary font-bold underline">Inicia sesión</span></>
            )}
          </button>
        </div>

      </div>
    </main>
  );
}