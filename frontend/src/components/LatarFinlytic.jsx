import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { PETA_DARATAN } from "../lib/petaDaratan"; // peta tertanam, tanpa berkas biner

/* ================================================================
   Latar gaya Finlytic untuk landing page VITY.
   Bola dunia berupa titik-titik rapat yang hanya menempati
   daratan Bumi sungguhan, dibaca dari peta daratan
   public/peta-daratan-bumi.png (olahan earth-topology dari
   contoh three-globe). Palet kuning kapur dan tembaga.
   ================================================================ */

// Membuat bola dasar gelap dengan pijar tepi agar bentuk planet terbaca.
function buatBolaDasar(radius) {
  const bahan = new THREE.ShaderMaterial({
    uniforms: {
      warnaLaut: { value: new THREE.Color(0x0b130c) },
      warnaPijar: { value: new THREE.Color(0xd8e04a) },
      warnaTembaga: { value: new THREE.Color(0xc47b4a) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosisi;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosisi = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 warnaLaut;
      uniform vec3 warnaPijar;
      uniform vec3 warnaTembaga;
      varying vec3 vNormal;
      varying vec3 vPosisi;
      void main() {
        vec3 arahLihat = normalize(-vPosisi);
        vec3 normal = normalize(vNormal);
        float hadap = abs(dot(normal, arahLihat));
        float cahaya = 0.72 + 0.28 * max(dot(normal, normalize(vec3(-0.45, 0.65, 0.8))), 0.0);
        float fresnel = pow(1.0 - hadap, 3.0);
        vec3 warna = warnaLaut * cahaya;
        warna = mix(warna, warnaTembaga, fresnel * 0.35);
        warna += warnaPijar * pow(1.0 - hadap, 6.0) * 0.55;
        gl_FragColor = vec4(warna, 0.96);
      }
    `,
    transparent: true,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 96), bahan);
}

// Membuat lapisan pijar luar yang lembut mengelilingi bola dunia.
function buatPijarLuar(radius) {
  const bahan = new THREE.ShaderMaterial({
    uniforms: { warna: { value: new THREE.Color(0xc47b4a) } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosisi;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosisi = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 warna;
      varying vec3 vNormal;
      varying vec3 vPosisi;
      void main() {
        vec3 arahLihat = normalize(-vPosisi);
        float hadap = abs(dot(normalize(vNormal), arahLihat));
        float pijar = pow(1.0 - hadap, 3.2);
        gl_FragColor = vec4(warna, pijar * 0.26);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.12, 64, 64), bahan);
}

// Menghasilkan angka acak tetap dari benih agar titik tidak berubah-ubah.
function acakTetap(benih) {
  const x = Math.sin(benih * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Membaca peta daratan dan mengubah piksel daratan menjadi titik di bola.
function buatTitikDaratan(gambar, radius) {
  const lebar = gambar.naturalWidth;
  const tinggi = gambar.naturalHeight;
  const kanvas = document.createElement("canvas");
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(gambar, 0, 0);
  const piksel = ctx.getImageData(0, 0, lebar, tinggi).data;

  const posisi = [];
  const warna = [];
  const kapur = new THREE.Color(0xd8e04a);
  const tembaga = new THREE.Color(0xc47b4a);
  const pucat = new THREE.Color(0xf2edb5);
  const langkahBaris = 1;

  for (let y = 0; y < tinggi; y += langkahBaris) {
    const lat = 90 - (y / tinggi) * 180;
    // Antarktika dilewati agar kutub bawah tidak menjadi gumpalan putih.
    if (lat < -60) continue;
    const latRad = THREE.MathUtils.degToRad(lat);
    // Jarak bujur melebar dekat kutub agar kerapatan titik merata.
    const langkahKolom = Math.max(
      langkahBaris,
      Math.round(langkahBaris / Math.max(0.28, Math.cos(latRad))),
    );
    for (let x = 0; x < lebar; x += langkahKolom) {
      const i = (y * lebar + x) * 4;
      if (piksel[i] < 128) continue;
      const lon = (x / lebar) * 360 - 180;
      // Goyangan kecil tetap membuat susunan titik terasa organik.
      const benih = y * lebar + x;
      const latTitik = lat + (acakTetap(benih) - 0.5) * 0.55;
      const lonTitik = lon + (acakTetap(benih + 9999) - 0.5) * 0.55;
      const phi = THREE.MathUtils.degToRad(latTitik);
      const lambda = THREE.MathUtils.degToRad(lonTitik);
      const r = radius * 1.006;
      posisi.push(
        r * Math.cos(phi) * Math.sin(lambda),
        r * Math.sin(phi),
        r * Math.cos(phi) * Math.cos(lambda),
      );
      // Warna bergradasi menurut lintang: tembaga di khatulistiwa,
      // kuning kapur ke arah kutub, sesekali titik pucat berkilau.
      const campuran = Math.min(1, Math.abs(lat) / 62);
      const c = tembaga.clone().lerp(kapur, 0.35 + campuran * 0.65);
      if (acakTetap(benih + 555) > 0.93) c.lerp(pucat, 0.65);
      warna.push(c.r, c.g, c.b);
    }
  }

  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(posisi, 3));
  geometri.setAttribute("color", new THREE.Float32BufferAttribute(warna, 3));
  const bahan = new THREE.ShaderMaterial({
    uniforms: { ukuran: { value: 34 } },
    vertexShader: `
      uniform float ukuran;
      varying vec3 vWarna;
      varying float vHadap;
      void main() {
        vWarna = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 normal = normalize(normalMatrix * normalize(position));
        vHadap = abs(normal.z);
        gl_PointSize = ukuran / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vWarna;
      varying float vHadap;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float lembut = smoothstep(0.5, 0.18, d);
        float terang = 0.55 + 0.45 * vHadap;
        gl_FragColor = vec4(vWarna * terang, lembut * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });
  const titik = new THREE.Points(geometri, bahan);
  titik.renderOrder = 2;
  return titik;
}

// Komponen kanvas latar Finlytic, membersihkan sumber daya saat dilepas.
export default function LatarFinlytic() {
  const kanvasRef = useRef(null);

  useEffect(() => {
    const kanvas = kanvasRef.current;
    if (!kanvas) return undefined;

    const renderer = new THREE.WebGLRenderer({
      canvas: kanvas,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

    const adegan = new THREE.Scene();
    const kamera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    kamera.position.set(0, 0, 9);

    // Bola dunia besar di tengah, puncaknya dekat bilah atas seperti referensi.
    const RADIUS = 7.4;
    const kelompok = new THREE.Group();
    kelompok.position.set(0, -3.1, -2.6);
    kelompok.add(buatPijarLuar(RADIUS));
    const bola = new THREE.Group();
    bola.add(buatBolaDasar(RADIUS));
    bola.rotation.z = 0.1;
    bola.rotation.x = -0.2;
    kelompok.add(bola);
    adegan.add(kelompok);

    // Peta daratan dimuat dari berkas lokal, lalu titik benua ditambahkan.
    let masihHidup = true;
    const gambar = new Image();
    gambar.onload = () => {
      if (!masihHidup) return;
      bola.add(buatTitikDaratan(gambar, RADIUS));
    };
    gambar.src = PETA_DARATAN;

    // Ukuran kanvas dan skala bola mengikuti bentuk layar.
    const aturUkuran = () => {
      const lebar = kanvas.clientWidth || window.innerWidth;
      const tinggi = kanvas.clientHeight || window.innerHeight;
      renderer.setSize(lebar, tinggi, false);
      kamera.aspect = lebar / tinggi;
      kamera.updateProjectionMatrix();
      // Di layar tegak bola diperkecil agar tepinya tetap terlihat.
      const skala = Math.max(0.4, Math.min(0.86, kamera.aspect / 1.8));
      kelompok.scale.setScalar(skala);
      kelompok.position.y = -3.1 * skala + (skala < 0.86 ? 1.0 : 0.35);
    };
    aturUkuran();
    window.addEventListener("resize", aturUkuran);

    // Penunjuk memiringkan bola dunia sedikit saja.
    const target = { x: 0, y: 0 };
    const gerakPenunjuk = (e) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 0.14;
      target.y = (e.clientY / window.innerHeight - 0.5) * 0.08;
    };
    window.addEventListener("pointermove", gerakPenunjuk);

    const kurangGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let bingkai = 0;
    const jam = new THREE.Clock();
    // Rotasi awal menghadapkan Asia dan Australia ke penonton.
    const AWAL = THREE.MathUtils.degToRad(-104);

    // Putaran animasi utama yang sangat pelan.
    const animasi = () => {
      const t = jam.getElapsedTime();
      bola.rotation.y = AWAL + t * 0.016;
      kelompok.rotation.y += (target.x - kelompok.rotation.y) * 0.03;
      kelompok.rotation.x += (target.y - kelompok.rotation.x) * 0.03;
      renderer.render(adegan, kamera);
      if (!kurangGerak) bingkai = requestAnimationFrame(animasi);
    };
    animasi();

    // Pembersihan saat komponen dilepas.
    return () => {
      masihHidup = false;
      cancelAnimationFrame(bingkai);
      window.removeEventListener("resize", aturUkuran);
      window.removeEventListener("pointermove", gerakPenunjuk);
      adegan.traverse((objek) => {
        if (objek.geometry) objek.geometry.dispose();
        if (objek.material) objek.material.dispose();
      });
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={kanvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}
