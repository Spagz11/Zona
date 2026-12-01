// The first-person game: renderer, world streaming, player movement,
// interaction, survival and saving.

import * as THREE from '../../lib/three.module.min.js';
import { buildPlan, MAP, PAGE } from '../world/plan.js';
import { PagedWorld } from '../world/paged.js';
import { initMaterials, MAT, shared, setAnisotropy, canvasTex } from '../render3d/materials.js';
import { loadTextures } from '../render3d/textures.js';
import { Terrain, TCHUNK } from '../render3d/terrain.js';
import { Vegetation } from '../render3d/vegetation.js';
import { buildBuilding, buildDoor, buildShell, FURN_TOP } from '../render3d/buildings.js';
import { carMesh, poleMesh, wireLines, wellMesh, standMesh, chunkProps, sandbagMesh, containerMesh, tankMesh, barrierMesh, flagMesh } from '../render3d/props.js';
import { Mesher, color } from '../render3d/mesher.js';
import { propMesh, PROPS } from '../render3d/props2.js';
import { moveCircle, circleHitsRects, rectsAt } from './collide.js';
import { S } from '../world/tiles.js';
import { spawnBuildingLoot, spawnStandLoot, respawnLoot, starterKit } from '../items/loot.js';
import { Equipment } from '../items/inventory.js';
import { iconCanvas } from '../items/icons.js';
import { PlayerInventory } from './playerInv.js';
import { Survival } from './survival.js';
import { StatusHUD } from '../ui/status.js';
import { InventoryUI } from '../ui/inventoryUI.js';
import { loadSave, writeSave, restoreWorld } from './save.js';
import { makeCanvas } from '../render/art.js';
import { hash2 } from '../rng.js';
import { Combat } from './combat.js';
import { Infected } from './infected.js';
import { People } from './npc.js';
import { G } from '../world/tiles.js';
import { Environment } from './environment.js';
import { Admin } from '../ui/admin.js';
import { buildOverview } from '../world/overview.js';
import { FarLand } from '../render3d/farland.js';
import { Gyro } from './gyro.js';
import { Grade } from '../render3d/grade.js';
import { MapView, Compass } from '../ui/mapview.js';
import * as sfx from '../audio/audio.js';

const R = 0.28;           // player radius
const EYE = 1.62, EYE_CROUCH = 1.0;
const WALK = 2.0, RUN = 5.0, CROUCH = 1.3;
const QUALITY = {
  low: { ratio: 1, shadows: 0, view: 95, grass: 24 },
  med: { ratio: 1.5, shadows: 1024, view: 140, grass: 40 },
  high: { ratio: 2, shadows: 2048, view: 190, grass: 56 },
};

export class Game {
  constructor(controls) {
    this.controls = controls;
    this.chunks = new Map();
    this.itemMeshes = new Map();
    this.bodies = [];
    this.lives = 1;
    this.isDead = false;
    this.admin = { god: false, infAmmo: false, invisible: false, speed: 1, hitboxes: false };
  }

