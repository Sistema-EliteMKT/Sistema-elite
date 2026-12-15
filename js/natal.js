// Tema de Natal: só enfeites (pisca-pisca, neve, gorro, faixa), sem mexer em dados nem em regras.
// Liga sozinho de 1º de dezembro a 6 de janeiro. Para ver fora da época: ?natal=1 · para desligar no aparelho: ?natal=0
(() => {
  const q = new URLSearchParams(location.search).get("natal");
  if (q === "0") localStorage.setItem("se_natal", "0");
  if (q === "1") localStorage.removeItem("se_natal");
  const d = new Date(), m = d.getMonth() + 1, dia = d.getDate();
  const epoca = m === 12 || (m === 1 && dia <= 6);
  if ((!epoca && q !== "1") || localStorage.getItem("se_natal") === "0") return;
  document.documentElement.classList.add("natal");

  const cores = ["#ff3b3b", "#ffd23f", "#3bd16f", "#4aa8ff", "#ff7ad9"];
  const luzes = document.createElement("div");
  luzes.className = "natal-luzes";
  const n = Math.ceil(Math.max(innerWidth, 400) / 38) + 1;
  luzes.innerHTML = `<svg viewBox="0 0 ${n * 38} 22" preserveAspectRatio="none"><path d="M0 3 ${Array.from({ length: n }, (_, i) => `Q ${i * 38 + 19} 14 ${(i + 1) * 38} 3`).join(" ")}" fill="none" stroke="#14331f" stroke-width="2"/></svg>` +
    Array.from({ length: n }, (_, i) => `<i style="left:${i * 38 + 14}px;top:${i % 2 ? 9 : 7}px;color:${cores[i % cores.length]};background:${cores[i % cores.length]};animation-delay:${(i % 5) * 0.35}s"></i>`).join("");
  document.body.appendChild(luzes);

  // Neve: cheia no cardápio do cliente, leve nas telas da equipe (não atrapalha o trabalho).
  const neve = document.createElement("div");
  neve.className = "natal-neve";
  const flocos = (qtd) => {
    neve.innerHTML = "";
    for (let i = 0; i < qtd; i++) {
      const b = document.createElement("b"), t = 3 + Math.random() * 5;
      b.style.cssText = `left:${Math.random() * 100}%;width:${t}px;height:${t}px;animation-duration:${7 + Math.random() * 9}s;animation-delay:${-Math.random() * 14}s;--dx:${-30 + Math.random() * 60}px`;
      neve.appendChild(b);
    }
  };
  document.body.appendChild(neve);

  const chapeu = (cls) => `<svg class="${cls}" viewBox="0 0 100 80" aria-hidden="true"><path d="M10 62C14 30 42 8 78 14c-10 8-14 20-12 34z" fill="#d62027"/><path d="M10 62C22 56 40 52 66 48c2 8 2 12 0 16-22 6-44 8-60 4z" fill="#fff"/><circle cx="80" cy="16" r="9" fill="#fff"/><path d="M30 24c10-6 22-9 34-8" stroke="#ff6a6f" stroke-width="3" fill="none" opacity=".7"/></svg>`;
  let modo = "";
  const decorar = () => {
    const hero = document.querySelector(".c-hero-in");
    const cliente = !!document.querySelector(".c-hero");
    const novo = cliente ? "cliente" : "equipe";
    if (novo !== modo) { modo = novo; flocos(cliente ? 46 : 14); document.documentElement.classList.toggle("natal-equipe", !cliente); }
    if (hero && !hero.querySelector(".natal-faixa")) {
      hero.insertAdjacentHTML("afterbegin", chapeu("natal-chapeu"));
      hero.querySelector(".facts")?.insertAdjacentHTML("beforebegin", `<div class="natal-faixa">🎄 Feliz Natal! 🎅<small>Que a sua mesa tenha muita pizza, alegria e gente querida por perto.</small></div>`);
      hero.parentElement.insertAdjacentHTML("afterbegin", `<div class="natal-estrelas" aria-hidden="true"><span style="left:8%;top:60px;font-size:20px">✦</span><span style="left:90%;top:70px;font-size:16px;animation-delay:.6s">✦</span><span style="left:18%;top:230px;font-size:13px;animation-delay:1.1s">✦</span><span style="left:84%;top:250px;font-size:22px;animation-delay:.3s">✦</span></div>`);
    }
    const menu = document.querySelector("#menu");
    if (menu && !document.querySelector(".natal-rodape")) menu.insertAdjacentHTML("afterend", `<div class="natal-rodape">🎁 Boas festas! 🎄<br><small>A Pizzaria Amarílis deseja um Natal de paz e muita fartura.</small></div>`);
    // Caixa: gorrinho no logo · Garçom: gorrinho no nome e saudação
    const logo = document.querySelector(".p-loja img, .p-loja > b");
    if (logo && !document.querySelector(".p-loja .natal-chapeu-mini")) logo.insertAdjacentHTML("afterend", chapeu("natal-chapeu-mini"));
    const g = document.querySelector(".g-top .who");
    if (g && !g.querySelector(".natal-chapeu-g")) { g.insertAdjacentHTML("afterbegin", chapeu("natal-chapeu-g")); const s = g.querySelector("small"); if (s) s.textContent = "🎄 " + s.textContent; }
  };
  new MutationObserver(decorar).observe(document.body, { childList: true, subtree: true });
  decorar();
})();
