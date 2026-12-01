// Common UTC calendar; a launched sortie keeps its rules even across a rotation boundary.
const ArcadeOps = (() => {
  const windowMs = 3 * 86400000,
    epoch = Date.UTC(2026, 10, 22);
  const modes = [
    {
      id: 'boss',
      name: 'Большой босс',
      en: 'Big Boss',
      icon: 'crown',
      tag: '30 очков',
      info: 'В каждой команде один Босс. Его уничтожение даёт 5 очков, остальные машины — по 1. Все возвращаются до победных 30.'
    },
    {
      id: 'gravity',
      name: 'Гравитация',
      en: 'Gravity Force',
      icon: 'orbit',
      tag: 'Низкая гравитация',
      info: 'Выстрелы, таран и гребни холмов подбрасывают машины. У быстрых танков и ПТ есть реактивный прыжок.'
    },
    {
      id: 'uprising',
      name: 'Возрождение',
      en: 'Uprising',
      icon: 'pulse',
      tag: '3 жизни',
      info: 'Наносите урон и собирайте кровь. Между жизнями можно купить одну из двух случайных способностей.'
    },
    {
      id: 'hybrid',
      name: 'Гравирождение',
      en: 'Gravitizing',
      icon: 'orbit',
      tag: '3 жизни + прыжки',
      info: 'Низкая гравитация и реактивные прыжки сочетаются с тремя жизнями, кровью и выбором способностей.'
    },
    {
      id: 'mad',
      name: 'Безумные игры',
      en: 'Mad Games',
      icon: 'bolt',
      tag: '2 модификации',
      info: 'Одна жизнь, одна случайная активная и одна пассивная модификация: таран, вампиризм или ускоренная перезарядка.'
    },
    {
      id: 'burn',
      name: 'Выживание',
      en: 'Burning Games',
      icon: 'flame',
      tag: '2 жизни',
      info: 'Прочность постоянно убывает. Попадание по врагу лечит стрелка, по союзнику — союзника. При гибели машина взрывается.'
    }
  ];
  const names = {
    wave: 'Ударная волна',
    heal: 'Ремонтное поле',
    well: 'Чёрная дыра',
    blast: 'Подрыв',
    poison: 'Ядовитое облако',
    cloak: 'Невидимость',
    rewind: 'Откат времени',
    chain: 'Цепная молния',
    double: 'Двойной выстрел',
    feign: 'Ложная гибель',
    ram: 'Усиленный таран',
    leech: 'Вампиризм',
    loader: 'Быстрая перезарядка'
  };
  const roles = { wave: 'Босс', heal: 'Медик', well: 'Гравитон', blast: 'Подрывник', poison: 'Отравляющий' };
  const powers = ['cloak', 'rewind', 'chain', 'double', 'feign'];
  const cost = { cloak: 1, feign: 1, double: 2, rewind: 2, chain: 3 };
  const side = (u) => Number(u.team === 'enemy'),
    dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let anchor = null,
    sampledAt = -Infinity,
    clockRequest = null;
  function now() {
    return typeof Accounts !== 'undefined' && Accounts.active
      ? Accounts.now()
      : anchor
        ? anchor.ms + performance.now() - anchor.at
        : Date.now();
  }
  // Use the preview host's UTC Date rather than a guest's adjustable wall clock when online.
  // file:// must remain entirely offline. Never contact a production game service for this clock.
  function syncClock() {
    if (!/^https?:$/.test(location.protocol) || performance.now() - sampledAt < 900000) return clockRequest;
    sampledAt = performance.now();
    return (clockRequest = fetch('index.html?rotation-clock=' + Math.floor(sampledAt), {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(4500)
    })
      .then((r) => {
        const ms = Date.parse(r.headers.get('Date'));
        if (r.ok && Number.isFinite(ms)) anchor = { ms, at: performance.now() };
      })
      .catch(() => {
        /* keep the last trusted sample, otherwise the offline UTC calendar */
      }));
  }
  function current(ms = now()) {
    const w = Math.floor((ms - epoch) / windowMs),
      i = ((w % modes.length) + modes.length) % modes.length;
    return { mode: modes[i], next: modes[(i + 1) % modes.length], end: epoch + (w + 1) * windowMs, index: i };
  }
  const heal = (u, n) => {
    if (!u.dead) u.hp = Math.min(u.maxHp, u.hp + n);
  };
  class Match {
    constructor(id, units, player, random = Math.random) {
      this.mode = modes.find((m) => m.id === id);
      if (!this.mode) throw Error('Неизвестный режим');
      this.units = units;
      this.player = player;
      this.random = random;
      this.time = 0;
      this.score = [0, 0];
      this.fields = [];
      this.winner = null;
      this.pulse = 0;
      this.gravity = id === 'gravity' || id === 'hybrid';
      this.upgrades = id === 'uprising' || id === 'hybrid';
      const lives = id === 'boss' ? Infinity : this.upgrades ? 3 : id === 'burn' ? 2 : 1;
      for (const u of units) {
        const op = (u.op = {
          spawn: [u.x, u.y, u.angle],
          lives,
          blood: 0,
          meter: 0,
          down: false,
          active: null,
          passive: null,
          boss: false,
          ready: 0,
          jumpReady: 0,
          cloak: 0,
          feign: 0,
          double: false,
          choices: [],
          history: [],
          nextBrain: 2 + random() * 5
        });
        if (id === 'boss') op.active = this.pick(['heal', 'well', 'blast', 'poison']);
        if (id === 'mad') {
          op.active = this.pick(powers);
          op.passive = this.pick(['ram', 'leech', 'loader']);
          if (op.passive === 'loader') {
            u.reloadTime *= 0.72;
            u.shotDelay *= 0.72;
          }
        }
      }
      if (id === 'boss')
        for (const team of [0, 1]) {
          const boss = this.pick(units.filter((u) => side(u) === team));
          boss.op.boss = true;
          boss.op.active = 'wave';
          boss.maxHp *= 5;
          boss.hp = boss.maxHp;
          boss.reloadTime *= 0.55;
          boss.shotDelay *= 0.65;
        }
    }
    pick(items) {
      return items[Math.floor(this.random() * items.length)];
    }
    nearby(u, r, opposed = true) {
      return this.units.filter(
        (v) => v !== u && !v.dead && (side(v) !== side(u)) === opposed && dist(u, v) <= r
      );
    }
    hidden(u) {
      return !!u.op && (u.op.cloak > this.time || u.op.feign > this.time);
    }
    canJump(u) {
      return this.gravity && (DB[u.id].speed >= 50 || ['lt', 'td'].includes(DB[u.id].cls));
    }
    lift(u, v) {
      if (!u.dead) {
        u.airborne = true;
        u.riseSpeed = Math.max(u.riseSpeed || 0, v);
      }
    }
    jump(u) {
      if (u.dead || !this.canJump(u) || u.op.jumpReady > this.time) return false;
      this.lift(u, 8);
      u.op.jumpReady = this.time + 14;
      this.fx(u, '#80e5ee');
      return true;
    }
    fx(u, color) {
      spawnParticles(u.x, u.y, color, 12, 2.5, 28, (u.rideHeight || 0) + 6);
    }
    fired(u) {
      if (!u.op) return;
      u.op.cloak = u.op.feign = 0;
      u.op.double = false;
      if (this.gravity) this.lift(u, Math.min(6, 2 + u.dmg / 170));
    }
    hit(u, v, n, shot = true) {
      if (!u?.op || side(u) === side(v) || n <= 0) return;
      if (this.upgrades) {
        u.op.meter += n / Math.max(1, v.maxHp);
        while (u.op.meter >= 0.4) {
          u.op.blood++;
          u.op.meter -= 0.4;
        }
      }
      if (shot && this.gravity) this.lift(v, Math.min(5, 1.5 + n / 170));
      if (shot && (this.mode.id === 'burn' || u.op.passive === 'leech'))
        heal(u, n * (this.mode.id === 'burn' ? 0.65 : 0.35));
      v.op.lastDealer = u;
      v.op.lastHit = this.time;
    }
    harm(v, n, u) {
      if (v.dead || !(n > 0)) return;
      const dealt = Math.min(v.hp, n);
      v.hp = Math.max(0, v.hp - dealt);
      if (u) {
        this.hit(u, v, dealt, false);
        if (side(v) !== side(u)) creditDamage(u, dealt);
      }
      if (v.hp === 0) finishUnit(v, u);
    }
    shove(from, to, force) {
      const d = dist(from, to) || 1;
      TrackContact.move(
        to,
        ((to.x - from.x) / d) * force,
        ((to.y - from.y) / d) * force,
        GameState.navigation
      );
    }
    activate(u) {
      const s = u.op,
        a = s?.active;
      if (!a || u.dead || s.ready > this.time) return false;
      const near = this.nearby(u, 195).sort((a, b) => dist(u, a) - dist(u, b));
      if (u.bot && !near.length && ['wave', 'blast', 'well', 'poison'].includes(a)) return false;
      switch (a) {
        case 'wave':
          for (const v of near) {
            this.shove(u, v, 32);
            this.lift(v, 5);
            this.harm(v, v.maxHp * 0.08, u);
          }
          break;
        case 'heal':
          for (const v of [u, ...this.nearby(u, 190, false)]) {
            heal(v, v.maxHp * 0.25);
            this.fx(v, '#8adaad');
          }
          break;
        case 'well':
        case 'poison': {
          const p = near[0] || u;
          this.fields.push({ x: p.x, y: p.y, owner: u, kind: a, until: this.time + 5, next: this.time });
          break;
        }
        case 'blast':
          for (const v of near) this.harm(v, v.maxHp * 0.23, u);
          break;
        case 'cloak':
          s.cloak = this.time + 8;
          break;
        case 'feign':
          s.feign = this.time + 7;
          u.driveSpeed = u.vx = u.vy = 0;
          break;
        case 'rewind': {
          const p = s.history[0];
          if (!p) return false;
          u.x = p.x;
          u.y = p.y;
          u.angle = p.a;
          u.hp = Math.min(u.maxHp, Math.max(u.hp, p.hp));
          TrackDrive.place(u);
          break;
        }
        case 'chain': {
          let node = u;
          const struck = new Set();
          for (let i = 0; i < 3; i++) {
            const v = this.units
              .filter((v) => !v.dead && side(v) !== side(u) && !struck.has(v) && dist(node, v) < 195)
              .sort((a, b) => dist(a, node) - dist(b, node))[0];
            if (!v) break;
            this.harm(v, v.maxHp * (0.24 - 0.04 * i), u);
            this.fx(v, '#a8beff');
            struck.add(v);
            node = v;
          }
          if (!struck.size) return false;
          break;
        }
        case 'double':
          if (s.double) return false;
          s.double = true;
          break;
        default:
          return false;
      }
      this.fx(u, a === 'poison' ? '#98df60' : '#a4c9ff');
      s.ready = this.time + (s.boss ? 12 : 16);
      return true;
    }
    choose(u, index) {
      const s = u.op,
        a = s.choices[index];
      if (!s.down || !s.choices.length || !a || s.blood < cost[a]) return false;
      s.blood -= cost[a];
      s.active = a;
      s.choices = [];
      return true;
    }
    killed(u) {
      const s = u.op;
      s.down = true;
      s.lives--;
      s.backAt = this.time + (this.upgrades ? 8 : 4);
      s.choices = [];
      s.double = false;
      s.cloak = s.feign = 0;
      const enemy = 1 - side(u);
      this.score[enemy] += s.boss ? 5 : 1;
      if (this.mode.id === 'boss' && this.score[enemy] >= 30 && this.winner === null) this.winner = enemy;
      if (this.upgrades && s.lives > 0) {
        s.blood += 2;
        const first = this.pick(powers);
        s.choices = [first, this.pick(powers.filter((p) => p !== first))];
        if (u !== this.player)
          this.choose(
            u,
            s.choices.findIndex((p) => cost[p] <= s.blood)
          );
      }
      if (this.mode.id === 'burn') {
        this.fx(u, '#ff8845');
        for (const v of this.nearby(u, 150)) this.harm(v, v.maxHp * 0.32 * (1 - dist(u, v) / 190), u);
      }
      if (s.lastDealer?.op && this.time - s.lastHit < 6) s.lastDealer.op.blood += 2;
    }
    revive(u) {
      const s = u.op;
      [u.x, u.y, u.angle] = s.spawn;
      u.dead = false;
      u.hp = u.maxHp;
      u.vx = u.vy = u.driveSpeed = u.yawRate = u.landingSpeed = 0;
      u.tAngle = u.lookYaw = u.angle;
      u.trackBroken = u.onFire = false;
      u.submersion = u.engineRestartAt = u.trackRepairAt = 0;
      u.drownTimer = null;
      for (const k in u.critTimers) u.critTimers[k] = 0;
      u.aimPitch = u.lookPitch = u.pitchVel = u.rollVel = u.swayPitch = u.swayRoll = 0;
      u.isMoving = false;
      u.speedKmh = 0;
      if (u.calibration) {
        u.calibration.active = false;
        u.calibration.until = null;
      }
      u.nextShot = 0;
      u.isReloading = false;
      u.curMag = u.magSize;
      u.justFired = false;
      u.fireTimer = 0;
      s.down = false;
      s.choices = [];
      s.history = [];
      s.lastDealer = null;
      s.ready = this.time;
      s.jumpReady = this.time;
      TrackDrive.place(u);
      if (u.bot && u.formationSlot) BotAI.attach(u, u.formationSlot, GameState.navigation);
      this.fx(u, '#7edcc0');
      updateScoreboard();
    }
    tick(dt) {
      this.time += dt;
      this.pulse += dt;
      const second = this.pulse >= 1;
      if (second) this.pulse -= 1;
      for (const f of this.fields) {
        if (f.until <= this.time || f.next > this.time) continue;
        f.next = this.time + 0.3;
        this.fx(f, f.kind === 'well' ? '#9d82ff' : '#92da59');
        for (const v of this.units)
          if (!v.dead && side(v) !== side(f.owner) && dist(v, f) < 112) {
            if (f.kind === 'well') this.shove(f, v, -4);
            else this.harm(v, v.maxHp * 0.011, f.owner);
          }
      }
      this.fields = this.fields.filter((f) => f.until > this.time);
      for (const u of this.units) {
        const s = u.op;
        if (!u.dead) {
          if (second) {
            s.history.push({ x: u.x, y: u.y, a: u.angle, hp: u.hp });
            if (s.history.length > 5) s.history.shift();
          }
          if (this.mode.id === 'burn') this.harm(u, dt * u.maxHp * 0.006, null);
          if (u.bot && !u.dead && this.time >= s.nextBrain) {
            s.nextBrain = this.time + 2 + this.random() * 2;
            if (u.bot.target || this.nearby(u, 170).length) {
              this.activate(u);
              if (this.canJump(u) && this.random() < 0.4) this.jump(u);
            } else if (s.active === 'heal' && u.hp < u.maxHp * 0.8) this.activate(u);
          }
        }
      }
      // Mark each wreck once, including cascades from a death blast or environmental damage.
      let next;
      while ((next = this.units.find((u) => u.dead && !u.op.down))) this.killed(next);
      if (this.winner === null && this.mode.id !== 'boss')
        for (const team of [0, 1])
          if (!this.units.some((u) => side(u) === team && (!u.dead || u.op.lives > 0))) {
            this.winner = 1 - team;
            break;
          }
      if (this.winner === null)
        for (const u of this.units) if (u.dead && u.op.lives > 0 && u.op.backAt <= this.time) this.revive(u);
      return this.winner;
    }
  }
  return { current, now, syncClock, windowMs, epoch, modes, Match, names, roles, cost };
})();