  async init(onProgress) {
    const c = this.controls;
    // ---- Renderer, scene, camera --------------------------------------------
    const q = QUALITY[c.settings.quality] || QUALITY.med;
    this.renderer = new THREE.WebGLRenderer({ antialias: c.settings.quality === 'high', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('game').appendChild(this.renderer.domElement);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    await loadTextures(this.renderer.capabilities.getMaxAnisotropy(), onProgress);
    initMaterials();

    this.grade = new Grade(this.renderer, c.settings.quality);
    this.grade.setSize(window.innerWidth, window.innerHeight);
    this.scene = new THREE.Scene();
    const fogCol = new THREE.Color('#a9ada2');
    this.scene.background = fogCol;
    this.scene.fog = new THREE.Fog(fogCol, q.view * 0.25, q.view);
    this.camera = new THREE.PerspectiveCamera(+c.settings.fov || 75, window.innerWidth / window.innerHeight, 0.05, q.view + 20);
    this.camera.rotation.order = 'YXZ';

    // Overcast late-autumn light
    this.hemi = new THREE.HemisphereLight(0xd4dade, 0x6a6250, 1.9);
    this.scene.add(this.hemi);
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(this.ambientLight);
    this.sun = new THREE.DirectionalLight(0xfff0dc, 1.25);
    this.sun.castShadow = q.shadows > 0;
    this.sun.shadow.mapSize.set(q.shadows || 1024, q.shadows || 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.sunDir = new THREE.Vector3(-0.55, 0.62, -0.35).normalize();
    this.scene.add(this.sun, this.sun.target);
    this.quality = q;

    // ---- World (streamed in 256 m pages around the player) -----------------
    const w = this.world = new PagedWorld(buildPlan());
    const save = loadSave();
    if (save) restoreWorld(w, save);
    this.bodies = save?.bodies || [];
    this.lives = save?.lives || 1;
    this.doorsByBuilding = new Map();
    this.swinging = new Set();
    for (const d of w.doors.values()) { if (!this.doorsByBuilding.has(d.building)) this.doorsByBuilding.set(d.building, []); this.doorsByBuilding.get(d.building).push(d); }

    onProgress?.(0.95, 'Drawing the landscape');
    await new Promise((r) => setTimeout(r, 0));
    this.overview = buildOverview(w.plan);
    this.farland = new FarLand(w.plan, this.overview);
    this.scene.add(this.farland.mesh);
    this.env = new Environment(this, save?.env);
    this.terrain = new Terrain(w);
    this.veg = new Vegetation(w);
    this.static = new THREE.Group();
    this.scene.add(this.static);
    this.buildingMeshes = new Map();   // building id -> { lod, group, doors }
    this.buildings = [];               // detailed building groups near you (for line of sight)
    this.doorMeshes = [];
    this.propList = this.collectProps();
    this.propMeshes = new Map();
    this.tvList = [];
    this.water();
    this.tvLightsInit();

    // ---- Player -------------------------------------------------------------
    const saved = save && !save.dead ? save.player : null;
    const spawn = saved || this.randomSpawn();
    w.loadNow(spawn.x, spawn.y, 300, (pg) => this.onPageReady(pg));
    this.player = { x: spawn.x, y: spawn.y, angle: spawn.angle || 0, pitch: 0, feetY: 0, vy: 0, crouch: 0, bob: 0, standing: null };
    if (circleHitsRects(w, this.player, R)) this.unstick(this.player);
    this.player.feetY = this.groundAt(this.player.x, this.player.y);
    this.drawBodies();
    this.survival = new Survival(saved ? save.survival : null);
    this.inv = new PlayerInventory(this, saved ? Equipment.fromJSON(save.equipment) : new Equipment());
    if (!saved) this.inv.wearStarter(starterKit());
    this.status = new StatusHUD();
    this.invUI = new InventoryUI(this);
    this.combat = new Combat(this);
    this.infected = new Infected(this);
    this.people = new People(this);
    this.adminUI = new Admin(this);
    this.mapView = new MapView(this);
    this.compass = new Compass();
    this.gyro = save?.gyro ? new Gyro(this, save.gyro.x, save.gyro.z, save.gyro.h) : null;

    // ---- Input hooks ----------------------------------------------------------
    c.interactHandler = () => this.interact();
    c.inventoryHandler = () => this.openInventory();
    c.newLifeHandler = () => this.newLife(true);
    c.onChange = (s) => this.applySettings(s);
    c.fireDown = () => this.combat.pressFire();
    c.fireUp = () => this.combat.releaseFire();
    c.aimHandler = () => this.combat.toggleAim();
    c.reloadHandler = () => this.combat.startReload();
    c.swapHandler = () => this.combat.swapWeapon();
    c.zoomHandler = () => this.combat.cycleZoom();
    c.lightHandler = () => { this.lightOn = !this.lightOn; sfx.clicks(1, 0, 3000); };
    // flashlight: a spotlight that follows your view
    this.torch = new THREE.SpotLight(0xfff2d8, 0, 38, 0.45, 0.55, 1.4);
    this.scene.add(this.torch, this.torch.target);
    this.lightOn = false;
    document.getElementById('btn-respawn').onclick = () => this.newLife(false);
    const saveNow = () => { if (!this.isDead) writeSave(this); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
    window.addEventListener('pagehide', saveNow);
    window.addEventListener('resize', () => this.resize());
    window.__zonaScene = this;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 3;
    this.timers = { save: 0, loot: 0, items: 0, target: 0, fps: 0, status: 0 };
    this.target = null;

    // build the buildings and chunks around the player before the first frame
    this.streamBuildings(1e9);
    this.streamProps();
    this.spawnPendingLoot();
    for (let i = 0; i < 200; i++) if (!this.streamChunks(true)) break;
    this.syncItems();
    if (!saved) setTimeout(() => this.controls.toast(save ? 'You wake up somewhere new...' : 'You wake up by the road. Find food, water and warm clothes.', 4500), 600);

    this.last = performance.now();
    const loop = (t) => {
      requestAnimationFrame(loop);
      try { this.frame(t); } catch (e) { if (!this._errShown) { this._errShown = true; console.error(e); this.controls.toast('Error: ' + e.message, 6000); } }
    };
    requestAnimationFrame(loop);
  }

  drawHitboxes() {
    const w = this.world, p = this.player, pts = [], seen = new Set(), tmp = [];
    for (let ty = Math.floor(p.y) - 22; ty <= Math.floor(p.y) + 22; ty++) for (let tx = Math.floor(p.x) - 22; tx <= Math.floor(p.x) + 22; tx++) {
      tmp.length = 0;
      rectsAt(w, tx, ty, tmp);
      for (const r of tmp) {
        const key = r.join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const [x0, z0, x1, z1] = r, y0 = this.groundAt((x0 + x1) / 2, (z0 + z1) / 2) + 0.02, y1 = y0 + 1.6;
        const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
        for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; pts.push(ax, y0, az, bx, y0, bz, ax, y1, az, bx, y1, bz, ax, y0, az, ax, y1, az); }
      }
    }
    if (this.hitMesh) { this.scene.remove(this.hitMesh); this.hitMesh.geometry.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.hitMesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xff7a00, depthTest: false, transparent: true, opacity: 0.85 }));
    this.hitMesh.renderOrder = 10;
    this.scene.add(this.hitMesh);
  }

  // the AI can't see you (admin invisibility, or up in the air)
  get unseen() { const v = this.player.vehicle; return this.admin.invisible || !!(v && v.altitude > 3); }

  // admin tools: a gyrocopter in front of you
  spawnGyro() {
    const p = this.player;
    if (p.vehicle) return;
    if (this.gyro) this.gyro.remove();
    const x = p.x + Math.cos(p.angle) * 6, z = p.y + Math.sin(p.angle) * 6;
    this.gyro = new Gyro(this, x, z, p.angle);
    this.controls.toast('Gyrocopter ready. Walk up to it and tap the hand button.');
  }

  // ---- Scenery helpers -------------------------------------------------------
  // The sea: one large water plane that follows you along the coast
  water() {
    const geo = new THREE.PlaneGeometry(1600, 1600);
    geo.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(geo, MAT.water);
    this.sea.position.y = -0.25;
    this.sea.receiveShadow = true;
    this.scene.add(this.sea);
  }

  // TVs share two flickering lights (more lights would slow every material down)
  tvLightsInit() {
    const { c, ctx } = makeCanvas(16, 12);
    this.tvCanvas = { c, ctx };
    this.tvTex = canvasTex(c, { repeat: false });
    this.tvLights = [new THREE.PointLight(0xa8c0e0, 0, 6, 1.5), new THREE.PointLight(0xa8c0e0, 0, 6, 1.5)];
    for (const l of this.tvLights) this.scene.add(l);
  }

  // Every static prop on the map, created only when you get close
  collectProps() {
    const w = this.world, P = w.plan, list = [];
    const add = (x, z, make) => list.push({ x, z, make });
    for (const car of P.cars) add(car.x, car.y, () => carMesh(car, w.heightAt(car.x, car.y)));
    for (const sb of P.sandbags) add(sb.x, sb.z, () => sandbagMesh(sb, w.heightAt(sb.x, sb.z)));
    for (const c2 of P.containers) add(c2.x, c2.z, () => containerMesh(c2, w.heightAt(c2.x, c2.z)));
    for (const t of P.tanks) add(t.x, t.z, () => tankMesh(t, w.heightAt(t.x, t.z)));
    for (const b of P.barriers) add(b.x, b.z, () => barrierMesh(b, w.heightAt(b.x, b.z)));
    for (const f of P.flags) add(f.x, f.z, () => flagMesh(f, w.heightAt(f.x, f.z)));
    // landmarks (cranes, lighthouse, ships, towers) are seen from much further away
    this.bigProps = [];
    for (const pr of P.props || []) {
      const it = { x: pr.x, z: pr.z, make: () => propMesh(pr, PROPS[pr.type].water ? 0 : P.height(pr.x, pr.z)), big: Math.max(0, ...PROPS[pr.type].rects.map((r) => r[4])) > 10 || PROPS[pr.type].water };
      if (it.big) this.bigProps.push(it); else list.push(it);
    }
    for (const wl of P.wells) add(wl.tx + 0.5, wl.ty + 0.5, () => wellMesh(wl.tx + 0.5, w.heightAt(wl.tx + 0.5, wl.ty + 0.5), wl.ty + 0.5));
    for (const st of w.stands) {
      st.ladder = { x: st.x + Math.cos(st.angle) * 1.5, z: st.z + Math.sin(st.angle) * 1.5 };
      add(st.x, st.z, () => { st.groundY = w.heightAt(st.x, st.z); return standMesh(st, st.groundY); });
    }
    // spatial buckets (256 m)
    const grid = new Map();
    for (const it of list) { const k = Math.floor(it.z / PAGE) * 1000 + Math.floor(it.x / PAGE); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(it); }
    return grid;
  }

  onPageReady(pg) {
    // fresh loot the first time an area is visited
    this.pendingLoot = true;
    for (const tv of pg.tvs) this.tvList.push(tv);
  }

  // Loot for buildings and stands whose ground is now fully generated
  spawnPendingLoot() {
    const w = this.world, p = this.player, now = Date.now();
    for (const pg of w.pages.values()) {
      if (!pg.ready || pg.lootDone) continue;
      const reg = w.byPage.get(pg.py * (MAP / PAGE) + pg.px);
      let all = true;
      for (const b of reg ? reg.buildings : []) {
        if (b.lootTime !== undefined || b.x < pg.x0 || b.y < pg.y0 || b.x >= pg.x0 + PAGE || b.y >= pg.y0 + PAGE) continue;
        if (!(w.ready(b.x, b.y) && w.ready(b.x + b.w - 1, b.y + b.h - 1))) { all = false; continue; }
        b.lootTime = now; spawnBuildingLoot(w, b);
      }
      for (const st of reg ? reg.stands : []) {
        const i = w.stands.indexOf(st);
        if (st.lootTime === undefined) { st.groundY = w.heightAt(st.x, st.z); st.lootTime = now; spawnStandLoot(w, st, i); }
      }
      if (all) pg.lootDone = true;
    }
  }

  // Buildings: detailed when close, a simple shell further away, nothing beyond
  // Buildings near you get full detail, further ones a simple shell. Nearest first,
  // within a small time budget per frame, so the house in front of you is never missing.
  streamBuildings(budgetMs = 4) {
    const w = this.world, p = this.player;
    const near = 130, far = Math.max(this.quality.view * 2.4, 360);
    const seen = new Set(), todo = [];
    for (const pg of w.pages.values()) {
      const reg = w.byPage.get(pg.py * (MAP / PAGE) + pg.px);
      if (!reg) continue;
      for (const b of reg.buildings) {
        if (seen.has(b.id)) continue;
        seen.add(b.id);
        const d = Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)));
        const ready = w.ready(b.x, b.y) && w.ready(b.x + b.w - 1, b.y + b.h - 1);
        const want = d < near && ready ? 2 : d < far ? 1 : 0;
        const cur = this.buildingMeshes.get(b.id);
        if ((cur ? cur.lod : 0) !== want) todo.push([want === 2 ? d - 1000 : d, b, want, cur]);
      }
    }
    // buildings on pages that were dropped
    for (const [id, cur] of this.buildingMeshes) if (!seen.has(id)) this.removeBuilding(id, cur);
    todo.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now();
    for (const [, b, want, cur] of todo) {
      if (want && performance.now() - t0 > budgetMs) break;
      if (cur) this.removeBuilding(b.id, cur);
      if (!want) continue;
        w.buildingFloorY(b);
        if (want === 2) {
          const g = buildBuilding(w, b, this.terrain.tiles);
          g.userData.building = b;
          this.static.add(g); this.buildings.push(g);
          const doors = [];
          for (const d2 of this.doorsByBuilding.get(b.id) || []) {
            const pivot = buildDoor(w, d2, b.floorY);
            d2.mesh = pivot;
            if (d2.open) pivot.rotation.y = d2.closedRot + (d2.tx % 2 ? Math.PI / 2 : -Math.PI / 2);
            this.static.add(pivot); this.doorMeshes.push(pivot); doors.push(pivot);
          }
          this.buildingMeshes.set(b.id, { lod: 2, group: g, doors });
        } else {
          const g = buildShell(b);
          this.static.add(g);
          this.buildingMeshes.set(b.id, { lod: 1, group: g, doors: [] });
        }
    }
  }

  removeBuilding(id, cur) {
    this.static.remove(cur.group);
    cur.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    if (cur.lod === 2) {
      this.buildings = this.buildings.filter((g) => g !== cur.group);
      for (const dm of cur.doors) { this.static.remove(dm); dm.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
      this.doorMeshes = this.doorMeshes.filter((dm) => !cur.doors.includes(dm));
      for (const d2 of this.doorsByBuilding.get(id) || []) d2.mesh = null;
    }
    this.buildingMeshes.delete(id);
  }

  streamProps() {
    const p = this.player, R2 = Math.max(this.quality.view * 2.4, 360);
    const cx = Math.floor(p.x / PAGE), cz = Math.floor(p.y / PAGE);
    const want = new Set();
    for (let gz = cz - 2; gz <= cz + 2; gz++) for (let gx = cx - 2; gx <= cx + 2; gx++) for (const it of this.propList.get(gz * 1000 + gx) || []) {
      if (Math.hypot(it.x - p.x, it.z - p.y) > R2 || !this.world.ready(it.x, it.z)) continue;
      want.add(it);
      if (!this.propMeshes.has(it)) { const m = it.make(); this.static.add(m); this.propMeshes.set(it, m); }
    }
    for (const it of this.bigProps) {
      if (Math.hypot(it.x - p.x, it.z - p.y) > 1400) continue;
      want.add(it);
      if (!this.propMeshes.has(it)) { const m = it.make(); this.static.add(m); this.propMeshes.set(it, m); }
    }
    for (const [it, m] of this.propMeshes) if (!want.has(it)) { this.static.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.propMeshes.delete(it); }
  }

  // push the player out of anything they spawned inside
  unstick(p) {
    for (let r = 0.5; r < 12; r += 0.5) for (let a = 0; a < 6.28; a += 0.5) {
      const c = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      if (!circleHitsRects(this.world, c, R)) { p.x = c.x; p.y = c.y; return; }
    }
  }

  // Teleport (admin tools): load the area first
  teleport(x, z) {
    const p = this.player;
    this.world.loadNow(x, z, 260, (pg) => this.onPageReady(pg));
    p.x = x; p.y = z; p.standing = null; p.vy = 0;
    if (circleHitsRects(this.world, p, R)) this.unstick(p);
    p.feetY = this.groundAt(p.x, p.y);
    this.streamBuildings(60);
  }

  drawBodies() {
    if (this.bodyGroup) this.scene.remove(this.bodyGroup);
    this.bodyGroup = new THREE.Group();
    for (const b of this.bodies) {
      const m = new Mesher();
      const cloth = color('#4a4a44'), skin = color('#b08a70');
      m.box('grit', -0.2, 0, -0.55, 0.2, 0.2, 0.15, cloth);       // torso
      m.box('grit', -0.11, 0, 0.15, 0.11, 0.18, 0.37, skin);      // head
      m.box('grit', -0.19, 0, -1.4, -0.03, 0.16, -0.55, color('#3a4252'));
      m.box('grit', 0.03, 0, -1.4, 0.19, 0.14, -0.55, color('#3a4252'));
      m.box('grit', -0.42, 0, -0.5, -0.22, 0.14, 0.15, cloth);
      m.box('grit', 0.22, 0, -0.2, 0.42, 0.14, 0.45, cloth);
      const g = m.build();
      g.position.set(b.x, this.groundAt(b.x, b.y) + 0.01, b.y);
      g.rotation.y = -b.angle;
      const blood = new THREE.Mesh(new THREE.CircleGeometry(0.7, 10), new THREE.MeshLambertMaterial({ color: 0x3a0a06, transparent: true, opacity: 0.6, depthWrite: false }));
      blood.rotation.x = -Math.PI / 2; blood.position.set(b.x, this.groundAt(b.x, b.y) + 0.015, b.y);
      this.bodyGroup.add(g, blood);
    }
    this.scene.add(this.bodyGroup);
  }

  // ---- World queries ------------------------------------------------------------
  groundAt(x, z) {
    const w = this.world;
    const tx = Math.floor(x), ty = Math.floor(z);
    if (w.inBounds(tx, ty)) {
      const k = w.idx(tx, ty);
      const bid = w.building[k] - 1;
      if (bid >= 0) return w.buildings[bid].floorY;
      if (w.struct[k] === S.DOORWAY) { const d = w.doors.get(k); if (d) return w.buildings[d.building].floorY; }
    }
    return w.heightAt(x, z);
  }

  randomSpawn() {
    const pts = this.world.spawnPoints;
    const [x, y] = pts[Math.floor(Math.random() * pts.length)];
    return { x, y, angle: -Math.PI / 2 + (Math.random() - 0.5) };
  }

  // ---- Chunk streaming -----------------------------------------------------------
  streamChunks(force) {
    const p = this.player;
    const view = this.quality.view * (this.viewBoost || 1), grassR = this.quality.grass;
    const pcx = Math.floor(p.x / TCHUNK), pcy = Math.floor(p.y / TCHUNK);
    const maxC = Math.ceil(MAP / TCHUNK);
    // prefer chunks in the direction you're looking
    const fx = Math.cos(p.angle), fz = Math.sin(p.angle);
    const span = Math.ceil(view / TCHUNK) + 1;
    let best = null, bestD = Infinity;
    for (let cy = pcy - span; cy <= pcy + span; cy++) for (let cx = pcx - span; cx <= pcx + span; cx++) {
      if (cx < 0 || cy < 0 || cx >= maxC || cy >= maxC) continue;
      const d = Math.hypot((cx + 0.5) * TCHUNK - p.x, (cy + 0.5) * TCHUNK - p.y);
      if (d > view + TCHUNK * 0.75) continue;
      const key = `${cx},${cy}`;
      if (!this.world.ready(cx * TCHUNK + 1, cy * TCHUNK + 1)) continue;
      const ch = this.chunks.get(key);
      const want = d < grassR + TCHUNK * 0.7 ? 2 : d < 80 ? 1 : 0;
      if (ch && ch.detail === want) continue;
      const dot = d > 1 ? (((cx + 0.5) * TCHUNK - p.x) * fx + ((cy + 0.5) * TCHUNK - p.y) * fz) / d : 1;
      const score = d - (dot > 0.3 ? 60 : 0) + (ch ? 25 : 0);
      if (score < bestD) { bestD = score; best = { cx, cy, key, want, ch }; }
    }
    // unload far chunks
    for (const [key, ch] of this.chunks) {
      const [cx, cy] = key.split(',').map(Number);
      const d = Math.hypot((cx + 0.5) * TCHUNK - p.x, (cy + 0.5) * TCHUNK - p.y);
      if (d > Math.max(view, this.quality.view * 2.3) + TCHUNK * 1.6) this.unloadChunk(key, ch);
    }
    if (!best) return false;
    const { cx, cy, key, want, ch } = best;
    if (ch) {
      // only the vegetation needs rebuilding (detail level changed)
      this.scene.remove(ch.veg); ch.veg.userData.dispose();
      ch.veg = this.veg.buildChunk(cx, cy, want); ch.detail = want;
      this.scene.add(ch.veg);
      return true;
    }
    const terrain = this.terrain.buildChunk(cx, cy);
    const veg = this.veg.buildChunk(cx, cy, want);
    const props = chunkProps(this.world, cx, cy);
    this.scene.add(terrain, veg, props);
    this.chunks.set(key, { terrain, veg, props, detail: want });
    return true;
  }

  unloadChunk(key, ch) {
    this.scene.remove(ch.terrain, ch.veg, ch.props);
    ch.terrain.userData.dispose();
    ch.veg.userData.dispose();
    ch.props.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.chunks.delete(key);
  }

  // ---- Items lying around ---------------------------------------------------------
  itemMaterial(def) {
    if (!this._itemMats) this._itemMats = new Map();
    if (!this._itemMats.has(def.id)) {
      const t = canvasTex(iconCanvas(def), { repeat: false });
      this._itemMats.set(def.id, new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x2a2a24 }));
    }
    return this._itemMats.get(def.id);
  }

  itemY(e) {
    const w = this.world;
    if (e.y3 !== undefined) return e.y3;
    if (e.on && FURN_TOP[e.on] !== undefined && e.b >= 0) {
      // tall furniture: put the item on the floor in front of it instead
      if (FURN_TOP[e.on] > 1.3) {
        const tx = Math.floor(e.x), ty = Math.floor(e.y);
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (w.buildingAt(tx + dx, ty + dy) === e.b && !w.getFurn(tx + dx, ty + dy) && !w.struct[w.idx(tx + dx, ty + dy)]) { e.x = tx + dx + 0.5 + (Math.random() - 0.5) * 0.4; e.y = ty + dy + 0.5 + (Math.random() - 0.5) * 0.4; break; }
        }
        e.on = null;
      } else return w.buildings[e.b].floorY + FURN_TOP[e.on] + 0.012;
    }
    return this.groundAt(e.x, e.y) + 0.02;
  }

  syncItems() {
    const p = this.player;
    const seen = new Set();
    for (const e of this.world.items) {
      if (Math.abs(e.x - p.x) > 45 || Math.abs(e.y - p.y) > 45) continue;
      const uid = e.item.uid;
      seen.add(uid);
      let mesh = this.itemMeshes.get(uid);
      if (!mesh) {
        const def = e.item.def;
        const y = this.itemY(e);
        const geo = new THREE.PlaneGeometry(def.size[0] * 0.15, def.size[1] * 0.15);
        mesh = new THREE.Mesh(geo, this.itemMaterial(def));
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = hash2(uid, 3, 1) * 6.28;
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(e.x, y, e.y);
        mesh.castShadow = true;
        mesh.userData.entry = e;
        this.scene.add(mesh);
        this.itemMeshes.set(uid, mesh);
      }
      mesh.userData.entry = e;
    }
    for (const [uid, mesh] of this.itemMeshes) if (!seen.has(uid)) { this.scene.remove(mesh); mesh.geometry.dispose(); this.itemMeshes.delete(uid); }
  }

  onEquipmentChanged() { this.syncItems(); }

  // ---- Interaction ---------------------------------------------------------------
  findTarget() {
    const p = this.player;
    if (p.vehicle) return { kind: 'exitgyro' };
    const cam = this.camera;
    this.raycaster.setFromCamera({ x: 0, y: 0 }, cam);
    const objs = [];
    for (const mesh of this.itemMeshes.values()) if (Math.abs(mesh.position.x - p.x) < 4 && Math.abs(mesh.position.z - p.y) < 4) objs.push(mesh);
    for (const d of this.doorMeshes) if (Math.abs(d.position.x - p.x) < 4 && Math.abs(d.position.z - p.y) < 4) objs.push(d);
    for (const b of this.buildings) {
      const bb = b.userData.building;
      if (p.x > bb.x - 4 && p.x < bb.x + bb.w + 4 && p.y > bb.y - 4 && p.y < bb.y + bb.h + 4) objs.push(b);
    }
    const hits = this.raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.entry && !o.userData.door) o = o.parent;
      if (o && o.userData.entry && h.distance < 2.6) return { kind: 'item', entry: o.userData.entry };
      if (o && o.userData.door && h.distance < 2.4) return { kind: 'door', door: o.userData.door };
      if (h.object.material === MAT.glass) continue;
      break; // a wall or furniture is in the way
    }
    // things you don't need to aim at precisely
    if (p.vehicle) return { kind: 'exitgyro' };
    if (p.standing) return { kind: 'climbdown' };
    if (this.gyro && this.gyro.near(p)) return { kind: 'gyro' };
    for (const s of this.world.stands) if (Math.abs(s.x - p.x) < 4 && Math.abs(s.z - p.y) < 4 && Math.hypot(s.ladder.x - p.x, s.ladder.z - p.y) < 1.3) return { kind: 'climb', stand: s };
    if (this.inv.nearWater()) return { kind: 'water' };
    const n = this.inv.vicinity().length;
    if (n) return { kind: 'search', n };
    return null;
  }

  targetLabel(t) {
    if (!t) return null;
    switch (t.kind) {
      case 'item': return `Take ${t.entry.item.name}`;
      case 'door': return t.door.open ? 'Close door' : 'Open door';
      case 'climb': return 'Climb up';
      case 'climbdown': return 'Climb down';
      case 'water': return 'Drink water';
      case 'search': return `Search (${t.n})`;
      case 'gyro': return 'Fly gyrocopter';
      case 'exitgyro': return 'Get out';
    }
    return null;
  }

  interact() {
    if (this.isDead) return;
    const t = this.target || this.findTarget();
    if (!t) return;
    const p = this.player;
    if (t.kind === 'item') { if (this.inv.take(t.entry.item)) { this.controls.toast(`Picked up ${t.entry.item.name}`); this.syncItems(); } }
    else if (t.kind === 'door') this.toggleDoor(t.door);
    else if (t.kind === 'climb') {
      const s = t.stand;
      p.standing = s; p.x = s.x - Math.cos(s.angle) * 0.2; p.y = s.z - Math.sin(s.angle) * 0.2;
      p.feetY = s.groundY + s.height; p.vy = 0;
      p.angle = s.angle; p.pitch = -0.05;
      this.controls.toast('You climb up the hunting stand');
    } else if (t.kind === 'climbdown') {
      const s = p.standing;
      p.standing = null; p.x = s.ladder.x + Math.cos(s.angle) * 0.3; p.y = s.ladder.z + Math.sin(s.angle) * 0.3;
      p.feetY = this.groundAt(p.x, p.y); p.vy = 0;
    } else if (t.kind === 'water') { this.inv.drinkFromSource(); this.controls.toast('You drink some water'); }
    else if (t.kind === 'search') this.openInventory();
    else if (t.kind === 'gyro') this.gyro.enter();
    else if (t.kind === 'exitgyro') this.gyro.exit();
    this.target = null;
    this.timers.target = 1;
  }

  toggleDoor(d, by) {
    const p = by || this.player;
    const pos = { x: d.tx + 0.5, y: this.world.buildings[d.building].floorY + 1.2, z: d.ty + 0.5 };
    if (d.open) {
      d.open = false;
      if (circleHitsRects(this.world, this.player, R)) { d.open = true; if (!by) this.controls.toast('Step out of the doorway first'); return; }
      d.targetRot = d.closedRot;
      this.swinging.add(d);
      sfx.door(pos, false);
    } else {
      sfx.door(pos, true);
      d.open = true;
      // swing away from the player
      const side = d.horizontal ? (p.y < d.ty + 0.5 ? 1 : -1) : (p.x < d.tx + 0.5 ? -1 : 1);
      d.targetRot = d.closedRot - side * Math.PI / 2;
      this.swinging.add(d);
    }
    if (!by) this.infected.noise(d.tx + 0.5, d.ty + 0.5, 7);
  }

  // A fence or sandbag wall right in front of you, and a free spot on the far side
  vaultTarget() {
    const w = this.world, p = this.player;
    const fx = Math.cos(p.angle), fz = Math.sin(p.angle);
    let found = false;
    for (const d of [0.45, 0.7, 0.95]) {
      const x = p.x + fx * d, z = p.y + fz * d;
      const tx = Math.floor(x), tz = Math.floor(z);
      if (!w.inBounds(tx, tz)) continue;
      const k = w.idx(tx, tz);
      if (w.struct[k] === S.FENCE) found = true;
      for (const r of w.rects.get(k) || []) if (r.vault && x >= r.x0 - 0.1 && x <= r.x1 + 0.1 && z >= r.y0 - 0.1 && z <= r.y1 + 0.1) found = true;
      if (found) break;
    }
    if (!found) return null;
    for (let d = 1.0; d <= 2.4; d += 0.2) {
      const c = { x: p.x + fx * d, y: p.y + fz * d };
      if (!circleHitsRects(w, c, R)) return { x: c.x, z: c.y };
    }
    return null;
  }

  // Light source in your hands: a flashlight, or a light mounted on your gun
  lightSource() {
    const h = this.inv.eq.slots.hands;
    if (!h) return null;
    if (h.def.battery) return h;
    if (h.def.gun && h.att.light) return h.att.light;
    return null;
  }

  updateLight(dt) {
    const src = this.lightSource();
    const btn = document.getElementById('btn-light');
    btn.classList.toggle('hidden', !src);
    const on = !!src && this.lightOn && src.qty > 0;
    btn.classList.toggle('on', on);
    if (on) {
      src.qty = Math.max(0, src.qty - dt * 100 / 2400);
      if (src.qty <= 0) this.controls.toast('The battery is dead');
      const cam = this.camera;
      const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      this.torch.position.copy(cam.position).addScaledVector(dir, 0.3);
      this.torch.position.y -= 0.12;
      this.torch.target.position.copy(cam.position).addScaledVector(dir, 10);
      this.torch.intensity = 26 * (src.qty < 15 ? 0.4 + Math.random() * 0.3 : 1);
      // a lit torch makes you easier to spot at night
      if (this.env.daylight() < 0.3 && Math.random() < dt) this.infected.noise(this.player.x, this.player.y, 20);
    } else this.torch.intensity = 0;
  }

  // The two TV lights go to the nearest TVs that are on; screens show static
  placeTvs() {
    const p = this.player;
    if (!this.tvScreens) this.tvScreens = new Map();
    const near = this.tvList.filter((tv) => Math.abs(tv.x - p.x) < 40 && Math.abs(tv.y - p.y) < 40 && this.world.ready(tv.x, tv.y));
    for (const tv of near) if (!this.tvScreens.has(tv)) {
      const b = this.world.buildings[this.world.buildingAt(Math.floor(tv.x), Math.floor(tv.y))];
      const fy = b ? this.world.buildingFloorY(b) : this.world.heightAt(tv.x, tv.y);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial({ map: this.tvTex }));
      screen.position.set(Math.floor(tv.x) + 0.5, fy + 0.7, Math.floor(tv.y) + 0.338);
      screen.rotation.y = Math.PI;
      tv.fy = fy;
      this.scene.add(screen);
      this.tvScreens.set(tv, screen);
    }
    for (const [tv, m] of this.tvScreens) if (!near.includes(tv)) { this.scene.remove(m); m.geometry.dispose(); this.tvScreens.delete(tv); }
    near.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    this.tvLights.forEach((l, i) => {
      const tv = near[i];
      if (tv) { l.position.set(Math.floor(tv.x) + 0.5, (tv.fy || 0) + 0.8, Math.floor(tv.y) - 0.2); l.intensity = 0.8 + Math.random() * 0.9; } else l.intensity = 0;
    });
    const { ctx } = this.tvCanvas;
    for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) { const v = 80 + Math.floor(Math.random() * 170); ctx.fillStyle = `rgb(${v},${v},${v + 15})`; ctx.fillRect(x, y, 1, 1); }
    this.tvTex.needsUpdate = true;
  }

  // ---- Senses, surfaces, getting hurt -------------------------------------------
  surfaceAt(x, z) {
    const w = this.world;
    const tx = Math.floor(x), ty = Math.floor(z);
    if (!w.inBounds(tx, ty)) return 'grass';
    const g = w.ground[w.idx(tx, ty)];
    return { [G.FLOOR_WOOD]: 'wood', [G.FLOOR_TILE]: 'tile', [G.FLOOR_CONCRETE]: 'concrete', [G.FLOOR_LINO]: 'concrete', [G.ASPHALT]: 'asphalt', [G.GRAVEL]: 'gravel', [G.CONCRETE]: 'concrete', [G.DIRT]: 'dirt', [G.GARDEN]: 'dirt', [G.FOREST]: 'forest' }[g] || 'grass';
  }

  // Can a point see another? Walls, closed doors and hills block the view.
  lineOfSight(ax, az, ay, bx, bz, by) {
    const w = this.world;
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.5);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
      if (y < w.heightAt(x, z)) return false;
      const tx = Math.floor(x), ty = Math.floor(z);
      const k = w.idx(tx, ty);
      const s = w.struct[k];
      if (s === S.WALL) return false;
      if (s === S.DOORWAY) { const dd = w.doors.get(k); if (dd && !dd.open) return false; }
    }
    return true;
  }

  playerHit(dmg, bleed, from, cause = 'infected') {
    if (this.isDead || this.admin.god) return;
    const sv = this.survival;
    const helmet = this.inv.eq.slots.head?.def.armor || 0;
    sv.health = Math.max(0, sv.health - dmg * (1 - helmet * 0.3));
    sv.lastHit = cause;
    if (bleed) { sv.bleed += 1; this.status.handle([{ stat: 'bleed', changed: true }], sv); }
    this.status.flash('health', '', 'bad');
    sfx.hurt();
    const h = document.getElementById('hurt');
    h.classList.add('on'); setTimeout(() => h.classList.remove('on'), 60);
    this.player.pitch += 0.04; this.player.angle += (Math.random() - 0.5) * 0.08;
    // clothes get torn
    for (const s of ['torso', 'legs', 'gloves']) { const it = this.inv.eq.slots[s]; if (it) it.cond = Math.max(0, it.cond - 2 - Math.random() * 3); }
    if (sv.health <= 0) this.die();
  }

  openInventory() {
    if (this.isDead) return;
    this.controls.paused = true;
    this.controls.move.x = this.controls.move.y = 0;
    this.invUI.show();
  }

  // ---- Settings ------------------------------------------------------------------
  applySettings(s) {
    if (!this.renderer) return;
    const q = QUALITY[s.quality] || QUALITY.med;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio));
    if (q.shadows > 0 !== this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = q.shadows > 0;
      this.sun.castShadow = q.shadows > 0;
      this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    }
    if (q.shadows && this.sun.shadow.mapSize.x !== q.shadows) {
      this.sun.shadow.mapSize.set(q.shadows, q.shadows);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.quality = q;
    this.scene.fog.far = 0;
    this.camera.fov = +s.fov || 75;
    this.camera.updateProjectionMatrix();
    this.resize();
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.grade) this.grade.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // ---- Main loop -------------------------------------------------------------------
  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    shared.time.value += dt;
    const c = this.controls, p = this.player, w = this.world;

    // Look
    if (!c.paused) {
      const sens = c.sensitivity / (this.combat ? this.combat.zoom || 1 : 1);
      p.angle += c.look.dx * sens;
      p.pitch -= c.look.dy * sens * (c.settings.invert === 'on' ? -1 : 1);
      p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch));
    }
    this.lookDX = c.look.dx; this.lookDY = c.look.dy;
    c.look.dx = c.look.dy = 0;

    // Move
    let mx = 0, mz = 0, running = false;
    const crouching = c.crouch;
    if (!c.paused && !this.isDead && !p.vehicle) {
      const jx = c.move.x, jy = c.move.y;
      const m = Math.hypot(jx, jy);
      if (m > 0.01) {
        running = !!c.run && !crouching;
        const speed = (crouching ? CROUCH * Math.min(1, m + 0.2) : running ? RUN : WALK * (0.4 + 0.6 * m)) * this.admin.speed;
        const fx = Math.cos(p.angle), fz = Math.sin(p.angle);
        const rx = -Math.sin(p.angle), rz = Math.cos(p.angle);
        const fwd = -jy / m, side = jx / m;
        mx = (fx * fwd + rx * side) * speed;
        mz = (fz * fwd + rz * side) * speed;
      }
    }
    const moving = Math.hypot(mx, mz) > 0.05;
    if (this.gyro) this.gyro.update(dt);
    if (p.vehicle) {
      p.feetY = p.vehicle.y + 0.6; p.vy = 0;
    } else if (p.vault) {
      // climbing over a fence or sandbags
      const v = p.vault;
      v.t += dt / 0.5;
      const t = Math.min(1, v.t);
      p.x = v.fx + (v.tx - v.fx) * t; p.y = v.fz + (v.tz - v.fz) * t;
      p.feetY = v.fy + (v.ty - v.fy) * t + Math.sin(t * Math.PI) * 1.0;
      if (t >= 1) { p.vault = null; p.vy = 0; }
    } else if (p.standing) {
      // stay on the platform
      const s = p.standing;
      p.x += mx * dt * 0.5; p.y += mz * dt * 0.5;
      const lx = p.x - s.x, lz = p.y - s.z;
      const ca = Math.cos(-s.angle), sa = Math.sin(-s.angle);
      let u = lx * ca - lz * sa, v = lx * sa + lz * ca;
      u = Math.max(-0.7, Math.min(0.7, u)); v = Math.max(-0.7, Math.min(0.7, v));
      p.x = s.x + u * Math.cos(s.angle) - v * Math.sin(s.angle);
      p.y = s.z + u * Math.sin(s.angle) + v * Math.cos(s.angle);
      p.feetY = s.groundY + s.height;
    } else {
      if (moving) moveCircle(w, p, mx * dt, mz * dt, R);
      // vertical: gravity, steps, jumping
      const gy = this.groundAt(p.x, p.y);
      if (c.jumpPressed && p.feetY <= gy + 0.05) {
        const v = this.vaultTarget();
        if (v) { p.vault = { fx: p.x, fz: p.y, fy: p.feetY, tx: v.x, tz: v.z, ty: this.groundAt(v.x, v.z), t: 0 }; sfx.footstep(null, 'wood', 0.8); }
        else if (!crouching) p.vy = 4.3;
      }
      p.vy -= 13 * dt;
      p.feetY += p.vy * dt;
      if (p.feetY <= gy) { p.feetY = gy; p.vy = 0; }
      else if (p.vy <= 0 && p.feetY - gy < 0.35) { p.feetY = Math.max(gy, p.feetY - 3 * dt); if (p.feetY - gy < 0.02) p.feetY = gy; }
    }
    c.jumpPressed = false;
    this.lastMoving = moving;
    // Footsteps: heard by you and by the infected
    if (moving && p.feetY <= this.groundAt(p.x, p.y) + 0.05) {
      p.stepDist = (p.stepDist || 0) + Math.hypot(mx, mz) * dt;
      const stride = running ? 1.25 : crouching ? 0.6 : 0.8;
      if (p.stepDist > stride) {
        p.stepDist = 0;
        sfx.footstep(null, this.surfaceAt(p.x, p.y), running ? 0.9 : crouching ? 0.3 : 0.55);
        this.infected.noise(p.x, p.y, running ? 16 : crouching ? 2 : 6);
        this.people.noise(p.x, p.y, running ? 18 : crouching ? 3 : 8);
      }
    }

    // Camera
    p.crouch += ((crouching ? 1 : 0) - p.crouch) * Math.min(1, dt * 8);
    if (moving && !p.standing) p.bob += dt * (running ? 11 : 7.5); else p.bob += (Math.round(p.bob / Math.PI) * Math.PI - p.bob) * Math.min(1, dt * 6);
    const bobAmt = running ? 0.055 : 0.03;
    const eye = EYE + (EYE_CROUCH - EYE) * p.crouch + Math.abs(Math.sin(p.bob)) * bobAmt;
    const cam = this.camera;
    cam.position.set(p.x, p.feetY + eye, p.y);
    cam.rotation.y = -p.angle - Math.PI / 2;
    cam.rotation.x = p.pitch;
    cam.rotation.z = Math.sin(p.bob * 0.5) * (running ? 0.006 : 0.003);
    if (p.vehicle) { p.vehicle.eye(cam.position); cam.rotation.z = p.vehicle.bank * Math.cos(p.angle - p.vehicle.heading); }
    this.env.sky.position.copy(cam.position);
    this.env.sky.scale.setScalar(cam.far * 0.9);
    this.env.stars.position.copy(cam.position);
    this.env.stars.scale.setScalar(cam.far * 0.85 / 400);
    this.farland.updateMask(this.chunks, p.x, p.y);
    this.sunDir = this.env.sunDir;

    // Sun shadow box follows the player (snapped to texels to avoid shimmer)
    const snap = 68 / (this.sun.shadow.mapSize.x || 1024);
    const sx = Math.round(p.x / snap) * snap, sz = Math.round(p.y / snap) * snap;
    this.sun.target.position.set(sx, p.feetY, sz);
    this.sun.position.set(sx + this.sunDir.x * 80, p.feetY + this.sunDir.y * 80, sz + this.sunDir.z * 80);

    // Developer view: collision shapes around you as orange boxes
    this.timers.hit = (this.timers.hit || 0) + dt;
    if (this.admin.hitboxes && this.timers.hit > 0.3) { this.timers.hit = 0; this.drawHitboxes(); }
    else if (!this.admin.hitboxes && this.hitMesh) { this.scene.remove(this.hitMesh); this.hitMesh.geometry.dispose(); this.hitMesh = null; }

    // Doors swing smoothly
    for (const d of this.swinging) {
      if (d.targetRot === undefined || Number.isNaN(d.targetRot)) { d.targetRot = undefined; this.swinging.delete(d); continue; }
      if (!d.mesh) { d.targetRot = undefined; this.swinging.delete(d); continue; }   // its house is not loaded right now
      const diff = d.targetRot - d.mesh.rotation.y;
      d.mesh.rotation.y += diff * Math.min(1, dt * 10);
      if (Math.abs(diff) < 0.001) { d.mesh.rotation.y = d.targetRot; d.targetRot = undefined; this.swinging.delete(d); }
    }

    // TV static
    this.timers.tv = (this.timers.tv || 0) + dt;
    if (this.timers.tv > 0.08) {
      this.timers.tv = 0;
      this.placeTvs();
    }

    // World streaming
    w.update(p.x, p.y, p.vehicle ? 560 : 420, p.vehicle ? 9 : 5, (pg) => this.onPageReady(pg));
    this.streamChunks(false);
    this.timers.stream = (this.timers.stream || 0) + dt;
    if (this.timers.stream > 0.35) {
      const all = this.inv.eq.allItems();
      document.getElementById('btn-map').classList.toggle('hidden', !all.some((i) => i.id === 'map'));
      this.compass.show(all.some((i) => i.id === 'compass'));
    }
    this.compass.update(p.angle);
    this.streamBuildings(this.player.vehicle ? 3 : 4);
    if (this.timers.stream > 0.35) { this.timers.stream = 0; this.streamProps(); if (this.pendingLoot) { this.pendingLoot = false; this.spawnPendingLoot(); } }
    this.sea.position.set(Math.round(cam.position.x / 50) * 50, -0.25, Math.round(cam.position.z / 50) * 50);

    // Interaction target
    this.timers.target += dt;
    if (this.timers.target > 0.12) {
      this.timers.target = 0;
      this.target = this.isDead || c.paused ? null : this.findTarget();
      const label = this.targetLabel(this.target);
      c.setInteract(label);
      document.getElementById('target-label').textContent = this.target && (this.target.kind === 'item' || this.target.kind === 'door') ? label : '';
      document.getElementById('crosshair').classList.toggle('active', !!this.target && (this.target.kind === 'item' || this.target.kind === 'door'));
    }

    // Combat and the infected
    this.combat.update(dt);
    if (!c.simPaused) { this.infected.update(dt); this.people.update(dt); }

    // Scoped: see further
    if (!c.simPaused) this.env.update(dt);
    // how far you see comes from the weather (the distant landscape fills in past the detailed area)
    const alt = Math.max(0, p.feetY - this.groundAt(p.x, p.y));
    let far = this.env.viewDist * (1 + Math.min(2, alt / 120));
    if (this.combat.scoped) far = Math.max(far, 600);
    far = Math.round(far);
    if (this.scene.fog.far !== far) { this.scene.fog.far = far; this.scene.fog.near = Math.min(far * 0.25, 220); this.camera.far = far + 40; this.camera.updateProjectionMatrix(); }
    this.viewBoost = this.combat.scoped ? 2.2 : 1;
    this.sea.scale.setScalar(Math.max(1, (far * 2.2) / 1600));

    // Survival
    const inside = w.buildingAt(Math.floor(p.x), Math.floor(p.y));
    sfx.setListener(cam.position.x, cam.position.y, cam.position.z, p.angle);
    sfx.setAmbience(this.env.wind, w.forestField(p.x, p.y), inside >= 0);
    sfx.setRain(this.env.rainLevel, inside >= 0);
    this.updateLight(dt);
    // let your eyes adjust indoors
    const wantHemi = this.env.ambient * (inside >= 0 ? 1.7 : 1.15);
    this.hemi.intensity += (wantHemi - this.hemi.intensity) * Math.min(1, dt * 2);
    if (!c.simPaused && !this.isDead) {
      const events = this.survival.update(dt, { moving, running, indoors: inside >= 0, insulation: this.inv.eq.insulation(), airC: this.env.airTemp(), rain: this.env.rainLevel, waterproof: this.inv.eq.waterproof() });
      this.timers.status += dt;
      if (events.length || this.timers.status > 1) { this.timers.status = 0; this.status.handle(events, this.survival); }
      this.wearClothes(dt, moving, running);
      if (this.admin.god) Object.assign(this.survival, { health: 100, energy: 100, water: 100, heat: 0, bleed: 0, wet: 0 });
      if (this.survival.dead) this.die();
    }

    this.timers.items += dt;
    if (this.timers.items > 0.3) { this.timers.items = 0; this.syncItems(); }
    this.timers.loot += dt;
    if (this.timers.loot > 15) { this.timers.loot = 0; respawnLoot(w, p); }
    this.timers.save += dt;
    if (this.timers.save > 5 && !this.isDead) { this.timers.save = 0; writeSave(this); }
    this.timers.fps += dt;
    this.frames = (this.frames || 0) + 1;
    if (this.timers.fps > 0.5) { c.setFps(Math.round(this.frames / this.timers.fps)); this.timers.fps = 0; this.frames = 0; }

    this.grade.mat.uniforms.exposure.value = this.renderer.toneMappingExposure;
    this.grade.render(this.scene, this.combat.vmScene, cam);
  }

  wearClothes(dt, moving, running) {
    const slots = this.inv.eq.slots;
    let changed = false;
    for (const [slot, it] of Object.entries(slots)) {
      if (!it || slot === 'hands' || !it.def.slot) continue;
      let rate = 100 / (8 * 3600);
      if (slot === 'feet') rate *= running ? 4 : moving ? 2 : 0.5;
      const before = it.cond;
      it.cond = Math.max(0, it.cond - rate * dt);
      if (Math.floor(before / 10) !== Math.floor(it.cond / 10)) changed = true;
      if (before > 0 && it.cond <= 0) this.controls.toast(`Your ${it.name.toLowerCase()} fell apart`);
    }
    if (changed && this.invUI.open) this.invUI.render();
  }

  // ---- Death and respawning ---------------------------------------------------------
  die() {
    if (this.isDead) return;
    this.isDead = true;
    const sv = this.survival, p = this.player;
    this.inv.dropEverything();
    this.bodies.push({ x: p.x, y: p.y, angle: p.angle });
    if (this.bodies.length > 5) this.bodies.shift();
    this.drawBodies();
    this.syncItems();
    this.invUI.hide();
    const causes = { starvation: 'You starved to death', dehydration: 'You died of thirst', hypothermia: 'You froze to death', infected: 'You were killed by the infected', bleeding: 'You bled out', shot: 'You were shot dead' };
    document.getElementById('death-cause').textContent = causes[sv.lastHit] || 'You died';
    const h = Math.floor(sv.alive / 3600), m = Math.floor((sv.alive % 3600) / 60);
    document.getElementById('death-time').textContent = `Survived ${h ? `${h}h ` : ''}${m}m`;
    document.getElementById('death').classList.remove('hidden');
    this.controls.paused = true;
    writeSave(this);
  }

  newLife(abandon) {
    const p = this.player;
    if (abandon && !this.isDead) {
      this.inv.dropEverything();
      this.bodies.push({ x: p.x, y: p.y, angle: p.angle });
      this.drawBodies();
    }
    this.isDead = false;
    this.lives += 1;
    document.getElementById('death').classList.add('hidden');
    const sp = this.randomSpawn();
    Object.assign(p, { x: sp.x, y: sp.y, angle: sp.angle, pitch: 0, standing: null, vy: 0 });
    p.feetY = this.groundAt(p.x, p.y);
    this.survival = new Survival(null);
    this.inv.eq = new Equipment();
    this.inv.wearStarter(starterKit());
    this.syncItems();
    this.controls.paused = false;
    writeSave(this);
    this.controls.toast('You wake up somewhere unfamiliar...', 3500);
  }
}
