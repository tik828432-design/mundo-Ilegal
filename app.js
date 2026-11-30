(() => {
  const cfg = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);

  const state = {
    client: null,
    user: null,
    isAdmin: false,
    profileId: null,
    discordId: null,
    orgs: [],
    news: [],
    content: {}
  };

  let pendingRobloxCode = "";

  const titles = {
    home: ["Bienvenido", "Centro de organizaciones y sistemas del servidor."],
    profile: ["Mi perfil", "Administra la vinculación de tu cuenta de Roblox."],
    organizations: ["Organizaciones", "Directorio de organizaciones del roleplay."],
    announcements: ["Anuncios oficiales", "Novedades y comunicados de la comunidad."],
    admin: ["Panel administrativo", "Administración central de la plataforma."],
    members: ["Miembros y permisos", "Control de acceso a espacios privados."]
  };

  function toast(msg) {
    $("toast").textContent = msg;
    $("toast").classList.remove("hidden");
    setTimeout(() => $("toast").classList.add("hidden"), 2800);
  }

  function notice(msg) {
    $("notice").textContent = msg;
    $("notice").classList.remove("hidden");
  }

  function clearNotice() {
    $("notice").classList.add("hidden");
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function go(view) {
    if (view === "profile" && !state.user) {
      notice("Inicia sesión con Discord para acceder a tu perfil.");
      return;
    }

    if (view === "admin" && !state.isAdmin) {
      notice("No tienes autorización para acceder al panel administrativo.");
      return;
    }

    if (view === "members" && !state.isAdmin) {
      notice("No tienes autorización para acceder a este módulo.");
      return;
    }

    if (!titles[view] || !$("view-" + view)) return;

    document.querySelectorAll(".view").forEach(x =>
      x.classList.add("hidden")
    );

    $("view-" + view).classList.remove("hidden");

    document.querySelectorAll(".nav[data-view]").forEach(x =>
      x.classList.toggle("active", x.dataset.view === view)
    );

    $("pageTitle").textContent = titles[view][0];
    $("pageSubtitle").textContent = titles[view][1];

    clearNotice();
  }

  document.querySelectorAll(".nav[data-view]").forEach(b => {
    b.addEventListener("click", () => go(b.dataset.view));
  });

  document.querySelectorAll("[data-go]").forEach(b => {
    b.addEventListener("click", () => go(b.dataset.go));
  });

  document.querySelectorAll(".admin-tab").forEach(b => {
    b.addEventListener("click", () => {
      if (!requireAdmin()) return;

      document.querySelectorAll(".admin-tab").forEach(x =>
        x.classList.toggle("active", x === b)
      );

      document.querySelectorAll(".admin-pane").forEach(x =>
        x.classList.add("hidden")
      );

      $("admin-" + b.dataset.adminTab).classList.remove("hidden");
    });
  });

  function adminUI() {
    document.querySelectorAll(".admin-only").forEach(x =>
      x.classList.toggle("hidden", !state.isAdmin)
    );

    $("rolePill").textContent = state.isAdmin
      ? "ADMINISTRADOR"
      : state.user ? "USUARIO" : "VISITANTE";

    $("loginBtn").classList.toggle("hidden", !!state.user);
    $("logoutBtn").classList.toggle("hidden", !state.user);

    $("authLabel").textContent = state.user
      ? (state.user.user_metadata?.full_name || state.user.email || "Sesión activa")
      : "Sesión no iniciada";
  }

  // =====================================
  // CREACIÓN Y ACTUALIZACIÓN DEL PERFIL
  // =====================================

  async function ensureProfile(user) {
    if (!user) {
      state.profileId = null;
      state.discordId = null;
      return null;
    }

    // Obtener el Discord ID desde la vinculación verificada.
    const { data: discordId, error: discordError } =
      await state.client.rpc("current_discord_id");

    if (discordError) {
      throw new Error(
        "No se pudo obtener tu Discord verificado: " +
        discordError.message
      );
    }

    if (!discordId) {
      throw new Error(
        "Primero debes vincular y verificar tu cuenta de Roblox."
      );
    }

    const metadata = user.user_metadata || {};

    const displayName =
      metadata.global_name ||
      metadata.full_name ||
      metadata.name ||
      metadata.username ||
      "Usuario";

    const avatarUrl =
      metadata.avatar_url ||
      metadata.picture ||
      null;

    const profile = {
      id: user.id,
      discord_user_id: String(discordId),
      display_name: displayName,
      avatar_url: avatarUrl
    };

    const { data, error } = await state.client
      .from("profiles")
      .upsert(profile, { onConflict: "id" })
      .select("id, discord_user_id")
      .single();

    if (error) {
      throw new Error(
        "No se pudo crear o actualizar tu perfil: " +
        error.message
      );
    }

    state.profileId = data.id;
    state.discordId = data.discord_user_id;

    return data.id;
  }

  async function loadData() {
    const [orgRes, newsRes, contentRes] = await Promise.all([
      state.client.from("organizations").select("*").order("created_at", { ascending: false }),
      state.client.from("announcements").select("*").eq("enabled", true).order("created_at", { ascending: false }),
      state.client.from("app_settings").select("key,value")
    ]);

    if (orgRes.error) throw orgRes.error;

    state.orgs = orgRes.data || [];
    state.news = newsRes.error ? [] : (newsRes.data || []);

    state.content = {};
    (contentRes.data || []).forEach(x => {
      state.content[x.key] = x.value;
    });

    render();
  }

  function orgCard(o) {
    return `<article class="org-card">
      <div class="org-cover">
        ${o.logo_url
          ? `<img src="${esc(o.logo_url)}" alt="Logo de ${esc(o.name)}">`
          : "LF"}
      </div>
      <div class="org-info">
        <h3>${esc(o.name)}</h3>
        <p>${esc(o.description || "Información próximamente.")}</p>
        <span class="tag">${esc(o.category || "ORGANIZACIÓN")}</span>
      </div>
    </article>`;
  }

  function render() {
    $("brandName").textContent =
      state.content.site_name || "LA FONDA COLOMBIANA";

    $("welcomeTitle").textContent =
      state.content.welcome_title || "Una ciudad. Muchas historias.";

    $("welcomeText").textContent =
      state.content.welcome_text ||
      "Consulta las organizaciones registradas y accede a los espacios autorizados de tu grupo.";

    $("statOrgs").textContent =
      state.orgs.filter(x => x.status !== "inactive").length;

    $("statNews").textContent = state.news.length;

    const visible = state.orgs.filter(x => x.status !== "inactive");

    $("homeOrganizations").innerHTML = visible.length
      ? visible.slice(0, 3).map(orgCard).join("")
      : '<div class="callout">Aún no hay organizaciones publicadas.</div>';

    $("organizationGrid").innerHTML = visible.length
      ? visible.map(orgCard).join("")
      : '<div class="callout">Aún no hay organizaciones publicadas.</div>';

    $("announcementList").innerHTML = state.news.length
      ? state.news.map(n =>
          `<article class="callout">
            <b>${esc(n.title)}</b>
            <p>${esc(n.content)}</p>
          </article>`
        ).join("")
      : '<div class="callout">No hay anuncios activos.</div>';

    $("adminOrgCount").textContent = state.orgs.length;
    $("adminNewsCount").textContent = state.news.length;

    $("adminOrgList").innerHTML = state.orgs.map(o =>
      `<div class="admin-row">
        <div>
          <b>${esc(o.name)}</b>
          <small>${esc(o.category || "Sin categoría")} · ${o.status === "inactive" ? "Oculta" : "Visible"}</small>
        </div>
        <div class="row-actions">
          <button class="small-btn" data-edit-org="${o.id}">Editar</button>
          <button class="small-btn delete" data-delete-org="${o.id}">Eliminar</button>
        </div>
      </div>`
    ).join("") || '<p class="muted">Todavía no hay organizaciones.</p>';

    $("adminNewsList").innerHTML = state.news.map(n =>
      `<div class="admin-row">
        <div>
          <b>${esc(n.title)}</b>
          <small>Publicado</small>
        </div>
        <button class="small-btn delete" data-delete-news="${n.id}">Eliminar</button>
      </div>`
    ).join("") || '<p class="muted">No hay anuncios activos.</p>';

    $("supabaseStatus").textContent = "Conectado";

    $("cfgSiteName").value =
      state.content.site_name || "LA FONDA COLOMBIANA RP";

    $("cfgWelcomeTitle").value =
      state.content.welcome_title || "Una ciudad. Muchas historias.";

    $("cfgWelcomeText").value =
      state.content.welcome_text ||
      "Consulta las organizaciones registradas y accede a los espacios autorizados de tu grupo.";

    $("cfgHeroImage").value = state.content.hero_image || "";
    $("cfgAccent").value = state.content.accent || "#39e879";
  }

  function requireAdmin() {
    if (!state.isAdmin) {
      notice("Tu cuenta no tiene permisos de administrador.");
      return false;
    }

    clearNotice();
    return true;
  }

  // =====================================
  // VINCULACIÓN DE CUENTAS ROBLOX
  // =====================================

  async function callRobloxFunction(payload) {
    const { data, error } = await state.client.functions.invoke(
      "roblox-link",
      { body: payload }
    );

    if (error) {
      let details = {};

      try {
        if (error.context) {
          details = await error.context.json();
        }
      } catch (_) {}

      const err = new Error(
        details.message || details.error || error.message ||
        "No se pudo conectar con el servidor."
      );

      err.code = details.error || "";
      throw err;
    }

    return data;
  }

  function showRobloxStatus(message) {
    $("robloxStatus").textContent = message;
  }

  $("robloxGenerate").addEventListener("click", async () => {
    if (!state.user) {
      showRobloxStatus("Primero debes iniciar sesión con Discord.");
      return;
    }

    const button = $("robloxGenerate");
    button.disabled = true;

    showRobloxStatus("Generando código de seguridad...");

    try {
      const data = await callRobloxFunction({
        action: "start"
      });

      if (data.error === "already_linked") {
        showRobloxStatus(
          "Tu cuenta Roblox ya está vinculada: " + data.username
        );

        $("robloxForm").classList.add("hidden");
        return;
      }

      if (!data.success) {
        throw new Error(data.message || data.error || "No se pudo generar el código.");
      }

      pendingRobloxCode = data.code;

      $("robloxCode").textContent = data.code;
      $("robloxCodeArea").classList.remove("hidden");

      showRobloxStatus(
        "Código generado. Tienes 15 minutos para verificarlo."
      );

    } catch (error) {
      if (error.code === "already_linked") {
        showRobloxStatus(error.message);
        $("robloxForm").classList.add("hidden");
      } else {
        showRobloxStatus("Error: " + error.message);
      }
    } finally {
      button.disabled = false;
    }
  });

  $("robloxVerify").addEventListener("click", async () => {
    if (!state.user) {
      showRobloxStatus("Primero debes iniciar sesión con Discord.");
      return;
    }

    const username = $("robloxUsername").value.trim();

    if (!username) {
      showRobloxStatus("Escribe tu nombre de usuario de Roblox.");
      return;
    }

    if (!pendingRobloxCode) {
      showRobloxStatus("Primero debes generar un código de seguridad.");
      return;
    }

    const button = $("robloxVerify");
    button.disabled = true;

    showRobloxStatus("Verificando tu cuenta de Roblox...");

    try {
      const data = await callRobloxFunction({
        action: "verify",
        username: username,
        code: pendingRobloxCode
      });

      if (!data.success) {
        throw new Error(data.message || data.error || "No se pudo verificar.");
      }

      pendingRobloxCode = "";

      showRobloxStatus(
        "¡Cuenta vinculada correctamente! Roblox: " + data.username
      );

      $("robloxForm").classList.add("hidden");

      // Crear el perfil después de verificar Roblox.
      await ensureProfile(state.user);

      toast("Cuenta Roblox vinculada y perfil actualizado.");

    } catch (error) {
      showRobloxStatus("Error: " + error.message);
    } finally {
      button.disabled = false;
    }
  });

  // =====================================
  // INICIO DE SESIÓN DISCORD
  // =====================================

  $("loginBtn").onclick = async () => {
    const { error } = await state.client.auth.signInWithOAuth({
      provider: "discord",
      options: { redirectTo: location.origin }
    });

    if (error) notice(error.message);
  };

  $("logoutBtn").onclick = async () => {
    await state.client.auth.signOut();
    location.reload();
  };

  // =====================================
  // ADMINISTRACIÓN DE ORGANIZACIONES
  // =====================================

  $("newOrgBtn").onclick = () => {
    if (!requireAdmin()) return;

    $("orgForm").reset();
    $("orgId").value = "";
    $("orgEditorTitle").textContent = "Nueva organización";
    $("orgEditor").classList.remove("hidden");
  };

  $("cancelOrgBtn").onclick = () =>
    $("orgEditor").classList.add("hidden");

  $("orgForm").onsubmit = async e => {
    e.preventDefault();

    if (!requireAdmin()) return;

    const id = $("orgId").value;
    const leaderId = $("orgLeaderDiscord").value.trim();

    if (!/^[0-9]{17,20}$/.test(leaderId)) {
      notice("El ID de Discord debe tener entre 17 y 20 números.");
      return;
    }

    // Asegurarse de que exista un perfil antes de crear la organización.
    let profileId;

    try {
      profileId = await ensureProfile(state.user);
    } catch (error) {
      notice(error.message);
      return;
    }

    if (!profileId) {
      notice("No se encontró tu perfil de usuario.");
      return;
    }

    // Comprobar que el líder tenga Roblox verificado.
    const { data: verified, error: verifyError } =
      await state.client.rpc("is_verified_discord", {
        p_discord_id: leaderId
      });

    if (verifyError) {
      notice("No se pudo comprobar el líder: " + verifyError.message);
      return;
    }

    if (verified !== true) {
      notice("El líder no tiene Discord y Roblox verificados.");
      return;
    }

    const row = {
      name: $("orgName").value.trim(),
      category: $("orgCategory").value.trim(),
      logo_url: $("orgLogo").value.trim() || null,
      leader_discord_id: leaderId,
      status: $("orgStatus").value,
      description: $("orgDescription").value.trim()
    };

    const button = $("orgForm").querySelector('button[type="submit"], button:not([type])');
    if (button) button.disabled = true;

    try {
      const q = id
        ? state.client.from("organizations").update(row).eq("id", id)
        : state.client.from("organizations").insert({
            ...row,
            created_by: profileId
          });

      const { error } = await q;

      if (error) {
        notice("No se pudo guardar: " + error.message);
        return;
      }

      $("orgEditor").classList.add("hidden");
      await loadData();
      toast("Organización guardada correctamente.");

    } catch (error) {
      notice("Error al guardar: " + error.message);
    } finally {
      if (button) button.disabled = false;
    }
  };

  $("adminOrgList").addEventListener("click", async e => {
    const edit = e.target.closest("[data-edit-org]");
    const del = e.target.closest("[data-delete-org]");

    if (edit) {
      if (!requireAdmin()) return;

      const o = state.orgs.find(x =>
        String(x.id) === edit.dataset.editOrg
      );

      if (!o) return;

      $("orgId").value = o.id;
      $("orgName").value = o.name || "";
      $("orgCategory").value = o.category || "";
      $("orgLogo").value = o.logo_url || "";
      $("orgLeaderDiscord").value = o.leader_discord_id || "";
      $("orgStatus").value = o.status || "active";
      $("orgDescription").value = o.description || "";
      $("orgEditorTitle").textContent = "Editar organización";
      $("orgEditor").classList.remove("hidden");
    }

    if (del && requireAdmin() && confirm("¿Eliminar esta organización?")) {
      const { error } = await state.client
        .from("organizations")
        .delete()
        .eq("id", del.dataset.deleteOrg);

      if (error) {
        notice(error.message);
      } else {
        await loadData();
        toast("Organización eliminada");
      }
    }
  });

  // =====================================
  // CONTENIDO DE LA WEB
  // =====================================

  $("contentForm").onsubmit = async e => {
    e.preventDefault();

    if (!requireAdmin()) return;

    const values = {
      site_name: $("cfgSiteName").value,
      welcome_title: $("cfgWelcomeTitle").value,
      welcome_text: $("cfgWelcomeText").value,
      hero_image: $("cfgHeroImage").value,
      accent: $("cfgAccent").value
    };

    for (const [key, value] of Object.entries(values)) {
      const { error } = await state.client
        .from("app_settings")
        .upsert({ key, value }, { onConflict: "key" });

      if (error) {
        notice("Error guardando " + key + ": " + error.message);
        return;
      }
    }

    await loadData();
    toast("Contenido actualizado");
  };

  // =====================================
  // ANUNCIOS
  // =====================================

  $("newNewsBtn").onclick = () => {
    if (!requireAdmin()) return;

    $("newsForm").reset();
    $("newsId").value = "";
    $("newsEditor").classList.remove("hidden");
  };

  $("cancelNewsBtn").onclick = () =>
    $("newsEditor").classList.add("hidden");

  $("newsForm").onsubmit = async e => {
    e.preventDefault();

    if (!requireAdmin()) return;

    const row = {
      title: $("newsTitle").value.trim(),
      content: $("newsBody").value.trim(),
      image_url: $("newsImage").value.trim() || null,
      enabled: true
    };

    const { error } = await state.client
      .from("announcements")
      .insert(row);

    if (error) {
      notice(error.message);
      return;
    }

    $("newsEditor").classList.add("hidden");
    await loadData();
    toast("Anuncio publicado");
  };

  $("adminNewsList").addEventListener("click", async e => {
    const b = e.target.closest("[data-delete-news]");

    if (b && requireAdmin() && confirm("¿Desactivar este anuncio?")) {
      const { error } = await state.client
        .from("announcements")
        .update({ enabled: false })
        .eq("id", b.dataset.deleteNews);

      if (error) {
        notice(error.message);
      } else {
        await loadData();
        toast("Anuncio desactivado");
      }
    }
  });

  // =====================================
  // ARRANQUE DE LA PLATAFORMA
  // =====================================

  async function start() {
    if (
      !cfg.SUPABASE_URL ||
      !cfg.SUPABASE_ANON_KEY ||
      cfg.SUPABASE_ANON_KEY.includes("PEGA_AQUI")
    ) {
      notice("Falta configurar la publishable key en config.js.");
      $("supabaseStatus").textContent = "Falta configurar";
      return;
    }

    state.client = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    );

    const { data: { session } } =
      await state.client.auth.getSession();

    state.user = session?.user || null;

    if (state.user) {
      try {
        await ensureProfile(state.user);
      } catch (error) {
        console.warn("Perfil pendiente:", error.message);
      }

      const { data: admin, error } = await state.client
        .from("platform_admins")
        .select("user_id")
        .eq("user_id", state.user.id)
        .maybeSingle();

            if (!error) state.isAdmin = !!admin;
    }

    adminUI();

    try {
      await loadData();
    } catch (err) {
      $("supabaseStatus").textContent = "Revisar SQL/RLS";
      notice(
        "La conexión con Supabase responde, pero faltan permisos o tablas: " +
        err.message
      );
    }

    state.client.auth.onAuthStateChange((_event, session) => {
      state.user = session?.user || null;
      state.isAdmin = false;
      state.profileId = null;
      state.discordId = null;

      Promise.resolve().then(async () => {
        if (state.user) {
          try {
            await ensureProfile(state.user);
          } catch (error) {
            console.warn("Perfil pendiente:", error.message);
          }

          const { data } = await state.client
            .from("platform_admins")
            .select("user_id")
            .eq("user_id", state.user.id)
            .maybeSingle();

          state.isAdmin = !!data;
        }

        adminUI();

        if (!state.user && !$("view-profile").classList.contains("hidden")) {
          go("home");
        }

        try {
          await loadData();
        } catch (e) {
          notice(e.message);
        }
      });
    });
  }

  start();
})();
