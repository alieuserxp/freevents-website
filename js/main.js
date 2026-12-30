(() => {
  const raiz = document.documentElement;
  const anima = raiz.classList.contains('anima');

  /* --- Revelação: cada elemento entra uma única vez ---------------------- */
  if (anima) {
    const observador = new IntersectionObserver((entradas) => {
      for (const { isIntersecting, target } of entradas) {
        if (!isIntersecting) continue;
        target.classList.add('visivel');
        observador.unobserve(target);
      }
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });

    document.querySelectorAll('[data-titulo], [data-sobe], [data-foto], .videos')
      .forEach((el) => observador.observe(el));
  }

  /* --- Hero: congresso ↔ empresa --------------------------------- */
  const hero = document.querySelector('.hero');
  const artigo = hero.querySelector('[data-artigo]');
  const palavra = hero.querySelector('[data-palavra]');
  const frases = [['do seu', 'congresso'], ['da sua', 'empresa']];
  let heroVisivel = true;

  if (anima) {
    new IntersectionObserver(([e]) => { heroVisivel = e.isIntersecting; }).observe(hero);

    let atual = 0;
    setInterval(() => {
      if (!heroVisivel || document.hidden) return;
      atual = (atual + 1) % frases.length;
      artigo.classList.add('saindo');
      palavra.classList.add('saindo');
      setTimeout(() => {
        [artigo.textContent, palavra.textContent] = frases[atual];
        artigo.classList.remove('saindo');
        palavra.classList.remove('saindo');
      }, 700);
    }, 3800);
  }

  /* --- Parallax: hero (dentro da máscara) e foto das experiências -------- */
  if (anima) {
    const fotoHero = document.querySelector('[data-parallax-hero]');
    const moldura = document.querySelector('.experiencias__foto');
    const fotoExp = moldura.querySelector('img');
    let pendente = false;

    const mover = () => {
      pendente = false;
      const altura = window.innerHeight;
      // No topo da página o deslocamento é zero: a foto fica como no layout.
      const h = Math.min(Math.max(window.scrollY / altura, 0), 1);
      fotoHero.setAttribute('transform', `translate(0 ${(h * 14).toFixed(2)})`);

      const r = moldura.getBoundingClientRect();
      if (r.bottom > 0 && r.top < altura) {
        const p = (r.top + r.height / 2 - altura / 2) / (altura / 2 + r.height / 2);
        fotoExp.style.transform = `translate3d(0, ${(p * -4).toFixed(2)}%, 0)`;
      }
    };
    const pedir = () => {
      if (pendente) return;
      pendente = true;
      requestAnimationFrame(mover);
    };
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('resize', pedir);
    mover();
  }

  /* --- Vídeos: sem som, em loop e em cascata -------------------------------
     Os players carregam quando a seção se aproxima, tocando por baixo da capa.
     Na chegada, a capa do 1º vídeo sai; depois a do 2º e a do 3º.
     Clique/toque pausa e retoma. Com movimento reduzido, nada toca sozinho.  */
  const YT = 'https://www.youtube-nocookie.com';
  const INTERVALO = 2500; // entre o início de um vídeo e o do seguinte
  const cartoes = [...document.querySelectorAll('.video__quadro')].map((quadro) => {
    const botao = quadro.querySelector('.video__abrir');
    return { quadro, botao, legenda: botao.getAttribute('aria-label'), player: null };
  });

  const comando = (c, func, args = []) => c.player?.contentWindow?.postMessage(
    JSON.stringify({ event: 'command', func, args }), YT);

  // O YouTube mostra título e controles por uns 3 s ao iniciar, retomar ou voltar
  // ao começo. A capa cobre o vídeo nesse intervalo.
  const cobrir = (c) => {
    c.capaAte = Date.now() + 3800;
    c.quadro.classList.remove('tocando');
  };

  const criar = (c) => {
    if (c.falhou || c.player) return;
    const id = c.quadro.dataset.youtube;
    const opcoes = new URLSearchParams({
      autoplay: 1, mute: 1, loop: 1, playlist: id, controls: 0, playsinline: 1, rel: 0,
      disablekb: 1, fs: 0, iv_load_policy: 3, enablejsapi: 1, origin: location.origin,
    });
    const player = document.createElement('iframe');
    player.allow = 'autoplay; encrypted-media; picture-in-picture';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.title = c.legenda;
    player.tabIndex = -1;
    player.src = `${YT}/embed/${id}?${opcoes}`;
    player.addEventListener('load', () => player.contentWindow.postMessage(
      JSON.stringify({ event: 'listening', id, channel: 'widget' }), YT));
    c.player = player;
    c.quadro.prepend(player);
  };

  // Um cartão espera o anterior, a menos que ele esteja fora da tela, pausado,
  // com erro ou demorando demais para carregar.
  const chegouAVez = (c) => {
    const agora = Date.now();
    if (c.liberado) return true;
    if (agora - c.chegada < 1000) return false; // fim do salto de entrada
    const anterior = cartoes[cartoes.indexOf(c) - 1];
    if (anterior && anterior.visivel && !anterior.falhou && !anterior.parado) {
      if (anterior.liberado ? agora - anterior.liberado < INTERVALO : agora - c.chegada < 9000) return false;
    }
    c.liberado = agora;
    return true;
  };

  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== YT || typeof data !== 'string') return;
    const c = cartoes.find((x) => x.player?.contentWindow === source);
    if (!c) return;
    let event, info;
    try { ({ event, info } = JSON.parse(data)); } catch { return; }
    if (event === 'onError') {
      // Vídeo removido ou bloqueado pelo YouTube: fica só a capa, sem botão.
      c.player.remove();
      c.falhou = true;
      c.botao.disabled = true;
      c.quadro.classList.add('falhou');
      return;
    }
    if (!info || typeof info !== 'object') return;
    if (info.duration) c.duracao = info.duration;
    if (!info.currentTime || c.parado) return;
    if (!c.quadro.classList.contains('iniciado')) {
      c.quadro.classList.add('iniciado');
      c.botao.setAttribute('aria-label', `Pausar. ${c.legenda}`);
      cobrir(c);
    }
    // Volta ao início antes da tela final do YouTube.
    if (c.duracao && info.currentTime > c.duracao - 0.8) {
      if (!c.voltando) { c.voltando = true; cobrir(c); setTimeout(() => comando(c, 'seekTo', [0, true]), 300); }
      return;
    }
    c.voltando = false;
    if (c.visivel && Date.now() > c.capaAte && chegouAVez(c)) c.quadro.classList.add('tocando');
  });

  const doQuadro = (quadro) => cartoes.find((c) => c.quadro === quadro);

  // Perto da tela: carrega e toca. Longe: pausa.
  const perto = new IntersectionObserver((entradas) => {
    for (const { target, isIntersecting } of entradas) {
      const c = doQuadro(target);
      if (!isIntersecting) {
        if (c.player) { cobrir(c); comando(c, 'pauseVideo'); }
      } else if (c.player) {
        if (!c.parado) { cobrir(c); comando(c, 'playVideo'); }
      } else if (anima) {
        criar(c);
      }
    }
  }, { rootMargin: '70% 0px' });

  // Na tela: pode tirar a capa.
  const naTela = new IntersectionObserver((entradas) => {
    for (const { target, isIntersecting } of entradas) {
      const c = doQuadro(target);
      if (isIntersecting && !c.visivel) c.chegada = Date.now();
      c.visivel = isIntersecting;
    }
  }, { threshold: 0.4 });

  cartoes.forEach((c) => {
    perto.observe(c.quadro);
    naTela.observe(c.quadro);
    c.botao.addEventListener('click', () => {
      if (!c.player) { criar(c); return; }
      if (!c.quadro.classList.contains('iniciado')) { comando(c, 'playVideo'); return; }
      c.parado = !c.parado;
      c.quadro.classList.toggle('parado', c.parado);
      cobrir(c);
      comando(c, c.parado ? 'pauseVideo' : 'playVideo');
      c.botao.setAttribute('aria-label', `${c.parado ? 'Reproduzir' : 'Pausar'}. ${c.legenda}`);
    });
  });

  /* --- Formulário --------------------------------------------------------
     Preencha data-endpoint no <form> com a URL que recebe as mensagens.    */
  const form = document.querySelector('.contato form');
  const aviso = form.querySelector('.contato__aviso');

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const { endpoint } = form.dataset;
    if (!endpoint) {
      aviso.textContent = 'O envio ainda não está ativo neste site. Sua mensagem não foi enviada.';
      return;
    }
    const enviar = form.querySelector('button');
    enviar.disabled = true;
    aviso.textContent = 'Enviando…';
    try {
      const resposta = await fetch(endpoint, {
        method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' },
      });
      const retorno = await resposta.json();
      // O FormSubmit responde 200 mesmo quando recusa; o resultado real vem em "success".
      if (!resposta.ok || String(retorno.success) !== 'true') throw new Error(retorno.message);
      form.reset();
      aviso.textContent = 'Mensagem enviada. Obrigado pelo contato!';
    } catch {
      aviso.textContent = 'Não foi possível enviar. Tente novamente em instantes.';
    } finally {
      enviar.disabled = false;
    }
  });
})();
