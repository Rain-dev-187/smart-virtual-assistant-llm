import React, { useEffect, useRef } from "react";
import * as THREE from "three";

/* ================================================================
   Latar 3D VITY: buku terbuka dari partikel cahaya yang samar.
   Relevan dengan asisten kuliah: halaman melengkung kuning kapur
   dan tembaga dengan baris teks samar, rendah di bawah garis
   tombol. Tanpa huruf, angka, simbol, atau titik melayang di
   sekitar teks hero agar keterbacaan tetap bersih.
   ================================================================ */

// Menghasilkan angka acak tetap dari benih agar titik tidak berubah-ubah.
function acakTetap(benih) {
  const x = Math.sin(benih * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Menghitung titik permukaan halaman buku terbuka.
// sisi: -1 halaman kiri, 1 halaman kanan. u: 0 di punggung, 1 di tepi.
// v: -1 sampai 1 dari atas ke bawah halaman.
function titikHalaman(sisi, u, v) {
  const x = sisi * u * 3.5;
  const z = v * 2.35;
  // Halaman melengkung naik dari punggung lalu turun ke tepi luar.
  const y = 0.95 * Math.sin(u * Math.PI * 0.72) - 0.3 * u + 0.14 * (1 - v * v);
  return [x, y, z];
}

// Membuat permukaan halaman gelap agar buku punya badan, bukan hanya titik.
function buatPermukaanHalaman(sisi, warna, skala = 1, turun = 0) {
  const kolom = 28;
  const baris = 20;
  const posisi = [];
  const indeks = [];
  for (let j = 0; j <= baris; j += 1) {
    for (let i = 0; i <= kolom; i += 1) {
      const [x, y, z] = titikHalaman(sisi, i / kolom, (j / baris) * 2 - 1);
      posisi.push(x * skala, y * skala - turun, z * skala);
    }
  }
  for (let j = 0; j < baris; j += 1) {
    for (let i = 0; i < kolom; i += 1) {
      const a = j * (kolom + 1) + i;
      const b = a + 1;
      const c = a + kolom + 1;
      const d = c + 1;
      indeks.push(a, c, b, b, c, d);
    }
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(posisi, 3));
  geometri.setIndex(indeks);
  geometri.computeVertexNormals();
  const bahan = new THREE.MeshBasicMaterial({
    color: warna,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geometri, bahan);
}

// Membuat titik-titik cahaya yang membentuk kedua halaman buku,
// dengan baris teks samar yang lebih terang di atasnya.
function buatTitikHalaman() {
  const posisi = [];
  const warna = [];
  const kapur = new THREE.Color(0xd8e04a);
  const tembaga = new THREE.Color(0xc47b4a);
  const pucat = new THREE.Color(0xf2edb5);
  for (const sisi of [-1, 1]) {
    const kolom = 96;
    const baris = 64;
    for (let j = 0; j < baris; j += 1) {
      for (let i = 0; i < kolom; i += 1) {
        const benih = (sisi + 1) * 100000 + j * kolom + i;
        if (acakTetap(benih) < 0.18) continue; // celah organik antar titik
        const u = i / (kolom - 1);
        const v = (j / (baris - 1)) * 2 - 1;
        const [x, y, z] = titikHalaman(sisi, u, v);
        posisi.push(
          x + (acakTetap(benih + 7) - 0.5) * 0.035,
          y + 0.02,
          z + (acakTetap(benih + 13) - 0.5) * 0.035,
        );
        // Baris teks: pita mendatar berkala di tengah halaman lebih terang.
        const barisTeks = j % 7 < 2 && u > 0.14 && u < 0.9 && Math.abs(v) < 0.82;
        const c = tembaga.clone().lerp(kapur, 0.3 + u * 0.7);
        if (barisTeks) c.lerp(pucat, 0.55);
        warna.push(c.r, c.g, c.b);
      }
    }
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(posisi, 3));
  geometri.setAttribute("color", new THREE.Float32BufferAttribute(warna, 3));
  const bahan = new THREE.ShaderMaterial({
    // waktu dan kekuatan diperbarui loop animasi tiap bingkai.
    uniforms: { ukuran: { value: 30 }, waktu: { value: 0 }, kekuatan: { value: 1 } },
    vertexShader: `
      uniform float ukuran;
      uniform float waktu;
      uniform float kekuatan;
      varying vec3 vWarna;
      varying float vKilau;
      void main() {
        vWarna = color;
        // Gelombang napas halaman: tiap titik naik-turun mengikuti
        // posisi x/z-nya, dihitung GPU sehingga murah untuk laptop.
        vec3 pos = position;
        float fase = pos.x * 1.35 + pos.z * 1.05;
        pos.y += sin(waktu * 1.25 + fase) * 0.05 * kekuatan;
        pos.x += sin(waktu * 0.8 + pos.z * 1.6) * 0.015 * kekuatan;
        // Kilau bergantian antar titik agar partikel terasa hidup.
        vKilau = 0.78 + 0.22 * sin(waktu * 1.7 + fase * 2.3);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = ukuran / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vWarna;
      varying float vKilau;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float lembut = smoothstep(0.5, 0.18, d);
        // Lebih terang agar buku jelas menembus panel transparan,
        // tetapi tetap di belakang teks hero.
        gl_FragColor = vec4(vWarna * 0.95 * vKilau, lembut * 0.68);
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

// Komponen kanvas latar buku terbuka, membersihkan sumber daya saat dilepas.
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
    kamera.position.set(0, 1.6, 10.5);
    kamera.lookAt(0, -0.6, 0);

    // Buku terbuka rendah di tengah bawah sebagai bingkai layar.
    const kelompok = new THREE.Group();
    kelompok.position.set(0, -2.3, -1.2);
    const buku = new THREE.Group();
    buku.rotation.x = -0.42;
    // Buku diperbesar tegak agar halamannya membentang dari bawah
    // tombol sampai ke belakang panel transparan dan terlihat tembus.
    buku.scale.set(1.12, 1.5, 1.12);
    // Sampul tembaga gelap sedikit lebih besar di bawah halaman.
    buku.add(buatPermukaanHalaman(-1, 0x2a1c11, 1.06, 0.16));
    buku.add(buatPermukaanHalaman(1, 0x2a1c11, 1.06, 0.16));
    buku.add(buatPermukaanHalaman(-1, 0x10150f));
    buku.add(buatPermukaanHalaman(1, 0x10150f));
    const titikHalaman = buatTitikHalaman();
    buku.add(titikHalaman);
    kelompok.add(buku);
    adegan.add(kelompok);
    // Dasar posisi buku diubah aturUkuran, animasi hanya menambah goyangan.
    let dasarBukuY = 0.05;

    // Ukuran kanvas dan skala buku mengikuti bentuk layar.
    const aturUkuran = () => {
      const lebar = kanvas.clientWidth || window.innerWidth;
      const tinggi = kanvas.clientHeight || window.innerHeight;
      renderer.setSize(lebar, tinggi, false);
      kamera.aspect = lebar / tinggi;
      kamera.updateProjectionMatrix();
      // Di layar tegak buku diperkecil agar tetap menjadi bingkai bawah.
      const skala = Math.max(0.52, Math.min(1.02, kamera.aspect / 1.55));
      kelompok.scale.setScalar(skala);
      // Kelompok tetap rendah, tetapi bukunya sendiri diangkat agar
      // halaman terlihat di celah antara catatan OTP dan panel contoh.
      kelompok.position.y = -2.3 * skala - (kamera.aspect < 1 ? 2.1 : skala < 1 ? 0.3 : 0);
      // Layar tegak: buku lebih rendah agar di bawah tombol bertumpuk
      // dan catatan OTP, tidak menyentuh teks.
      dasarBukuY = kamera.aspect < 1 ? -0.55 : 0.05;
    };
    aturUkuran();
    window.addEventListener("resize", aturUkuran);

    // Penunjuk memiringkan buku sedikit saja.
    const target = { x: 0, y: 0 };
    const gerakPenunjuk = (e) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 0.12;
      target.y = (e.clientY / window.innerHeight - 0.5) * 0.07;
    };
    window.addEventListener("pointermove", gerakPenunjuk);

    // Gerak dikurangi (mis. efek animasi Windows dimatikan) tidak lagi
    // membekukan buku total: gerakan dibuat jauh lebih pelan dan kecil,
    // tetapi tetap terlihat hidup dan miring penunjuk tetap bekerja.
    const kurangGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const skalaGerak = kurangGerak ? 0.22 : 1;
    titikHalaman.material.uniforms.kekuatan.value = skalaGerak;
    let bingkai = 0;
    let berjalan = false;
    let waktuAnimasi = 0;
    let capTerakhir = 0;

    // Animasi utama: buku berayun, mengambang naik-turun, dan partikel
    // halamannya bergelombang lewat uniform waktu pada shader.
    // Amplitudo dan kecepatan cukup besar agar gerakannya jelas
    // terlihat, bukan lagi ayunan 45 detik yang tampak diam.
    const animasi = (cap) => {
      if (!berjalan) return;
      const selang = capTerakhir ? Math.min((cap - capTerakhir) / 1000, 0.05) : 0;
      capTerakhir = cap;
      waktuAnimasi += selang * (kurangGerak ? 0.35 : 1);
      const t = waktuAnimasi;
      buku.rotation.y = Math.sin(t * 0.38) * 0.24 * skalaGerak;
      buku.rotation.z = Math.sin(t * 0.27) * 0.025 * skalaGerak;
      buku.position.y = dasarBukuY + Math.sin(t * 0.95) * 0.13 * skalaGerak;
      kelompok.rotation.y += (target.x - kelompok.rotation.y) * 0.04;
      kelompok.rotation.x += (target.y - kelompok.rotation.x) * 0.04;
      titikHalaman.material.uniforms.waktu.value = t;
      renderer.render(adegan, kamera);
      bingkai = requestAnimationFrame(animasi);
    };

    // Memulai loop animasi bila belum berjalan.
    const mulaiAnimasi = () => {
      if (berjalan) return;
      berjalan = true;
      capTerakhir = 0;
      bingkai = requestAnimationFrame(animasi);
    };

    // Menghentikan loop agar GPU tidak bekerja saat tab tersembunyi.
    const hentiAnimasi = () => {
      berjalan = false;
      cancelAnimationFrame(bingkai);
    };

    // Tab disembunyikan: berhenti menggambar; ditampilkan lagi: lanjut
    // dari waktu animasi terakhir, tanpa lompatan posisi.
    const tanganiVisibilitas = () => {
      if (document.hidden) hentiAnimasi();
      else mulaiAnimasi();
    };
    document.addEventListener("visibilitychange", tanganiVisibilitas);
    mulaiAnimasi();

    // Pembersihan saat komponen dilepas.
    return () => {
      hentiAnimasi();
      document.removeEventListener("visibilitychange", tanganiVisibilitas);
      window.removeEventListener("resize", aturUkuran);
      window.removeEventListener("pointermove", gerakPenunjuk);
      adegan.traverse((objek) => {
        if (objek.geometry) objek.geometry.dispose();
        if (objek.material?.map) objek.material.map.dispose();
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
