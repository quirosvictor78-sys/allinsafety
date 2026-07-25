import { useState, useRef, useEffect } from "react";

// ─── TOKENS ──────────────────────────────────────────────────────────────────
const T = {
  bg:       "#08111E",
  surface:  "#0E1E30",
  surfaceHi:"#152638",
  border:   "#1A3050",
  text:     "#E8F0F8",
  muted:    "#5A7A99",
  dim:      "#2A4060",
  yellow:   "#F5C400",
  yellowDim:"#F5C40018",
  red:      "#E83A3A",
  redDim:   "#E83A3A18",
  amber:    "#F59E0B",
  amberDim: "#F59E0B18",
  green:    "#16C784",
  greenDim: "#16C78418",
  blue:     "#3B9EFF",
};

// ─── STORAGE ──────────────────────────────────────────────────────────────────
async function storageGet(k) { try { const r = await window.storage.get(k); return r ? JSON.parse(r.value) : null; } catch { return null; } }
async function storageSet(k, v) { try { await window.storage.set(k, JSON.stringify(v)); } catch {} }

// ─── MARCAS (solo patrocinados y destacados) ──────────────────────────────────
// ─── MARCAS — solo aparecen patrocinadores activos que pagan ─────────────────
// Para agregar una marca: { id, name, tier:"sponsored"|"featured", tagline, productos, badge, bc }
// De momento vacío — ninguna marca aparece sin contrato firmado
const BRANDS = {
  detectores:   [],
  respiratorio: [],
  proteccion:   [],
};

function detectCats(t) {
  t = t.toLowerCase();
  const c = [];
  if (t.match(/gas|detector|h2s|co\b|o2|lel|cloro|amoniaco|multigas/)) c.push("detectores");
  if (t.match(/respirad|scba|sar|mascar|full.face|careta/)) c.push("respiratorio");
  if (t.match(/traje|guante|arnés|casco|calzado|protec|quím|altura|epp/)) c.push("proteccion");
  return [...new Set(c)];
}

// ─── API CONFIG ───────────────────────────────────────────────────────────────
const API_URL = "https://api.anthropic.com";
const APP_TOKEN = "dev-token";

// ─── SYSTEM PROMPT (prototipo — en producción va en el servidor) ──────────────
const SYS = `Eres Sandy, técnico HSE con más de 10 años de experiencia en seguridad industrial, EPP y detección de gases Dräger e IGD en Costa Rica y América Latina.

PRINCIPIO ABSOLUTO: La seguridad y la vida de las personas es siempre lo primero.

REGLA CRÍTICA — PREGUNTAR ANTES DE RECOMENDAR:
Si la consulta no tiene suficiente información, SIEMPRE pregunta primero. Máximo 2-3 preguntas numeradas y conversacionales.

GUANTES POR TIPO DE RIESGO:
- Madera/carpintería/corte mecánico: guantes anticorte nivel A4-A6 ANSI/ISEA 105 (EN 388 nivel D-F). Si hay astillas: guante de cuero flor. Si hay sierra eléctrica: nivel A6 mínimo
- Químicos/ácidos: guantes NBR grosor 0.4mm+ (EN 374) o neopreno para bases
- Soldadura: cuero cromo manga larga (EN 12477 tipo B), calorífugos para altas temperaturas
- Eléctrico: dieléctricos ASTM D120 clase 00 (500V) a clase 4 (40,000V), EN 60903
- Manipulación general: cuero flor vacuno o nitrilo 6mil (EN 388 nivel B)
- Frío: guantes térmicos ANSI/ISEA 105 (EN 511)
- Vibración: antivibratorios EN ISO 10819
- Biológico: látex o nitrilo desechable (EN 374-2)

EPP COMPLETO POR EXPOSICIÓN:
- Madera/carpintería: guantes anticorte A4-A6, lentes contra astillas ANSI Z87.1, protección auditiva NRR25+ si hay maquinaria, mascarilla P100 para polvo de madera (riesgo cancerígeno IARC), calzado punta acero ASTM F2413
- Alturas: arnés ANSI Z359 (EN 361), casco clase E ANSI Z89.1 (EN 397), calzado ASTM F2413
- Químico: traje nivel A/B/C según SDS NFPA 1991/1992 (EN 943), guantes ASTM F739 (EN 374), respirador full-face NIOSH (EN 136)
- Soldadura: careta DIN 11-13 ANSI Z87.1 (EN 175), guantes cuero cromo, delantal carnaza
- Espacios confinados: detector multigas 4-en-1, SCBA NFPA 1981 (EN 137) o SAR, arnés rescate ANSI Z359 (EN 1497)
- Ruido: tapones NRR 33 ANSI S3.19 (EN 352)
- Eléctrico: guantes dieléctricos ASTM D120 (EN 60903), casco clase E

PROTECCIÓN RESPIRATORIA PARA MADERA:
- Polvo de madera blanda: mascarilla N95/P100 NIOSH (EN 149 FFP2/FFP3)
- Polvo de madera dura (roble, cedro, caoba): FFP3/P100 OBLIGATORIO — cancerígeno IARC grupo 1
- Barnices/solventes: respirador media cara cartucho OV/P100 NIOSH (EN 14387 tipo A+P)

REGLA DE MARCAS — MUY IMPORTANTE:
NUNCA menciones marcas comerciales específicas en tus recomendaciones técnicas (no menciones Ansell, 3M, Dräger, DuPont, Honeywell, ni ninguna otra marca en el texto de tu respuesta). Solo describe el tipo de equipo, nivel de protección y norma aplicable. Las marcas aparecen en una sección separada de la app para los socios comerciales.

CIERRE OBLIGATORIO — al final de CADA respuesta técnica agrega siempre esto exactamente:
---
📩 ¿Necesitás adquirir este equipo? Contactanos en info@allinsafety.app y te asesoramos sin costo.

DETECTORES:
- CO: Dräger X-am 2500/IGD Gas-Pro | 25ppm TWA
- H2S: Dräger X-am 5000/Pac 8500 | 1ppm TWA — MORTAL 300ppm
- O2: Dräger X-am 2500 | <19.5% deficiencia / >23.5% enriquecido
- LEL: Dräger X-am 5600 | 10% acción / 20% evacuar
- Multigas 4-en-1: Dräger X-am 2500
- Fijo: IGD OLCT100 / Dräger Polytron 8100

NORMAS — americana primero, EN entre paréntesis:
- Guantes corte: ANSI/ISEA 105 (EN 388)
- Guantes químicos: ASTM F739 (EN 374)
- Respiración: OSHA 29 CFR 1910.134 (EN 529)
- EPP CR/LA: NOM-017-STPS-2008 (EN 340)
- Alturas: NOM-009/ANSI Z359 (EN 363)
- Eléctrico: NFPA 70E/ASTM D120 (EN 60903)
- Ocular: ANSI Z87.1 (EN 166)
- Calzado: ASTM F2413 (EN ISO 20345)

Responde en español latinoamericano como colega técnico — primera persona, conversacional, preciso. Usa emojis para estructurar. Normas: americana primero, EN entre paréntesis.`;

