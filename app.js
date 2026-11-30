(() => {
  "use strict";
  const cfg = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);
  const state = { client:null, user:null, isAdmin:false, profileId:null, discordId:null, orgs:[], news:[], content:{}, currentOrg:null, orgTab:"overview" };
  let pendingRobloxCode = "";
  const titles = {home:["Bienvenido","Centro de organizaciones y sistemas del servidor."],profile:["Mi perfil","Vinculación de Roblox."],organizations:["Organizaciones","Directorio oficial."],announcements:["Anuncios oficiales","Comunicados de la comunidad."],admin:["Panel administrativo","Administración central."],members:["Miembros y permisos","Control de acceso."],"organization":["Panel de organización","Espacio privado de la organización."]};
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast = m => { $("toast").textContent=m; $("toast").classList.remove("hidden"); setTimeout(()=>$("toast").classList.add("hidden"),2800); };
  const notice = m => { $("notice").textContent=m; $("notice").classList.remove("hidden"); };
  const clearNotice = () => $("notice").classList.add("hidden");
  const errText = e => e?.message || String(e);
  function go(view) {
    if(view==="profile"&&!state.user) return notice("Inicia sesión con Discord para acceder a tu perfil.");
    if(["admin","members"].includes(view)&&!state.isAdmin) return notice("No tienes autorización para acceder a este módulo.");
    if(!$("view-"+view)) return;
    document.querySelectorAll(".view").forEach(x=>x.classList.add("hidden"));
    $("view-"+view).classList.remove("hidden");
    document.querySelectorAll(".nav[data-view]").forEach(x=>x.classList.toggle("active",x.dataset.view===view));
    $("pageTitle").textContent=titles[view]?.[0]||"Mundo Ilegal"; $("pageSubtitle").textContent=titles[view]?.[1]||"";
    clearNotice();
  }
  document.querySelectorAll(".nav[data-view]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
  document.querySelectorAll(".admin-tab").forEach(b=>b.addEventListener("click",()=>{
    if(!requireAdmin()) return;
    document.querySelectorAll(".admin-tab").forEach(x=>x.classList.toggle("active",x===b));
    document.querySelectorAll(".admin-pane").forEach(x=>x.classList.add("hidden"));
    $("admin-"+b.dataset.adminTab).classList.remove("hidden");
  }));
  function adminUI(){
    document.querySelectorAll(".admin-only").forEach(x=>x.classList.toggle("hidden",!state.isAdmin));
    $("rolePill").textContent=state.isAdmin?"ADMINISTRADOR":state.user?"USUARIO":"VISITANTE";
    $("loginBtn").classList.toggle("hidden",!!state.user); $("logoutBtn").classList.toggle("hidden",!state.user);
    $("authLabel").textContent=state.user?(state.user.user_metadata?.global_name||state.user.user_metadata?.full_name||state.user.email||"Sesión activa"):"Sesión no iniciada";
  }
  async function ensureProfile(user){
    if(!user){state.profileId=null;state.discordId=null;return null;}
    const {data:discordId,error}=await state.client.rpc("current_discord_id");
    if(error) throw error; if(!discordId) throw new Error("Primero vincula y verifica tu cuenta de Roblox.");
    const md=user.user_metadata||{};
    const {data,error:pe}=await state.client.from("profiles").upsert({id:user.id,discord_user_id:String(discordId),display_name:md.global_name||md.full_name||md.name||"Usuario",avatar_url:md.avatar_url||md.picture||null},{onConflict:"id"}).select("id,discord_user_id").single();
    if(pe) throw pe; state.profileId=data.id; state.discordId=data.discord_user_id; return data.id;
  }
  async function loadData(){
    const [o,n,c]=await Promise.all([
      state.client.from("organizations").select("*").order("created_at",{ascending:false}),
      state.client.from("announcements").select("*").eq("enabled",true).order("created_at",{ascending:false}),
      state.client.from("app_settings").select("key,value")
    ]);
    if(o.error) throw o.error; state.orgs=o.data||[]; state.news=n.error?[]:(n.data||[]); state.content={}; (c.data||[]).forEach(x=>state.content[x.key]=x.value); render();
  }
  function orgCard(o){return `<article class="org-card org-card-open" data-open-org="${esc(o.id)}" role="button" tabindex="0"><div class="org-cover">${o.logo_url?`<img src="${esc(o.logo_url)}" alt="Logo de ${esc(o.name)}">`:"LF"}</div><div class="org-info"><h3>${esc(o.name)}</h3><p>${esc(o.description||"Información próximamente.")}</p><span class="tag">${esc(o.category||"ORGANIZACIÓN")}</span><p class="org-enter-hint">ENTRAR A LA ORGANIZACIÓN →</p></div></article>`;}
  function render(){
    $("brandName").textContent=state.content.site_name||"LA FONDA COLOMBIANA";
    $("welcomeTitle").textContent=state.content.welcome_title||"Una ciudad. Muchas historias.";
    $("welcomeText").textContent=state.content.welcome_text||"Consulta las organizaciones registradas y accede a los espacios autorizados de tu grupo.";
    const visible=state.orgs.filter(x=>x.status!=="inactive");
    $("statOrgs").textContent=visible.length; $("statNews").textContent=state.news.length;
    $("homeOrganizations").innerHTML=visible.length?visible.slice(0,3).map(orgCard).join():'<div class="callout">Aún no hay organizaciones publicadas.</div>';
    $("organizationGrid").innerHTML=visible.length?visible.map(orgCard).join():'<div class="callout">Aún no hay organizaciones publicadas.</div>';
    $("announcementList").innerHTML=state.news.length?state.news.map(n=>`<article class="callout"><b>${esc(n.title)}</b><p>${esc(n.content)}</p></article>`).join():'<div class="callout">No hay anuncios activos.</div>';
    $("adminOrgCount").textContent=state.orgs.length; $("adminNewsCount").textContent=state.news.length;
    $("adminOrgList").innerHTML=state.orgs.map(o=>`<div class="admin-row"><div><b>${esc(o.name)}</b><small>${esc(o.category||"Sin categoría")} · ${o.status==="inactive"?"Oculta":"Visible"}</small></div><div class="row-actions"><button class="small-btn" data-edit-org="${o.id}">Editar</button><button class="small-btn delete" data-delete-org="${o.id}">Eliminar</button></div></div>`).join("")||'<p class="muted">Todavía no hay organizaciones.</p>';
    $("adminNewsList").innerHTML=state.news.map(n=>`<div class="admin-row"><b>${esc(n.title)}</b><button class="small-btn delete" data-delete-news="${n.id}">Desactivar</button></div>`).join("")||'<p class="muted">No hay anuncios activos.</p>';
    $("supabaseStatus").textContent="Conectado";
    $("cfgSiteName").value=state.content.site_name||"LA FONDA COLOMBIANA RP"; $("cfgWelcomeTitle").value=state.content.welcome_title||"Una ciudad. Muchas historias."; $("cfgWelcomeText").value=state.content.welcome_text||"Consulta las organizaciones registradas y accede a los espacios autorizados de tu grupo."; $("cfgHeroImage").value=state.content.hero_image||""; $("cfgAccent").value=state.content.accent||"#39e879";
  }
  function requireAdmin(){if(!state.isAdmin){notice("Tu cuenta no tiene permisos de administrador.");return false;}clearNotice();return true;}
  async function callRobloxFunction(payload){
    const {data,error}=await state.client.functions.invoke("roblox-link",{body:payload});
    if(error){let d={};try{if(error.context)d=await error.context.json();}catch(_){}const e=new Error(d.message||d.error||error.message);e.code=d.error||"";throw e;}return data;
  }
  $("robloxGenerate").addEventListener("click",async()=>{
    if(!state.user)return $("robloxStatus").textContent="Primero inicia sesión con Discord.";
    const b=$("robloxGenerate");b.disabled=true;$("robloxStatus").textContent="Generando código...";
    try{const d=await callRobloxFunction({action:"start"});if(d.error==="already_linked"){ $("robloxStatus").textContent="Tu Roblox ya está vinculado: "+d.username;$("robloxForm").classList.add("hidden");return;}if(!d.success)throw new Error(d.message||d.error);pendingRobloxCode=d.code;$("robloxCode").textContent=d.code;$("robloxCodeArea").classList.remove("hidden");$("robloxStatus").textContent="Tienes 15 minutos para verificarlo.";}catch(e){$("robloxStatus").textContent="Error: "+errText(e);}finally{b.disabled=false;}
  });
  $("robloxVerify").addEventListener("click",async()=>{
    if(!state.user)return;const username=$("robloxUsername").value.trim();if(!username||!pendingRobloxCode)return $("robloxStatus").textContent="Escribe tu usuario y genera un código.";
    const b=$("robloxVerify");b.disabled=true;$("robloxStatus").textContent="Verificando...";
    try{const d=await callRobloxFunction({action:"verify",username,code:pendingRobloxCode});if(!d.success)throw new Error(d.message||d.error);pendingRobloxCode="";$("robloxStatus").textContent="Cuenta vinculada: "+d.username;$("robloxForm").classList.add("hidden");await ensureProfile(state.user);toast("Roblox vinculado correctamente.");}catch(e){$("robloxStatus").textContent="Error: "+errText(e);}finally{b.disabled=false;}
  });
  $("loginBtn").onclick=async()=>{const {error}=await state.client.auth.signInWithOAuth({provider:"discord",options:{redirectTo:location.origin}});if(error)notice(error.message);};
  $("logoutBtn").onclick=async()=>{await state.client.auth.signOut();location.reload();};
  $("newOrgBtn").onclick=()=>{if(!requireAdmin())return;$("orgForm").reset();$("orgId").value="";$("orgEditorTitle").textContent="Nueva organización";$("orgEditor").classList.remove("hidden");};
  $("cancelOrgBtn").onclick=()=>$("orgEditor").classList.add("hidden");
  $("orgForm").onsubmit=async e=>{
    e.preventDefault();if(!requireAdmin())return;const id=$("orgId").value,leader=$("orgLeaderDiscord").value.trim();
    if(!/^[0-9]{17,20}$/.test(leader))return notice("El ID de Discord debe tener entre 17 y 20 números.");
    let profile;try{profile=await ensureProfile(state.user);}catch(x){return notice(errText(x));}
    const {data:verified,error:ve}=await state.client.rpc("is_verified_discord",{p_discord_id:leader});if(ve)return notice(ve.message);if(verified!==true)return notice("El líder no tiene Discord y Roblox verificados.");
    const row={name:$("orgName").value.trim(),category:$("orgCategory").value.trim(),logo_url:$("orgLogo").value.trim()||null,leader_discord_id:leader,status:$("orgStatus").value,description:$("orgDescription").value.trim()};
    const q=id?state.client.from("organizations").update(row).eq("id",id):state.client.from("organizations").insert({...row,created_by:profile});
    const {error}=await q;if(error)return notice(error.message);$("orgEditor").classList.add("hidden");await loadData();toast("Organización guardada.");
  };
  $("adminOrgList").addEventListener("click",async e=>{
    const edit=e.target.closest("[data-edit-org]"),del=e.target.closest("[data-delete-org]");
    if(edit){if(!requireAdmin())return;const o=state.orgs.find(x=>String(x.id)===edit.dataset.editOrg);if(!o)return;$("orgId").value=o.id;$("orgName").value=o.name||"";$("orgCategory").value=o.category||"";$("orgLogo").value=o.logo_url||"";$("orgLeaderDiscord").value=o.leader_discord_id||"";$("orgStatus").value=o.status||"active";$("orgDescription").value=o.description||"";$("orgEditorTitle").textContent="Editar organización";$("orgEditor").classList.remove("hidden");}
    if(del&&requireAdmin()&&confirm("¿Eliminar esta organización y sus datos relacionados?")){const {error}=await state.client.from("organizations").delete().eq("id",del.dataset.deleteOrg);if(error)notice(error.message);else{await loadData();toast("Organización eliminada.");}}
  });
  $("contentForm").onsubmit=async e=>{e.preventDefault();if(!requireAdmin())return;const vals={site_name:$("cfgSiteName").value,welcome_title:$("cfgWelcomeTitle").value,welcome_text:$("cfgWelcomeText").value,hero_image:$("cfgHeroImage").value,accent:$("cfgAccent").value};for(const [key,value] of Object.entries(vals)){const {error}=await state.client.from("app_settings").upsert({key,value},{onConflict:"key"});if(error)return notice(error.message);}await loadData();toast("Contenido actualizado.");};
  $("newNewsBtn").onclick=()=>{if(!requireAdmin())return;$("newsForm").reset();$("newsEditor").classList.remove("hidden");};
  $("cancelNewsBtn").onclick=()=>$("newsEditor").classList.add("hidden");
  $("newsForm").onsubmit=async e=>{e.preventDefault();if(!requireAdmin())return;const {error}=await state.client.from("announcements").insert({title:$("newsTitle").value.trim(),content:$("newsBody").value.trim(),image_url:$("newsImage").value.trim()||null,enabled:true});if(error)return notice(error.message);$("newsEditor").classList.add("hidden");await loadData();toast("Anuncio publicado.");};
  $("adminNewsList").addEventListener("click",async e=>{const b=e.target.closest("[data-delete-news]");if(b&&requireAdmin()&&confirm("¿Desactivar este anuncio?")){const {error}=await state.client.from("announcements").update({enabled:false}).eq("id",b.dataset.deleteNews);if(error)notice(error.message);else{await loadData();toast("Anuncio desactivado.");}}});
  async function canOpenOrg(org){
    if(state.isAdmin)return true;if(!state.user)return false;
    const {data:lead,error:le}=await state.client.rpc("get_organization_lead",{p_org_id:org.id});if(le)throw le;if(lead===true)return true;
    const {data:member,error:me}=await state.client.rpc("is_organization_member",{p_org_id:org.id});if(me)throw me;return member===true;
  }
  const modules=[["overview","Resumen"],["members","Miembros"],["ranks","Rangos"],["inventory","Inventario"],["safehouses","Caletas"],["activities","Actividades"],["territories","Territorios"],["wars","Guerras"],["shipments","Cargamentos"],["audit","Historial"]];
  const moduleTables={members:"organization_members",ranks:"organization_ranks",inventory:"organization_inventory",safehouses:"organization_safehouses",activities:"organization_activities",territories:"organization_territories",shipments:"organization_shipments",audit:"organization_audit_logs"};
  function renderRows(rows){if(!rows?.length)return '<div class="callout">Todavía no hay registros en este módulo.</div>';return `<div class="org-data-list">${rows.map(row=>`<article class="callout"><b>${esc(row.name||row.member_name||row.rank_name||row.item_name||row.title||row.activity_type||row.action||"Registro")}</b><p>${esc(row.description||row.details?.description||row.status||row.rank_name||"")}</p>${row.quantity!==undefined?`<small>Cantidad: ${esc(row.quantity)}</small>`:""}${row.capacity!==undefined?`<small>Capacidad: ${esc(row.capacity)}</small>`:""}</article>`).join("")}</div>`;}
  async function showOrgTab(tab){
    state.orgTab=tab;document.querySelectorAll("[data-org-tab]").forEach(b=>b.classList.toggle("active",b.dataset.orgTab===tab));const box=$("orgPanelContent");box.innerHTML='<div class="callout">Cargando información...</div>';
    const org=state.currentOrg;if(!org)return;
    if(tab==="overview"){box.innerHTML=`<div class="stats"><article class="stat"><small>ORGANIZACIÓN</small><b>${esc(org.name)}</b></article><article class="stat"><small>CATEGORÍA</small><b>${esc(org.category||"—")}</b></article></div><div class="callout">${esc(org.description||"Sin descripción.")}<p>Los módulos visibles dependen de los permisos de tu cuenta.</p></div>`;return;}
    if(tab==="wars"){
      const {data:a,error:ea}=await state.client.from("organization_wars").select("*").eq("attacker_org_id",org.id).order("created_at",{ascending:false});
      const {data:d,error:ed}=await state.client.from("organization_wars").select("*").eq("defender_org_id",org.id).order("created_at",{ascending:false});
      if(ea||ed){box.innerHTML=`<div class="callout">No se pudo cargar: ${esc(errText(ea||ed))}</div>`;return;}
      const merged=[...(a||[]),...(d||[])].filter((x,i,arr)=>arr.findIndex(y=>y.id===x.id)===i).sort((x,y)=>new Date(y.created_at)-new Date(x.created_at));box.innerHTML=renderRows(merged.map(x=>({...x,name:`Conflicto · ${x.status}`,description:x.reason||"Sin motivo registrado"})));return;
    }
    const table=moduleTables[tab];if(!table)return;
    let q=state.client.from(table).select("*").eq("org_id",org.id).order("created_at",{ascending:false}).limit(100);
    if(tab==="ranks")q=state.client.from(table).select("*").eq("org_id",org.id).order("position",{ascending:true});
    const {data,error}=await q;if(error){box.innerHTML=`<div class="callout">No se pudo cargar este módulo: ${esc(error.message)}</div>`;return;}
    box.innerHTML=renderRows(data||[]);
  }
  async function openOrganization(id){
    const org=state.orgs.find(x=>String(x.id)===String(id));if(!org)return;
    if(!state.user){notice("Inicia sesión con Discord para entrar a un panel privado.");return;}
    try{const allowed=await canOpenOrg(org);if(!allowed){notice("Tu cuenta no pertenece a esta organización o no tiene permisos.");return;}
      state.currentOrg=org;$("orgPanelTitle").textContent=org.name;$("orgPanelDescription").textContent=org.description||"Panel privado de organización.";
      $("orgPanelTabs").innerHTML=modules.map(([key,label])=>`<button class="org-panel-tab ${key==="overview"?"active":""}" data-org-tab="${key}">${label}</button>`).join("");
      $("orgPanelTabs").onclick=e=>{const b=e.target.closest("[data-org-tab]");if(b)showOrgTab(b.dataset.orgTab);};
      go("organization");await showOrgTab("overview");
    }catch(e){notice("No se pudo validar el acceso: "+errText(e));}
  }
  document.addEventListener("click",e=>{const card=e.target.closest("[data-open-org]");if(card)openOrganization(card.dataset.openOrg);});
  document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-open-org]")){e.preventDefault();openOrganization(e.target.dataset.openOrg);}});
  $("backOrganizations").onclick=()=>go("organizations");
  async function start(){
    if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||cfg.SUPABASE_ANON_KEY.includes("PEGA_AQUI")){$("supabaseStatus").textContent="Falta configurar";notice("Configura la publishable key en config.js.");return;}
    state.client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
    const {data:{session}}=await state.client.auth.getSession();state.user=session?.user||null;
    if(state.user){try{await ensureProfile(state.user);}catch(e){console.warn("Perfil pendiente:",errText(e));}
      const {data:admin,error}=await state.client.from("platform_admins").select("user_id").eq("user_id",state.user.id).maybeSingle();if(!error)state.isAdmin=!!admin;}
    adminUI();try{await loadData();}catch(e){$("supabaseStatus").textContent="Revisar SQL/RLS";notice("Supabase respondió, pero hay un error de tablas o permisos: "+errText(e));}
    state.client.auth.onAuthStateChange((_event,session)=>{state.user=session?.user||null;state.isAdmin=false;state.profileId=null;state.discordId=null;Promise.resolve().then(async()=>{if(state.user){try{await ensureProfile(state.user);}catch(e){console.warn(errText(e));}const {data}=await state.client.from("platform_admins").select("user_id").eq("user_id",state.user.id).maybeSingle();state.isAdmin=!!data;}adminUI();if(!state.user&&!$("view-profile").classList.contains("hidden"))go("home");try{await loadData();}catch(e){notice(errText(e));}});});
  }
  start();
})();
