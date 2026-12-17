/* 云游志 · 交互脚本
 * 原生 JS，无依赖。包含：Canvas 星空、流星、打字机、数字滚动、
 * 光标光晕、卡片 3D 倾斜与聚光、分类筛选、滚动视差、滚动显现、主题切换。
 * 遵循 prefers-reduced-motion：用户偏好减弱动效时只保留必要交互。
 */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
  var cancelRaf = window.cancelAnimationFrame || clearTimeout;

  /* ------------------------------ 工具 ------------------------------ */

  function throttleRaf(fn) {
    var scheduled = false;
    return function () {
      if (scheduled) return;
      scheduled = true;
      raf(function () {
        scheduled = false;
        fn();
      });
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* --------------------------- 主题切换 ---------------------------- */

  function initTheme() {
    var root = document.documentElement;
    var toggle = document.getElementById('themeToggle');
    var icon = document.getElementById('themeIcon');
    var stored = null;

    try {
      stored = window.localStorage.getItem('yunyou-theme');
    } catch (err) {
      stored = null;
    }

    function apply(theme) {
      root.setAttribute('data-theme', theme);
      if (icon) icon.textContent = theme === 'light' ? '☀' : '☾';
      if (toggle) toggle.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    }

    apply(stored === 'light' || stored === 'dark' ? stored : 'dark');

    if (!toggle) return;
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      apply(next);
      try {
        window.localStorage.setItem('yunyou-theme', next);
      } catch (err) {
        /* 隐私模式下写入失败可忽略 */
      }
    });
  }

  /* --------------------------- 光标光晕 ---------------------------- */

  function initCursorGlow() {
    var glow = document.getElementById('cursorGlow');
    if (!glow) return;

    var x = window.innerWidth / 2;
    var y = window.innerHeight / 2;
    var visible = false;

    var render = throttleRaf(function () {
      glow.style.transform = 'translate(' + x + 'px, ' + y + 'px) translate(-50%, -50%)';
    });

    window.addEventListener(
      'pointermove',
      function (event) {
        x = event.clientX;
        y = event.clientY;
        if (!visible) {
          visible = true;
          glow.style.opacity = '';
        }
        render();
      },
      { passive: true }
    );

    window.addEventListener('pointerleave', function () {
      glow.style.opacity = '0';
    });
  }

  /* --------------------------- 星空画布 ---------------------------- */

  function initStarfield() {
    var canvas = document.getElementById('starfield');
    if (!canvas || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    var width = 0;
    var height = 0;
    var stars = [];
    var meteors = [];
    var pointer = { x: 0, y: 0, active: false };
    var nextMeteorAt = 0;
    var running = true;
    var lastFrame = 0;

    function createStars() {
      var count = clamp(Math.round((width * height) / 11000), 60, 200);
      stars = [];
      for (var i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: Math.random() * 1.4 + 0.3,
          alpha: Math.random() * 0.55 + 0.25,
          twinkle: Math.random() * Math.PI * 2,
          speed: Math.random() * 0.05 + 0.01,
          drift: (Math.random() - 0.5) * 0.08,
          offsetX: 0,
          offsetY: 0,
          hue: Math.random() < 0.16 ? (Math.random() < 0.5 ? '150' : '220') : '0'
        });
      }
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width || window.innerWidth));
      height = Math.max(1, Math.floor(rect.height || window.innerHeight));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createStars();
    }

    function spawnMeteor(now) {
      if (reduceMotion) return;
      if (now < nextMeteorAt) return;
      nextMeteorAt = now + 2400 + Math.random() * 3600;
      var startX = Math.random() * width * 0.8 + width * 0.15;
      var startY = Math.random() * height * 0.35;
      var life = 0.9 + Math.random() * 0.6;
      meteors.push({
        x: startX,
        y: startY,
        vx: -(400 + Math.random() * 260),
        vy: 220 + Math.random() * 160,
        life: life,
        age: 0,
        len: 90 + Math.random() * 80
      });
    }

    function updateStars(dt) {
      var time = performance.now() * 0.001;
      for (var i = 0; i < stars.length; i++) {
        var star = stars[i];

        star.x += star.drift * dt * 60;
        if (star.x < -6) star.x = width + 6;
        if (star.x > width + 6) star.x = -6;

        if (pointer.active) {
          var dx = star.x + star.offsetX - pointer.x;
          var dy = star.y + star.offsetY - pointer.y;
          var distSq = dx * dx + dy * dy;
          var radius = 130;
          if (distSq < radius * radius && distSq > 0.01) {
            var dist = Math.sqrt(distSq);
            var push = (1 - dist / radius) * 18 * dt * 60;
            star.offsetX += (dx / dist) * push;
            star.offsetY += (dy / dist) * push;
          }
        }

        star.offsetX *= 0.92;
        star.offsetY *= 0.92;
        star.twinkle += star.speed * dt * 60;
      }
      return time;
    }

    function drawStars(time) {
      ctx.clearRect(0, 0, width, height);
      var light = document.documentElement.getAttribute('data-theme') === 'light';

      for (var i = 0; i < stars.length; i++) {
        var star = stars[i];
        var flicker = 0.65 + Math.sin(time * 1.6 + star.twinkle) * 0.35;
        var alpha = clamp(star.alpha * flicker, 0.05, 0.95);
        var x = star.x + star.offsetX;
        var y = star.y + star.offsetY;

        if (star.hue === '0') {
          ctx.fillStyle = light
            ? 'rgba(60, 90, 140, ' + alpha.toFixed(3) + ')'
            : 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';
        } else {
          ctx.fillStyle = 'hsla(' + star.hue + ', 90%, ' + (light ? '42%' : '78%') + ', ' + alpha.toFixed(3) + ')';
        }
        ctx.beginPath();
        ctx.arc(x, y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawMeteors(dt) {
      var light = document.documentElement.getAttribute('data-theme') === 'light';
      var headColor = light ? '70, 110, 180' : '210, 240, 255';
      for (var i = meteors.length - 1; i >= 0; i--) {
        var meteor = meteors[i];
        meteor.age += dt;
        if (meteor.age >= meteor.life) {
          meteors.splice(i, 1);
          continue;
        }
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;

        var progress = meteor.age / meteor.life;
        var fade = Math.sin(progress * Math.PI);
        var tailX = meteor.x - meteor.vx * 0.16;
        var tailY = meteor.y - meteor.vy * 0.16;
        var gradient = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
        gradient.addColorStop(0, 'rgba(' + headColor + ', ' + (0.9 * fade).toFixed(3) + ')');
        gradient.addColorStop(1, 'rgba(' + headColor + ', 0)');

        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
    }

    function frame(now) {
      if (!running) return;
      var dt = clamp((now - lastFrame) / 1000, 0, 0.05);
      lastFrame = now;

      var time = updateStars(dt);
      drawStars(time);
      spawnMeteor(now);
      drawMeteors(dt);

      raf(frame);
    }

    window.addEventListener('resize', throttleRaf(resize), { passive: true });
    window.addEventListener(
      'pointermove',
      function (event) {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.active = true;
      },
      { passive: true }
    );
    window.addEventListener('pointerleave', function () {
      pointer.active = false;
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        running = false;
      } else if (!running) {
        running = true;
        lastFrame = performance.now();
        raf(frame);
      }
    });

    resize();
    lastFrame = performance.now();
    raf(frame);
  }

  /* --------------------------- 打字机效果 ---------------------------- */

  function initTypewriter() {
    var target = document.getElementById('typewriter');
    if (!target) return;
    if (reduceMotion) return;

    var phrases = ['看见世界的另一种颜色', '听见风穿过山谷', '等一场没有预告的日落', '把星河收进旅途'];
    var phraseIndex = 0;
    var charIndex = target.textContent.length;
    var deleting = false;
    var timer = null;

    function tick() {
      var phrase = phrases[phraseIndex];
      if (!deleting) {
        charIndex++;
        target.textContent = phrase.slice(0, charIndex);
        if (charIndex >= phrase.length) {
          deleting = true;
          timer = setTimeout(tick, 1900);
          return;
        }
        timer = setTimeout(tick, 95);
      } else {
        charIndex--;
        target.textContent = phrase.slice(0, Math.max(0, charIndex));
        if (charIndex <= 0) {
          deleting = false;
          phraseIndex = (phraseIndex + 1) % phrases.length;
          timer = setTimeout(tick, 380);
          return;
        }
        timer = setTimeout(tick, 45);
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        clearTimeout(timer);
      } else {
        clearTimeout(timer);
        timer = setTimeout(tick, 900);
      }
    });

    timer = setTimeout(tick, 2400);
  }

  /* --------------------------- 数字滚动 ---------------------------- */

  function initCounters() {
    var nums = Array.prototype.slice.call(document.querySelectorAll('.stat-num[data-count]'));
    if (!nums.length) return;

    var started = false;

    function format(value) {
      return value.toLocaleString('zh-CN');
    }

    function animate() {
      nums.forEach(function (num) {
        var target = parseInt(num.getAttribute('data-count'), 10) || 0;
        var duration = reduceMotion ? 0 : 1400;
        var start = 0;
        var begin = performance.now();

        function step(now) {
          if (!duration) {
            num.textContent = format(target);
            return;
          }
          var progress = clamp((now - begin) / duration, 0, 1);
          var eased = 1 - Math.pow(1 - progress, 3);
          var value = Math.round(start + (target - start) * eased);
          num.textContent = format(value);
          if (progress < 1) raf(step);
        }
        raf(step);
      });
    }

    var section = document.getElementById('stats');
    if (!section || !('IntersectionObserver' in window)) {
      animate();
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !started) {
            started = true;
            animate();
            observer.disconnect();
          }
        });
      },
      { threshold: 0.35 }
    );
    observer.observe(section);
  }

  /* --------------------------- 卡片倾斜与聚光 ---------------------------- */

  function initCardTilt() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
    if (!cards.length || reduceMotion) return;

    cards.forEach(function (card) {
      var frame = null;

      card.addEventListener(
        'pointermove',
        function (event) {
          var rect = card.getBoundingClientRect();
          var px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
          var py = clamp((event.clientY - rect.top) / rect.height, 0, 1);

          if (frame) cancelRaf(frame);
          frame = raf(function () {
            var rotateY = (px - 0.5) * 12;
            var rotateX = (0.5 - py) * 10;
            card.style.transform =
              'perspective(900px) rotateX(' + rotateX.toFixed(2) + 'deg) rotateY(' + rotateY.toFixed(2) + 'deg) translateY(-6px)';
            card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
            card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
          });
        },
        { passive: true }
      );

      card.addEventListener('pointerleave', function () {
        if (frame) cancelRaf(frame);
        card.style.transform = '';
      });

      card.addEventListener('focus', function () {
        card.style.transform = 'translateY(-6px)';
      });
      card.addEventListener('blur', function () {
        card.style.transform = '';
      });
    });
  }

  /* --------------------------- 分类筛选 ---------------------------- */

  function initFilters() {
    var bar = document.getElementById('filters');
    if (!bar) return;

    var buttons = Array.prototype.slice.call(bar.querySelectorAll('.filter'));
    var cards = Array.prototype.slice.call(document.querySelectorAll('#cards .card'));

    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        var filter = button.getAttribute('data-filter') || 'all';

        buttons.forEach(function (item) {
          item.classList.toggle('active', item === button);
          item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
        });

        cards.forEach(function (card) {
          var category = card.getAttribute('data-category');
          var show = filter === 'all' || category === filter;
          card.classList.toggle('hidden', !show);
        });
      });
    });
  }

  /* --------------------------- 滚动：导航 / 视差 ---------------------------- */

  function initScrollEffects() {
    var nav = document.getElementById('nav');
    var parallaxItems = Array.prototype.slice.call(document.querySelectorAll('.parallax'));

    function update() {
      var scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;

      if (nav) nav.classList.toggle('scrolled', scrollY > 24);

      if (!reduceMotion) {
        parallaxItems.forEach(function (item) {
          var speed = parseFloat(item.getAttribute('data-speed')) || 0.2;
          item.style.transform = 'translateY(' + (scrollY * speed).toFixed(2) + 'px)';
        });
      }
    }

    var onScroll = throttleRaf(update);
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  /* --------------------------- 滚动显现 ---------------------------- */

  function initReveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!items.length) return;

    if (!('IntersectionObserver' in window) || reduceMotion) {
      items.forEach(function (item) {
        item.classList.add('visible');
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          el.classList.add('visible');
          observer.unobserve(el);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
    );

    items.forEach(function (item) {
      observer.observe(item);
    });
  }

  /* --------------------------- 页脚年份 ---------------------------- */

  function initYear() {
    var year = document.getElementById('year');
    if (year) year.textContent = String(new Date().getFullYear());
  }

  /* --------------------------- 启动 --------------------------- */

  function bootstrap() {
    initTheme();
    initCursorGlow();
    initStarfield();
    initTypewriter();
    initCounters();
    initCardTilt();
    initFilters();
    initScrollEffects();
    initReveal();
    initYear();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();