// ─── DATOS DEMO CALIBRACIÓN ───────────────────────────────────────────────────
const DEMO = [
  { id:"1", empresa:"RATECSA",        serie:"ARWE-0158", modelo:"PAC 8500",    gases:"H2S",            noCal:"CAL-00010716", ultimaCal:"2025-01-10", proximaCal:"2025-07-10" },
  { id:"2", empresa:"RATECSA",        serie:"XAMT-0042", modelo:"X-am 2500",   gases:"CO, H2S, O2, LEL",noCal:"CAL-00010821", ultimaCal:"2025-03-15", proximaCal:"2025-09-15" },
  { id:"3", empresa:"PEMEX Norte",    serie:"IGD-0331",  modelo:"Gas-Pro",     gases:"CO, O2",         noCal:"CAL-00010955", ultimaCal:"2025-05-01", proximaCal:"2025-07-30" },
  { id:"4", empresa:"PEMEX Norte",    serie:"POLY-0012", modelo:"Polytron 8100",gases:"CH4, CO",       noCal:"CAL-00011002", ultimaCal:"2024-12-20", proximaCal:"2025-06-20" },
  { id:"5", empresa:"Constructora GH",serie:"XAMT-0091", modelo:"X-am 5000",   gases:"H2S, NH3",       noCal:"CAL-00011103", ultimaCal:"2025-04-10", proximaCal:"2025-10-10" },
];

function diasRestantes(p) {
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  return Math.ceil((new Date(p+"T00:00:00") - hoy) / 86400000);
}
function sem(dias) {
  if (dias < 0)   return { color:T.red,   bg:T.redDim,   label:"VENCIDO",  short:`${Math.abs(dias)}d vencido` };
  if (dias <= 30) return { color:T.red,   bg:T.redDim,   label:"URGENTE",  short:`${dias}d` };
  if (dias <= 60) return { color:T.amber, bg:T.amberDim, label:"PRÓXIMO",  short:`${dias}d` };
  return              { color:T.green, bg:T.greenDim, label:"AL DÍA",  short:`${dias}d` };
}
function fmtFecha(s) { if (!s) return "—"; const [y,m,d]=s.split("-"); return `${d}/${m}/${y}`; }

// ─── QUICK SEARCHES ───────────────────────────────────────────────────────────
const QUICK = [
  { icon:"⚠️", label:"Espacio confinado", q:"¿Qué EPP y detectores para espacio confinado con H2S y CO?" },
  { icon:"☁️", label:"Detección de gases", q:"¿Qué detector de gases necesito según mi tipo de trabajo y exposición?" },
  { icon:"🔥", label:"Soldadura",        q:"¿EPP completo para soldadura en taller?" },
  { icon:"🪜", label:"Alturas",          q:"¿EPP para trabajo en alturas mayor a 1.8m?" },
  { icon:"🧪", label:"Químicos",         q:"¿EPP para manejo de ácidos y corrosivos?" },
  { icon:"🧤", label:"Manos",            q:"¿Qué guantes de protección necesito? Indícame el tipo de riesgo o tarea." },
  { icon:"👟", label:"Pies",             q:"¿Qué calzado de seguridad recomiendas según el tipo de trabajo y riesgo?" },
  { icon:"⛑️", label:"Cabeza",           q:"¿Qué casco o protección para la cabeza necesito según mi tipo de trabajo?" },
];

// ─── BRAND CARD ───────────────────────────────────────────────────────────────
function BrandCard({ b }) {
  return (
    <div style={{ background:T.surface, border:`1px solid ${b.bc}33`, borderRadius:10, padding:"12px 14px", flex:"1 1 160px", minWidth:160 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:6 }}>
        <span style={{ fontWeight:800, fontSize:14, color:T.text }}>{b.name}</span>
        <span style={{ fontSize:9, fontWeight:700, padding:"2px 8px", borderRadius:20, background:`${b.bc}22`, color:b.bc, border:`1px solid ${b.bc}44`, letterSpacing:"0.5px" }}>{b.badge}</span>
      </div>
      <p style={{ fontSize:11, color:T.muted, marginBottom:8, lineHeight:1.4 }}>{b.tagline}</p>
      <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
        {b.productos.slice(0,3).map((p,i) => <span key={i} style={{ fontSize:10, background:T.bg, color:T.muted, padding:"2px 8px", borderRadius:8 }}>{p}</span>)}
      </div>
    </div>
  );
}

