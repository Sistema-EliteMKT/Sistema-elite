// Tema de Natal: só enfeites (neve, luzinhas, faixa), sem mexer em dados nem em regras.
// Liga sozinho de 1º de dezembro a 6 de janeiro. Para ver fora da época: ?natal=1 · para desligar no aparelho: ?natal=0
(() => {
  const q = new URLSearchParams(location.search).get("natal");
  if (q === "0") localStorage.setItem("se_natal", "0");
  if (q === "1") localStorage.removeItem("se_natal");
  const d = new Date(), m = d.getMonth() + 1, dia = d.getDate();
  const epoca = m === 12 || (m === 1 && dia <= 6);
  if ((!epoca && q !== "1") || localStorage.getItem("se_natal") === "0") return;
  const html = document.documentElement;
  html.classList.add("natal");
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- luzinhas: fio fino com lâmpadas quentes que brilham devagar ----------
  const luzes = document.createElement("div");
  luzes.className = "natal-luzes";
  const passo = 34, n = Math.ceil(Math.max(innerWidth, 400) / passo) + 1;
  const tons = ["#ffd98a", "#fff3d6", "#ffc46b", "#ffe7b0"];
  luzes.innerHTML = `<svg viewBox="0 0 ${n * passo} 18" preserveAspectRatio="none"><path d="M0 2 ${Array.from({ length: n }, (_, i) => `Q ${i * passo + passo / 2} 12 ${(i + 1) * passo} 2`).join(" ")}" fill="none" stroke="rgba(40,30,20,.55)" stroke-width="1.2"/></svg>` +
    Array.from({ length: n }, (_, i) => `<i style="left:${i * passo + passo / 2 - 3}px;color:${tons[i % tons.length]};animation-delay:${((i * 7) % 11) * 0.27}s"></i>`).join("");
  document.body.appendChild(luzes);

  // ---------- neve em canvas: flocos de cristal + flocos macios, em camadas de profundidade ----------
  const cv = document.createElement("canvas");
  cv.className = "natal-neve";
  cv.setAttribute("aria-hidden", "true");
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let W = 0, H = 0;
  const medir = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  medir(); addEventListener("resize", medir);

  // Desenha um floco de cristal (6 braços com galhos) uma vez, numa imagem que depois só é copiada.
  const cristal = (tam, variante) => {
    const c = document.createElement("canvas"), s = Math.ceil(tam * 2 + 6);
    c.width = c.height = s * dpr;
    const g = c.getContext("2d");
    g.scale(dpr, dpr); g.translate(s / 2, s / 2);
    g.strokeStyle = "rgba(255,255,255,.95)"; g.lineCap = "round";
    g.shadowColor = "rgba(200,225,255,.9)"; g.shadowBlur = tam * 0.35;
    g.lineWidth = Math.max(0.8, tam / 11);
    for (let k = 0; k < 6; k++) {
      g.save(); g.rotate((Math.PI / 3) * k);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -tam); g.stroke();
      const galhos = variante === 0 ? [0.45, 0.72] : variante === 1 ? [0.35, 0.6, 0.82] : [0.55];
      for (const f of galhos) {
        const l = tam * (variante === 2 ? 0.42 : 0.28) * (1.1 - f * 0.6);
        g.beginPath(); g.moveTo(0, -tam * f); g.lineTo(-l, -tam * f - l * 0.9); g.moveTo(0, -tam * f); g.lineTo(l, -tam * f - l * 0.9); g.stroke();
      }
      if (variante === 2) { g.beginPath(); g.arc(0, -tam * 0.92, tam * 0.07, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill(); }
      g.restore();
    }
    g.beginPath(); g.arc(0, 0, tam * 0.12, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
    return { img: c, s };
  };
  const sprites = [6, 9, 13, 18].flatMap((t) => [0, 1, 2].map((v) => cristal(t, v)));
  // Floco macio (bolinha com brilho suave): dá profundidade, os de perto ficam desfocados.
  const macio = (() => {
    const c = document.createElement("canvas"), s = 64;
    c.width = c.height = s;
    const g = c.getContext("2d"), r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.85)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, s, s);
    return c;
  })();

  let flocos = [], alvo = 0;
  const novo = (topo) => {
    const z = Math.random(); // 0 = longe, 1 = perto
    const tipo = Math.random() < 0.45 ? "cristal" : "macio";
    const sp = sprites[Math.floor(Math.random() * sprites.length)];
    return {
      x: Math.random() * W, y: topo ? -30 - Math.random() * 60 : Math.random() * H, z, tipo, sp,
      r: tipo === "macio" ? 1.2 + z * z * 6 : 0.4 + z * 0.55, // tamanho (macio em px; cristal = escala)
      vy: 0.25 + z * 1.15 + Math.random() * 0.25, fase: Math.random() * Math.PI * 2, amp: 0.3 + z * 1.2,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.02, a: 0.35 + z * 0.6,
    };
  };
  const ajustar = (qtd) => { alvo = qtd; while (flocos.length < qtd) flocos.push(novo(false)); flocos.length = Math.min(flocos.length, qtd); };

  let t = 0, ultimo = performance.now();
  const quadro = (agora) => {
    const dt = Math.min(3, (agora - ultimo) / 16.7); ultimo = agora; t += dt;
    ctx.clearRect(0, 0, W, H);
    const vento = Math.sin(t / 260) * 0.6 + Math.sin(t / 97) * 0.25;
    for (const f of flocos) {
      f.y += f.vy * dt;
      f.x += (Math.sin(t / 60 + f.fase) * f.amp * 0.35 + vento * (0.3 + f.z)) * dt;
      f.rot += f.vr * dt;
      if (f.y > H + 30 || f.x < -40 || f.x > W + 40) Object.assign(f, novo(true), { x: Math.random() * W });
      ctx.globalAlpha = f.a;
      if (f.tipo === "macio") { const r = f.r; ctx.drawImage(macio, f.x - r, f.y - r, r * 2, r * 2); }
      else {
        const s = f.sp.s * f.r;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(f.sp.img, -s / 2, -s / 2, s, s); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    rodando = !document.hidden && !calmo ? requestAnimationFrame(quadro) : 0;
  };
  let rodando = 0;
  const ligar = () => { if (!rodando && !document.hidden && !calmo && alvo) { ultimo = performance.now(); rodando = requestAnimationFrame(quadro); } };
  document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(rodando); rodando = 0; } else ligar(); });

  // ---------- enfeites de cada tela ----------
  let modo = "";
  const decorar = () => {
    const cliente = !!document.querySelector(".c-hero");
    const agora = cliente ? "cliente" : "equipe";
    if (agora !== modo) {
      modo = agora;
      html.classList.toggle("natal-equipe", !cliente);
      // Cliente: neve cheia. Equipe (caixa/garçom): neve leve, para não atrapalhar.
      ajustar(cliente ? (innerWidth < 600 ? 110 : 170) : (innerWidth < 600 ? 22 : 35));
      ligar();
    }
    const hero = document.querySelector(".c-hero-in");
    if (hero && !hero.querySelector(".natal-faixa")) {
      hero.querySelector(".facts")?.insertAdjacentHTML("beforebegin", `<div class="natal-faixa"><span class="natal-t">Feliz Natal</span><small>Que a sua mesa tenha muita pizza, alegria e gente querida por perto.</small></div>`);
      hero.parentElement.insertAdjacentHTML("afterbegin", `<div class="natal-brilhos" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<span style="left:${(i * 37) % 96 + 2}%;top:${(i * 53) % 88 + 4}%;animation-delay:${(i % 7) * 0.5}s;transform:scale(${0.6 + (i % 4) * 0.25})"></span>`).join("")}</div>`);
    }
    const menu = document.querySelector("#menu");
    if (menu && !document.querySelector(".natal-rodape")) menu.insertAdjacentHTML("afterend", `<div class="natal-rodape"><span class="natal-t">Boas festas</span><small>A Pizzaria Amarílis deseja a você um Natal de paz e muita fartura.</small></div>`);
    const g = document.querySelector(".g-top .who small");
    if (g && !g.dataset.natal) { g.dataset.natal = "1"; g.textContent = "✦ Feliz Natal · " + g.textContent; }
  };
  new MutationObserver(decorar).observe(document.body, { childList: true, subtree: true });
  decorar();
})();
