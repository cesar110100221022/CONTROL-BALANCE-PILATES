"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export function HorariosPublicos() {
  const [dias, setDias] = useState<any[]>([]);
  const [diaSel, setDiaSel] = useState("");
  const [clases, setClases] = useState<any[]>([]);
  const [cupos, setCupos] = useState<Record<string, number>>({});

  useEffect(() => {
    const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }));
    const lista = Array.from({ length: 7 }, (_, i) => {
      const f = new Date(hoy); f.setDate(hoy.getDate() + i);
      const id = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
      return { id, nombre: f.toLocaleDateString("es-MX", { weekday: "short" }), num: f.getDate() };
    });
    setDias(lista); setDiaSel(lista[0].id);
    (async () => {
      const { data } = await supabase.from("clases").select("*").eq("estatus", "activa").in("dia", lista.map(d => d.id));
      if (data) setClases(data);
      const { data: c } = await supabase.rpc("cupos_clases");
      if (c) setCupos(Object.fromEntries(c.map((x: any) => [x.clase_id, Number(x.ocupadas) || 0])));
    })();
  }, []);

  const delDia = clases.filter(c => c.dia === diaSel)
    .sort((a, b) => new Date(`2000/01/01 ${a.horario}`).getTime() - new Date(`2000/01/01 ${b.horario}`).getTime());

  return (
    <section id="horarios" className="relative z-10 mx-auto max-w-[1400px] px-6 md:px-12 pb-16">
      <h2 className="font-serif text-3xl md:text-4xl text-foreground">Horarios de la semana</h2>
      <p className="text-muted-foreground mt-2 font-light text-sm md:text-base mb-6">Consulta disponibilidad sin crear cuenta. Grupos de máximo 6 camas.</p>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {dias.map(d => (
          <button key={d.id} onClick={() => setDiaSel(d.id)}
            className={`min-w-[68px] p-3 rounded-lg text-center capitalize cursor-pointer transition-all ${diaSel === d.id ? "bg-primary text-primary-foreground shadow-md" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
            <span className="block text-[10px] uppercase tracking-widest">{d.nombre}</span>
            <span className="block text-xl font-light">{d.num}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        {delDia.length === 0 && <p className="col-span-full text-sm text-muted-foreground">Sin clases este día.</p>}
        {delDia.map(c => {
          const libres = Math.max((c.cupo_max || 6) - (cupos[c.id] || 0), 0);
          return (
            <div key={c.id} className="bg-card/60 border border-border rounded-xl p-4 text-center">
              <p className="font-serif text-lg text-foreground">{c.horario}</p>
              <p className={`text-[11px] uppercase tracking-wider mt-1 ${libres > 0 ? "text-emerald-600" : "text-red-500"}`}>
                {libres > 0 ? `${libres} ${libres === 1 ? "cama libre" : "camas libres"}` : "Clase llena"}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