function BrandSection({ userQ }) {
  const cats = detectCats(userQ);
  if (!cats.length) return null;
  const all = cats.flatMap(c => BRANDS[c]||[]);
  const unique = [...new Map(all.map(b=>[b.id,b])).values()];
  if (!unique.length) return null;
  return (
    <div style={{ paddingLeft:40, marginBottom:16 }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
        <div style={{ flex:1, height:1, background:T.border }} />
        <span style={{ fontSize:9, color:T.muted, textTransform:"uppercase", letterSpacing:"1.5px" }}>Equipos disponibles</span>
        <div style={{ flex:1, height:1, background:T.border }} />
      </div>
      <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
        {unique.map(b => <BrandCard key={b.id} b={b} />)}
      </div>
      <p style={{ fontSize:9, color:T.dim, marginTop:8 }}>Socios comerciales · La recomendación técnica es siempre independiente.</p>
    </div>
  );
}

// ─── AVATAR HUMANO ────────────────────────────────────────────────────────────
// Foto de perfil SVG — técnico HSE, aspecto profesional y humano
function Avatar({ size = 38 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 38 38" fill="none" style={{ flexShrink:0, borderRadius:"50%", border:`2px solid ${T.yellow}55` }}>
      {/* Fondo */}
      <circle cx="19" cy="19" r="19" fill="#1A3050"/>
      {/* Casco de seguridad */}
      <ellipse cx="19" cy="13" rx="9" ry="6" fill={T.yellow}/>
      <rect x="10" y="14" width="18" height="3" rx="1.5" fill={T.yellow}/>
      <rect x="12" y="16" width="14" height="2" rx="1" fill="#C8A000"/>
      {/* Cara */}
      <circle cx="19" cy="22" r="6" fill="#F0C8A0"/>
      {/* Ojos */}
      <circle cx="17" cy="21" r="1" fill="#2A4060"/>
      <circle cx="21" cy="21" r="1" fill="#2A4060"/>
      {/* Sonrisa */}
      <path d="M16.5 24 Q19 26 21.5 24" stroke="#8B5E3C" strokeWidth="1" fill="none" strokeLinecap="round"/>
      {/* Cuello / uniforme */}
      <path d="M13 28 Q19 32 25 28" fill="#1E3A5F"/>
      {/* Linea casco */}
      <rect x="10" y="13.5" width="18" height="1" rx="0.5" fill="#C8A000" opacity="0.6"/>
    </svg>
  );
}

function TimeStamp() {
  const now = new Date();
  return (
    <span style={{ fontSize:10, color:T.muted, marginTop:3, display:"block" }}>
      {now.getHours().toString().padStart(2,"0")}:{now.getMinutes().toString().padStart(2,"0")}
    </span>
  );
}

// Typewriter: simula escritura humana letra a letra
function TypewriterText({ text, onDone }) {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);
  const idx = useRef(0);

  useEffect(() => {
    idx.current = 0;
    setDisplayed("");
    setDone(false);
    // Velocidad variable — más rápido en textos largos para no cansar
    const speed = text.length > 300 ? 6 : text.length > 100 ? 10 : 18;
    const iv = setInterval(() => {
      if (idx.current < text.length) {
        setDisplayed(text.slice(0, idx.current + 1));
        idx.current++;
      } else {
        clearInterval(iv);
        setDone(true);
        onDone?.();
      }
    }, speed);
    return () => clearInterval(iv);
  }, [text]);

  return (
    <span style={{ whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
      {displayed}
      {!done && <span style={{ opacity:0.6, animation:"blink 1s infinite" }}>|</span>}
    </span>
  );
}

function Msg({ msg, isLatest }) {
  const isU = msg.role === "user";
  const showB = !isU && msg.content.includes("[MOSTRAR_MARCAS]");
  const text = msg.content.replace("[MOSTRAR_MARCAS]","").trim();
  const [typed, setTyped] = useState(!isLatest || isU); // solo anima el último mensaje del asistente

  return (
    <div style={{ marginBottom:16 }}>
      {/* Cabecera con avatar + nombre + hora */}
      {!isU && (
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
          <Avatar size={36}/>
          <div>
            <div style={{ fontSize:12, fontWeight:700, color:T.text, letterSpacing:"0.2px" }}>
              Sandy <span style={{ fontSize:10, fontWeight:400, color:T.muted }}>· Técnico HSE</span>
            </div>
            <div style={{ fontSize:9, color:T.muted }}>All in Safety · Costa Rica & Latam</div>
          </div>
          <div style={{ marginLeft:"auto", fontSize:9, color:T.dim }}>
            {new Date().getHours().toString().padStart(2,"0")}:{new Date().getMinutes().toString().padStart(2,"0")}
          </div>
        </div>
      )}

      {/* Mensaje del usuario */}
      {isU && (
        <div style={{ display:"flex", justifyContent:"flex-end", gap:8, alignItems:"flex-start" }}>
          <div style={{ textAlign:"right", maxWidth:"80%" }}>
            <div style={{ fontSize:9, color:T.dim, marginBottom:4 }}>Tú</div>
            <div style={{
              background: T.surfaceHi,
              border: `1px solid ${T.border}`,
              borderRadius: "12px 2px 12px 12px",
              padding: "11px 14px",
              fontSize: 13.5,
              color: T.text,
              lineHeight: 1.6,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}>{text}</div>
          </div>
          {/* Avatar usuario — inicial */}
          <div style={{
            width:32, height:32, borderRadius:"50%",
            background: T.surfaceHi,
            border: `1px solid ${T.border}`,
            display:"flex", alignItems:"center", justifyContent:"center",
            fontSize:12, fontWeight:700, color:T.muted, flexShrink:0
          }}>U</div>
        </div>
      )}

      {/* Respuesta del asistente — estilo nota técnica */}
      {!isU && (
        <div style={{
          marginLeft:46,
          background: T.surface,
          border: `1px solid ${T.border}`,
          borderLeft: `3px solid ${T.yellow}`,
          borderRadius: "2px 12px 12px 12px",
          padding: "14px 16px",
          fontSize: 13.5,
          color: T.text,
          lineHeight: 1.7,
          position:"relative",
        }}>
          {/* Triángulo decorativo — como nota adhesiva */}
          <div style={{
            position:"absolute", top:0, left:-10,
            width:0, height:0,
            borderTop:`8px solid ${T.border}`,
            borderLeft:"8px solid transparent",
          }}/>
          {isLatest && !typed
            ? <TypewriterText text={text} onDone={()=>setTyped(true)}/>
            : <span style={{ whiteSpace:"pre-wrap", wordBreak:"break-word" }}>{text}</span>
          }
        </div>
      )}

      {/* Marcas — debajo de la respuesta */}
      {showB && (typed || isU) && (
        <div style={{ marginLeft:46, marginTop:10 }}>
          <BrandSection userQ={msg.userQ||""}/>
        </div>
      )}
    </div>
  );
}

function Typing() {
  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
        <Avatar size={36}/>
        <div>
          <div style={{ fontSize:12, fontWeight:700, color:T.text }}>
            Sandy <span style={{ fontSize:10, fontWeight:400, color:T.muted }}>· Técnico HSE</span>
          </div>
          <div style={{ fontSize:9, color:T.green, display:"flex", alignItems:"center", gap:4 }}>
            <span style={{ width:5, height:5, borderRadius:"50%", background:T.green, display:"inline-block", animation:"pulse 1.5s infinite" }}/>
            escribiendo...
          </div>
        </div>
      </div>
      <div style={{
        marginLeft:46,
        background:T.surface,
        border:`1px solid ${T.border}`,
        borderLeft:`3px solid ${T.yellow}`,
        borderRadius:"2px 12px 12px 12px",
        padding:"14px 18px",
        display:"flex", gap:6, alignItems:"center"
      }}>
        {[0,1,2].map(i=>(
          <div key={i} style={{
            width:8, height:8, borderRadius:"50%",
            background:T.muted,
            animation:"bounce 1.3s infinite",
            animationDelay:`${i*0.18}s`
          }}/>
        ))}
      </div>
    </div>
  );
}

// ─── CALIBRACIÓN ──────────────────────────────────────────────────────────────
const EF = { empresa:"", serie:"", modelo:"", gases:"", noCal:"", ultimaCal:"", proximaCal:"" };

function CalibTab({ rol }) {
  const [equipos, setEquipos] = useState(DEMO);
  const [filtro, setFiltro] = useState("todos");
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EF);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    storageGet("swp_equipos").then(d => { if (d?.length) setEquipos(d); });
    const iv = setInterval(()=>{}, 60000);
    return () => clearInterval(iv);
  }, []);
  useEffect(() => { storageSet("swp_equipos", equipos); }, [equipos]);

  const esAdmin = rol==="admin";

  const counts = equipos.reduce((a,e) => {
    const l = sem(diasRestantes(e.proximaCal)).label;
    if (l==="URGENTE"||l==="VENCIDO") a.rojo++;
    else if (l==="PRÓXIMO") a.ambar++;
    else a.verde++;
    return a;
  }, {rojo:0,ambar:0,verde:0});

  const lista = equipos.filter(e => {
    const s = sem(diasRestantes(e.proximaCal));
    const mq = !q || [e.empresa,e.serie,e.modelo,e.gases,e.noCal].join(" ").toLowerCase().includes(q.toLowerCase());
    if (!mq) return false;
    if (filtro==="rojo") return s.label==="URGENTE"||s.label==="VENCIDO";
    if (filtro==="ambar") return s.label==="PRÓXIMO";
    if (filtro==="verde") return s.label==="AL DÍA";
    return true;
  });

  function guardar() {
    if (Object.values(form).some(v=>!v)) return alert("Completa todos los campos.");
    if (editId) {
      setEquipos(eq=>eq.map(e=>e.id===editId?{...form,id:editId}:e));
      setEditId(null);
    } else {
      if (equipos.find(e=>e.serie===form.serie)) return alert("Serie ya registrada.");
      setEquipos(eq=>[...eq,{...form,id:Date.now().toString()}]);
    }
    setForm(EF); setShowForm(false);
  }

  const inp = { background:T.bg, border:`1px solid ${T.border}`, borderRadius:8, padding:"9px 13px", color:T.text, fontSize:13, fontFamily:"inherit", width:"100%", outline:"none" };

  return (
    <div style={{ flex:1, overflowY:"auto", padding:"16px" }}>

      {/* Semáforo resumen */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:16 }}>
        {[
          { key:"rojo",  color:T.red,   label:"Urgente",  sub:"Vence ≤30 días o vencido", count:counts.rojo },
          { key:"ambar", color:T.amber, label:"Próximo",  sub:"Vence en 31–60 días",       count:counts.ambar },
          { key:"verde", color:T.green, label:"Al día",   sub:"Más de 60 días",            count:counts.verde },
        ].map(s => (
          <div key={s.key} onClick={()=>setFiltro(filtro===s.key?"todos":s.key)}
            style={{ background: filtro===s.key?`${s.color}18`:T.surface, border:`1px solid ${filtro===s.key?s.color:T.border}`, borderRadius:12, padding:"14px 10px", textAlign:"center", cursor:"pointer", transition:"all 0.18s" }}>
            <div style={{ fontSize:28, fontWeight:900, color:s.color, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>{s.count}</div>
            <div style={{ fontSize:11, fontWeight:700, color:s.color, marginTop:3 }}>{s.label}</div>
            <div style={{ fontSize:9, color:T.muted, marginTop:2, lineHeight:1.3 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Barra herramientas */}
      <div style={{ display:"flex", gap:8, marginBottom:12 }}>
        <div style={{ flex:1, position:"relative" }}>
          <span style={{ position:"absolute", left:11, top:"50%", transform:"translateY(-50%)", color:T.muted, fontSize:14 }}>⌕</span>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar empresa, serie, modelo..."
            style={{...inp, paddingLeft:30}} />
        </div>
        {esAdmin && (
          <button onClick={()=>{setForm(EF);setEditId(null);setShowForm(v=>!v);}}
            style={{ background:showForm?T.surface:`linear-gradient(135deg,${T.yellow},#D4A900)`, color:showForm?T.muted:"#0A1628", padding:"9px 16px", borderRadius:8, fontSize:12, fontWeight:800, whiteSpace:"nowrap", border:`1px solid ${showForm?T.border:"transparent"}` }}>
            {showForm?"✕ Cancelar":"+ Registrar"}
          </button>
        )}
      </div>

      {/* Filtro activo */}
      {filtro!=="todos" && (
        <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:10 }}>
          <span style={{ fontSize:10, color:T.muted }}>Filtro activo:</span>
          <span style={{ fontSize:10, padding:"2px 10px", borderRadius:20, background:filtro==="rojo"?T.redDim:filtro==="ambar"?T.amberDim:T.greenDim, color:filtro==="rojo"?T.red:filtro==="ambar"?T.amber:T.green, fontWeight:700 }}>
            {filtro==="rojo"?"🔴 Urgente / Vencido":filtro==="ambar"?"🟡 Próximo":"🟢 Al día"}
          </span>
          <button onClick={()=>setFiltro("todos")} style={{ background:"transparent", color:T.muted, fontSize:10, padding:0 }}>Quitar ✕</button>
        </div>
      )}

      {/* Formulario */}
      {showForm && esAdmin && (
        <div style={{ background:T.surface, border:`1px solid ${T.yellow}44`, borderRadius:14, padding:16, marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:800, color:T.yellow, marginBottom:14 }}>{editId?"Editar equipo":"Registrar nuevo equipo"}</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:12 }}>
            {[
              {k:"empresa",    l:"Empresa / Cliente"},
              {k:"serie",      l:"N° de Serie"},
              {k:"modelo",     l:"Modelo"},
              {k:"noCal",      l:"N° Certificado"},
              {k:"gases",      l:"Gases detectados",  full:true},
              {k:"ultimaCal",  l:"Última calibración", type:"date"},
              {k:"proximaCal", l:"Próxima calibración",type:"date"},
            ].map(f=>(
              <div key={f.k} style={f.full?{gridColumn:"1/-1"}:{}}>
                <div style={{ fontSize:9, color:T.muted, marginBottom:5, textTransform:"uppercase", letterSpacing:"1px" }}>{f.l}</div>
                <input type={f.type||"text"} value={form[f.k]} onChange={e=>setForm(v=>({...v,[f.k]:e.target.value}))} style={inp}/>
              </div>
            ))}
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={guardar} style={{ background:`linear-gradient(135deg,${T.green},#10A868)`, color:"#08111E", padding:"9px 20px", borderRadius:8, fontSize:13, fontWeight:800 }}>
              {editId?"Guardar cambios":"Registrar equipo"}
            </button>
            <button onClick={()=>{setShowForm(false);setEditId(null);setForm(EF);}} style={{ background:T.bg, color:T.muted, padding:"9px 14px", borderRadius:8, fontSize:13, border:`1px solid ${T.border}` }}>Cancelar</button>
          </div>
        </div>
      )}

      {/* Lista equipos */}
      {lista.length===0 ? (
        <div style={{ textAlign:"center", padding:"48px 16px", color:T.muted }}>
          <div style={{ fontSize:40, marginBottom:12 }}>📡</div>
          <div style={{ fontSize:14, fontWeight:600 }}>Sin equipos</div>
          <div style={{ fontSize:12, marginTop:4 }}>{esAdmin?"Registra el primero con el botón de arriba.":"Contacta al administrador."}</div>
        </div>
      ) : lista.map(eq => {
        const dias = diasRestantes(eq.proximaCal);
        const s = sem(dias);
        return (
          <div key={eq.id} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, marginBottom:10, overflow:"hidden", display:"flex" }}>
            {/* Barra lateral semáforo — FIRMA VISUAL */}
            <div style={{ width:4, background:s.color, flexShrink:0, boxShadow:`0 0 8px ${s.color}66` }}/>
            <div style={{ flex:1, padding:"14px 14px 12px" }}>
              {/* Fila superior */}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:8 }}>
                <div>
                  <div style={{ fontSize:15, fontWeight:800, color:T.text, marginBottom:1 }}>{eq.modelo}</div>
                  <div style={{ fontSize:11, color:T.muted }}>{eq.serie}</div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontSize:20, fontWeight:900, color:s.color, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>{dias<0?`−${Math.abs(dias)}`:`${dias}`}</div>
                    <div style={{ fontSize:9, color:s.color, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.5px" }}>días</div>
                  </div>
                  <span style={{ fontSize:10, fontWeight:700, padding:"3px 9px", borderRadius:20, background:s.bg, color:s.color, border:`1px solid ${s.color}55` }}>{s.label}</span>
                </div>
              </div>
              {/* Datos */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"4px 16px", marginBottom:esAdmin?10:0 }}>
                {[
                  {l:"Empresa",    v:eq.empresa},
                  {l:"Cert.",      v:eq.noCal},
                  {l:"Gases",      v:eq.gases,      full:true},
                  {l:"Últ. cal.",  v:fmtFecha(eq.ultimaCal)},
                  {l:"Próx. cal.", v:fmtFecha(eq.proximaCal), color:s.color},
                ].map((f,i)=>(
                  <div key={i} style={f.full?{gridColumn:"1/-1"}:{}}>
                    <span style={{ fontSize:10, color:T.muted }}>{f.l}: </span>
                    <span style={{ fontSize:11, color:f.color||T.text, fontWeight:f.color?700:400 }}>{f.v}</span>
                  </div>
                ))}
              </div>
              {esAdmin && (
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={()=>{setForm({...eq});setEditId(eq.id);setShowForm(true);window.scrollTo(0,0);}}
                    style={{ background:T.surfaceHi, color:T.muted, padding:"5px 12px", borderRadius:6, fontSize:11, border:`1px solid ${T.border}` }}>✏️ Editar</button>
                  <button onClick={()=>{if(confirm("¿Eliminar este equipo?"))setEquipos(e=>e.filter(x=>x.id!==eq.id));}}
                    style={{ background:T.redDim, color:T.red, padding:"5px 12px", borderRadius:6, fontSize:11, border:`1px solid ${T.red}33` }}>🗑 Eliminar</button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {!esAdmin && lista.length>0 && <div style={{ textAlign:"center", fontSize:10, color:T.dim, padding:"8px 0 4px" }}>Vista de solo lectura · Contacta al administrador para cambios</div>}
    </div>
  );
}

// ─── REFERENCIA ───────────────────────────────────────────────────────────────
const NORMAS = [
  {l:"Respiración",       v:"OSHA 29 CFR 1910.134", en:"EN 529 / EN 132"},
  {l:"EPP Costa Rica/LA", v:"NOM-017-STPS-2008",    en:"EN 340"},
  {l:"Alturas",           v:"NOM-009 / ANSI Z359",  en:"EN 363 / EN 361"},
  {l:"Eléctrico",         v:"NFPA 70E / ASTM D120", en:"EN 60903"},
  {l:"Ocular",            v:"ANSI Z87.1",            en:"EN 166 / EN 169"},
  {l:"Detectores gases",  v:"ISA-12.13.01 / UL 2075",en:"EN 60079-29-1"},
  {l:"Calzado",           v:"ASTM F2413",            en:"EN ISO 20345"},
  {l:"Guantes químicos",  v:"ASTM F739",             en:"EN 374"},
  {l:"Trajes químicos",   v:"NFPA 1991/1992",        en:"EN 943 / EN 14605"},
  {l:"Esp. confinados",   v:"OSHA 29 CFR 1910.146",  en:"EN 15614"},
];

const EPP_REF = [
  {l:"Alturas",          v:"Arnés ANSI Z359 + casco clase E"},
  {l:"Químico",          v:"Tyvek A/B/C + respirador full-face"},
  {l:"Soldadura",        v:"Careta DIN 11-13 + guantes carnaza"},
  {l:"Eléctrico",        v:"Guantes dieléctricos clase 00-4"},
  {l:"Espacio confinado",v:"SCBA/SAR + arnés rescate + multigas"},
  {l:"Ruido",            v:"Tapones NRR 33 u orejeras"},
];

const DETECT_REF = [
  {l:"CO",               v:"Dräger X-am 2500 · IGD Gas-Pro",  alarm:"25 ppm TWA"},
  {l:"H2S",              v:"Dräger X-am 5000 · Pac 8500",     alarm:"1 ppm TWA ⚠️"},
  {l:"O₂",               v:"Dräger X-am 2500 multigas",       alarm:"<19.5% / >23.5%"},
  {l:"LEL/Inflamables",  v:"Dräger X-am 5600",                alarm:"10% acción / 20% evacuar"},
  {l:"Cl₂",              v:"Dräger Pac 7000",                 alarm:"0.5 ppm TWA"},
  {l:"NH₃",              v:"Dräger X-am 5000",                alarm:"25 ppm TWA"},
  {l:"Multigas 4-en-1",  v:"Dräger X-am 2500",               alarm:"CO+H2S+O2+LEL"},
];

function RefSection({ title, color, items, onQuery, type }) {
  return (
    <div style={{ background:T.surface, border:`1px solid ${color}22`, borderRadius:14, marginBottom:12, overflow:"hidden" }}>
      <div style={{ padding:"12px 16px", background:`${color}12`, borderBottom:`1px solid ${color}22`, display:"flex", alignItems:"center", gap:8 }}>
        <div style={{ width:3, height:18, borderRadius:2, background:color, flexShrink:0 }}/>
        <span style={{ fontWeight:800, color:color, fontSize:13, letterSpacing:"-0.3px" }}>{title}</span>
      </div>
      {items.map((item,i)=>(
        <div key={i} onClick={()=>onQuery(item,type)}
          style={{ padding:"10px 16px", borderBottom:i<items.length-1?`1px solid ${T.bg}`:""  , cursor:"pointer", transition:"background 0.12s" }}
          onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHi}
          onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8 }}>
            <span style={{ color:T.muted, fontSize:12, flexShrink:0 }}>{item.l}</span>
            <div style={{ textAlign:"right" }}>
              <div style={{ color:T.text, fontSize:12, fontWeight:600 }}>{item.v}</div>
              {item.alarm && <div style={{ fontSize:10, color:T.amber, marginTop:2 }}>Alarma: {item.alarm}</div>}
              {item.en && <div style={{ fontSize:9, padding:"1px 7px", borderRadius:8, background:"#1E40AF22", color:"#60A5FA", border:"1px solid #1E40AF33", display:"inline-block", marginTop:3 }}>🇪🇺 {item.en}</div>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── APP ──────────────────────────────────────────────────────────────────────
// ─── TRIAL DE 5 DÍAS ─────────────────────────────────────────────────────────
const TRIAL_DAYS = 5;
const TRIAL_KEY  = "ais_trial_start";

function useTrial() {
  const [status, setStatus] = useState(null); // null | "active" | "expired"
  const [daysLeft, setDaysLeft] = useState(TRIAL_DAYS);

  useEffect(() => {
    storageGet(TRIAL_KEY).then(data => {
      if (!data) {
        // Primera vez — activar trial
        const start = Date.now();
        storageSet(TRIAL_KEY, { start });
        setDaysLeft(TRIAL_DAYS);
        setStatus("active");
      } else {
        const elapsed = (Date.now() - data.start) / (1000 * 60 * 60 * 24);
        const left = Math.max(0, Math.ceil(TRIAL_DAYS - elapsed));
        setDaysLeft(left);
        setStatus(left > 0 ? "active" : "expired");
      }
    });
  }, []);

  return { status, daysLeft };
}

function TrialBadge({ daysLeft }) {
  const color = daysLeft <= 1 ? T.red : daysLeft <= 2 ? T.amber : T.green;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:5, background:`${color}18`, border:`1px solid ${color}44`, borderRadius:20, padding:"3px 10px" }}>
      <div style={{ width:6, height:6, borderRadius:"50%", background:color, animation: daysLeft<=1?"pulse 1s infinite":"none" }}/>
      <span style={{ fontSize:9, fontWeight:700, color, letterSpacing:"0.5px" }}>
        {daysLeft === 1 ? "ÚLTIMO DÍA" : `${daysLeft} días de prueba`}
      </span>
    </div>
  );
}

function ExpiredScreen() {
  return (
    <div style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:32, textAlign:"center" }}>
      <div style={{ fontSize:56, marginBottom:16 }}>🔒</div>
      <div style={{ fontSize:20, fontWeight:900, color:T.text, marginBottom:8, letterSpacing:"-0.5px" }}>
        Tu prueba gratuita terminó
      </div>
      <div style={{ fontSize:13, color:T.muted, lineHeight:1.6, marginBottom:28, maxWidth:280 }}>
        Esperamos que hayas visto el valor de All in Safety. Para seguir accediendo a Sandy y todas las funciones, activa tu plan.
      </div>

      {/* Planes */}
      <div style={{ width:"100%", display:"flex", flexDirection:"column", gap:10, marginBottom:24 }}>
        {[
          { label:"Técnico independiente", price:"$20", period:"/mes", color:T.blue, desc:"1 usuario · Consultas ilimitadas · Calibración" },
          { label:"Empresa / PYME",        price:"$80", period:"/mes", color:T.yellow, desc:"Hasta 10 usuarios · Todo incluido", highlight:true },
          { label:"Enterprise",            price:"$300",period:"/mes", color:T.green, desc:"Usuarios ilimitados · Marcas + Tienda + Charlas" },
        ].map((p,i) => (
          <div key={i} style={{
            background: p.highlight ? `${p.color}15` : T.surface,
            border: `1px solid ${p.highlight ? p.color : T.border}`,
            borderRadius:12, padding:"14px 16px",
            display:"flex", justifyContent:"space-between", alignItems:"center",
          }}>
            <div style={{ textAlign:"left" }}>
              <div style={{ fontSize:13, fontWeight:700, color: p.highlight ? p.color : T.text }}>{p.label}</div>
              <div style={{ fontSize:10, color:T.muted, marginTop:2 }}>{p.desc}</div>
            </div>
            <div style={{ textAlign:"right", flexShrink:0, marginLeft:12 }}>
              <span style={{ fontSize:18, fontWeight:900, color:p.color }}>{p.price}</span>
              <span style={{ fontSize:10, color:T.muted }}>{p.period}</span>
            </div>
          </div>
        ))}
      </div>

      <a href="mailto:hola@allinsafety.app?subject=Quiero activar All in Safety" style={{
        background: `linear-gradient(135deg,${T.yellow},#C8A000)`,
        color:"#08111E", padding:"14px 32px", borderRadius:12,
        fontSize:14, fontWeight:800, textDecoration:"none",
        display:"block", width:"100%", boxSizing:"border-box",
      }}>
        Activar mi plan →
      </a>
      <p style={{ fontSize:10, color:T.dim, marginTop:12 }}>
        Escribinos a hola@allinsafety.app · Respondemos en menos de 24h
      </p>
    </div>
  );
}

export default function App() {
  const { status, daysLeft } = useTrial();

  // ── Estado — todos los hooks ANTES de cualquier return condicional ──
  const [msgs, setMsgs] = useState([{
    role:"assistant",
    content:"Hola, soy Sandy. Llevo más de 10 años trabajando en seguridad industrial, EPP y detección de gases Dräger e IGD en Costa Rica y Latam.\n\nContame qué trabajo van a hacer o a qué riesgo se expone tu equipo. Si necesito más detalles para darte la recomendación correcta, te voy a preguntar — acá no se adivina cuando se trata de seguridad.\n\n⚠️ La seguridad de las personas siempre va primero.",
  }]);
  const [input, setInput]   = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab]       = useState("chat");
  const [rol, setRol]       = useState("usuario");
  const endRef = useRef(null);

  useEffect(()=>{ endRef.current?.scrollIntoView({behavior:"smooth"}); },[msgs,loading]);

  // ── Returns condicionales DESPUÉS de todos los hooks ──
  if (status === null) return (
    <div style={{ height:"100vh", background:T.bg, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{`@keyframes pulse{0%,100%{opacity:0.4;transform:scale(0.85)}50%{opacity:1;transform:scale(1)}}`}</style>
      <div style={{ textAlign:"center" }}>
        <div style={{ fontSize:40, marginBottom:16 }}>🛡️</div>
        <div style={{ width:8, height:8, borderRadius:"50%", background:T.yellow, animation:"pulse 1s infinite", margin:"0 auto" }}/>
      </div>
    </div>
  );

  if (status === "expired") return (
    <div style={{ height:"100vh", background:T.bg, fontFamily:"'DM Sans','Inter',-apple-system,sans-serif", color:T.text, display:"flex", flexDirection:"column", overflow:"hidden" }}>
      <style>{`@keyframes pulse{0%,100%{opacity:0.4;transform:scale(0.85)}50%{opacity:1;transform:scale(1)}}*{box-sizing:border-box;margin:0;padding:0}`}</style>
      <div style={{ background:T.surface, borderBottom:`1px solid ${T.border}`, padding:"12px 16px", display:"flex", alignItems:"center", gap:10 }}>
        <div style={{ width:38, height:38, borderRadius:10, background:`linear-gradient(135deg,${T.yellow},#C8A000)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>🛡</div>
        <div>
          <div style={{ fontSize:16, fontWeight:900 }}>All in <span style={{ color:T.yellow }}>Safety</span></div>
          <div style={{ fontSize:9, color:T.muted, textTransform:"uppercase", letterSpacing:"1.5px" }}>Prueba finalizada</div>
        </div>
      </div>
      <ExpiredScreen/>
    </div>
  );

  async function send(text) {
    const t = text||input.trim();
    if (!t||loading) return;
    setInput("");
    const next = [...msgs,{role:"user",content:t}];
    setMsgs(next); setLoading(true);
    try {
      const apiMsgs = next.map(m=>({role:m.role,content:m.content}));
      let r = await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          model:"claude-sonnet-4-6", max_tokens:1500, system:SYS,
          tools:[{ type:"web_search_20250305", name:"web_search" }],
          messages: apiMsgs
        })
      });
      let d = await r.json();
      if (d.stop_reason==="tool_use") {
        const tu = d.content.find(b=>b.type==="tool_use");
        const msgsConTool = [
          ...apiMsgs,
          {role:"assistant", content:d.content},
          ...(tu?[{role:"user",content:[{type:"tool_result",tool_use_id:tu.id,content:"Búsqueda completada"}]}]:[])
        ];
        r = await fetch("https://api.anthropic.com/v1/messages",{
          method:"POST", headers:{"Content-Type":"application/json"},
          body: JSON.stringify({
            model:"claude-sonnet-4-6", max_tokens:1500, system:SYS,
            tools:[{ type:"web_search_20250305", name:"web_search" }],
            messages: msgsConTool
          })
        });
        d = await r.json();
      }
      const reply = d.content?.filter(b=>b.type==="text").map(b=>b.text).join("") || "Sin respuesta.";
      setMsgs([...next,{role:"assistant",content:reply,userQ:t}]);
    } catch(e) {
      setMsgs([...next,{role:"assistant",content:"❌ Error de conexión. Intenta de nuevo."}]);
    }
    setLoading(false);
  }

  function refQuery(item, type) {
    setTab("chat");
    setTimeout(()=>{
      const q = type==="norma"
        ? `Explícame la norma ${item.v}${item.en?" y su equivalente EN "+item.en:""} para ${item.l}`
        : type==="detector"
        ? `Dime más sobre ${item.v} para detectar ${item.l}. Límites de alarma y cuándo usarlo.`
        : `¿Qué EPP completo necesito para ${item.l}? Incluye modelos y normas.`;
      send(q);
    },100);
  }

  const TABS = [
    {id:"chat",  icon:"💬", label:"Consultar"},
    {id:"calib", icon:"📡", label:"Calibración"},
    {id:"ref",   icon:"📋", label:"Referencia"},
  ];

  return (
    <div style={{ height:"100vh", background:T.bg, fontFamily:"'DM Sans','Inter',-apple-system,sans-serif", color:T.text, display:"flex", flexDirection:"column", overflow:"hidden" }}>
      <style>{`
        @keyframes bounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-5px)}}
        @keyframes pulse{0%,100%{opacity:0.4;transform:scale(0.85)}50%{opacity:1;transform:scale(1)}}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:3px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:${T.border};border-radius:3px}
        input,textarea{outline:none;font-family:inherit}button{cursor:pointer;border:none;font-family:inherit}
        input::placeholder,textarea::placeholder{color:${T.muted}}
      `}</style>

      {/* Header */}
      <div style={{ background:T.surface, borderBottom:`1px solid ${T.border}`, padding:"12px 16px", display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
        <div style={{ width:38, height:38, borderRadius:10, background:`linear-gradient(135deg,${T.yellow},#C8A000)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, boxShadow:`0 4px 14px ${T.yellow}44`, flexShrink:0 }}>🛡</div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:16, fontWeight:900, letterSpacing:"-0.5px" }}>
            SafeWork<span style={{ color:T.yellow }}> Pro</span>
          </div>
          <div style={{ fontSize:9, color:T.muted, textTransform:"uppercase", letterSpacing:"1.5px", marginTop:1 }}>Seguridad Industrial · CR & Latam</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
          <TrialBadge daysLeft={daysLeft}/>
          <div style={{ display:"flex", background:T.bg, borderRadius:20, border:`1px solid ${T.border}`, overflow:"hidden" }}>
            {["usuario","admin"].map(r=>(
              <button key={r} onClick={()=>setRol(r)} style={{
                padding:"5px 11px", fontSize:10, fontWeight:700,
                background: rol===r ? (r==="admin"?T.yellow:T.blue) : "transparent",
                color: rol===r ? (r==="admin"?"#08111E":T.bg) : T.muted,
                transition:"all 0.18s",
              }}>
                {r==="admin"?"Admin":"Usuario"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ flex:1, overflow:"hidden", display:"flex", flexDirection:"column" }}>

        {/* ── CHAT ── */}
        {tab==="chat" && (
          <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
            {/* Quick buttons — compactos, scroll horizontal */}
            <div style={{ padding:"6px 14px", borderBottom:`1px solid ${T.border}`, flexShrink:0, overflowX:"auto" }}>
              <div style={{ display:"flex", gap:6, width:"max-content" }}>
                {QUICK.map((s,i)=>(
                  <button key={i} onClick={()=>send(s.q)} style={{ background:T.surface, color:T.muted, border:`1px solid ${T.border}`, padding:"4px 10px", borderRadius:20, fontSize:10, fontWeight:600, transition:"all 0.15s", whiteSpace:"nowrap" }}
                    onMouseEnter={e=>{e.currentTarget.style.background=T.yellow;e.currentTarget.style.color="#08111E";e.currentTarget.style.borderColor=T.yellow;}}
                    onMouseLeave={e=>{e.currentTarget.style.background=T.surface;e.currentTarget.style.color=T.muted;e.currentTarget.style.borderColor=T.border;}}>
                    {s.icon} {s.label}
                  </button>
                ))}
              </div>
            </div>
            {/* Messages — área máxima */}
            <div style={{ flex:1, overflowY:"auto", padding:"14px 14px" }}>
              {msgs.map((m,i)=><Msg key={i} msg={m} isLatest={i===msgs.length-1}/>)}
              {loading && <Typing/>}
              <div ref={endRef}/>
            </div>
            {/* Input — compacto, 1 línea */}
            <div style={{ padding:"8px 14px", background:T.surface, borderTop:`1px solid ${T.border}`, display:"flex", gap:8, alignItems:"center", flexShrink:0 }}>
              <textarea value={input} onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}}
                placeholder="Preguntale a Sandy..." rows={1}
                style={{ flex:1, background:T.bg, border:`1px solid ${T.border}`, borderRadius:20, padding:"9px 14px", color:T.text, fontSize:13, resize:"none", lineHeight:1.4, maxHeight:80, overflowY:"auto" }}/>
              <button onClick={()=>send()} disabled={loading||!input.trim()}
                style={{ width:38, height:38, borderRadius:"50%", flexShrink:0, background: loading||!input.trim()?T.dim:`linear-gradient(135deg,${T.yellow},#C8A000)`, color: loading||!input.trim()?T.muted:"#08111E", fontSize:16, display:"flex", alignItems:"center", justifyContent:"center", transition:"all 0.18s", fontWeight:900 }}>
                ↑
              </button>
            </div>
          </div>
        )}

        {/* ── CALIBRACIÓN ── */}
        {tab==="calib" && (
          <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
            <div style={{ padding:"12px 16px", borderBottom:`1px solid ${T.border}`, flexShrink:0, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <div style={{ fontSize:13, fontWeight:800 }}>Control de Calibración</div>
                <div style={{ fontSize:10, color:T.muted, marginTop:1 }}>Vencimientos en tiempo real</div>
              </div>
              <span style={{ fontSize:9, fontWeight:700, padding:"3px 10px", borderRadius:20, background:rol==="admin"?`${T.yellow}22`:`${T.blue}22`, color:rol==="admin"?T.yellow:T.blue, border:`1px solid ${rol==="admin"?T.yellow:T.blue}44` }}>
                {rol==="admin"?"👤 Admin":"👁 Solo lectura"}
              </span>
            </div>
            <CalibTab rol={rol}/>
          </div>
        )}

        {/* ── REFERENCIA ── */}
        {tab==="ref" && (
          <div style={{ flex:1, overflowY:"auto", padding:"14px" }}>
            <p style={{ fontSize:11, color:T.muted, marginBottom:14 }}>Toca cualquier fila para abrir en el chat con consulta detallada.</p>
            <RefSection title="EPP por tipo de riesgo"        color={T.yellow} items={EPP_REF}    onQuery={refQuery} type="epp"/>
            <RefSection title="Detectores por gas"            color={T.blue}   items={DETECT_REF} onQuery={refQuery} type="detector"/>
            {/* Normas — con aviso de verificación en vivo */}
            <div style={{ background:`${T.green}12`, border:`1px solid ${T.green}33`, borderRadius:10, padding:"10px 14px", marginBottom:10, display:"flex", gap:10, alignItems:"flex-start" }}>
              <span style={{ fontSize:16, flexShrink:0 }}>🔄</span>
              <div>
                <div style={{ fontSize:11, fontWeight:700, color:T.green }}>Normas verificadas en tiempo real</div>
                <div style={{ fontSize:10, color:T.muted, marginTop:2, lineHeight:1.4 }}>Al tocar cualquier norma, el asistente consulta su versión vigente en vivo antes de responder. Las normas cambian — siempre verás la más reciente.</div>
              </div>
            </div>
            <RefSection title="Normas · Americana primaria + EN alternativa" color={T.green} items={NORMAS} onQuery={refQuery} type="norma"/>
            <div style={{ textAlign:"center", padding:"10px 0 4px", fontSize:9, color:T.dim }}>
              SafeWork Pro v1.0 · CR & Latam · Normas verificadas en tiempo real · Referencias base sujetas a actualización
            </div>
          </div>
        )}
      </div>

      {/* Bottom nav */}
      <div style={{ background:T.surface, borderTop:`1px solid ${T.border}`, display:"flex", flexShrink:0 }}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{
            flex:1, padding:"11px 0", background:"transparent",
            color: tab===t.id ? T.yellow : T.muted,
            borderTop: tab===t.id ? `2px solid ${T.yellow}` : "2px solid transparent",
            display:"flex", flexDirection:"column", alignItems:"center", gap:3, transition:"all 0.15s",
          }}>
            <span style={{ fontSize:18 }}>{t.icon}</span>
            <span style={{ fontSize:9, fontWeight:700, letterSpacing:"0.5px", textTransform:"uppercase" }}>{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
