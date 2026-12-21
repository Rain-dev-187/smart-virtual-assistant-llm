import React, { useEffect, useRef } from "react";
import * as THREE from "three";

/* ================================================================
   Latar 3D VITY: buku terbuka dari partikel cahaya.
   Relevan dengan asisten kuliah: halaman melengkung kuning kapur
   dan tembaga, baris teks samar, titik cahaya pengetahuan naik
   dari buku, dan orbit tipis tema planet pikiran mengelilinginya.
   Objek redup dan rendah sebagai bingkai, bukan di belakang teks.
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
    opacity: 0.5,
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
    uniforms: { ukuran: { value: 30 } },
    vertexShader: `
      uniform float ukuran;
      varying vec3 vWarna;
      void main() {
        vWarna = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = ukuran / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vWarna;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float lembut = smoothstep(0.5, 0.18, d);
        // Redup agar buku menjadi bingkai, bukan saingan teks.
        gl_FragColor = vec4(vWarna * 0.8, lembut * 0.68);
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

// Membuat titik cahaya pengetahuan yang naik perlahan dari buku.
function buatCahayaNaik(jumlah = 650) {
  const posisi = [];
  const benih = [];
  for (let i = 0; i < jumlah; i += 1) {
    // Sebar di atas bentang halaman, lebih rapat di tengah buku.
    const x = (acakTetap(i * 3 + 1) + acakTetap(i * 3 + 2) - 1) * 3.4;
    const z = (acakTetap(i * 5 + 3) - 0.5) * 3.6;
    posisi.push(x, 0.4, z);
    benih.push(acakTetap(i * 7 + 4));
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(posisi, 3));
  geometri.setAttribute("aBenih", new THREE.Float32BufferAttribute(benih, 1));
  const bahan = new THREE.ShaderMaterial({
    uniforms: {
      waktu: { value: 0 },
      warnaKapur: { value: new THREE.Color(0xd8e04a) },
      warnaTembaga: { value: new THREE.Color(0xc47b4a) },
    },
    vertexShader: `
      attribute float aBenih;
      uniform float waktu;
      varying float vNaik;
      varying float vBenih;
      void main() {
        vBenih = aBenih;
        // Tiap titik naik berulang dengan kecepatan dan fase sendiri.
        float naik = fract(aBenih + waktu * (0.018 + aBenih * 0.03));
        vNaik = naik;
        vec3 p = position;
        p.y += naik * 5.2;
        p.x += sin(waktu * 0.35 + aBenih * 40.0) * 0.16 * naik;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (10.0 + aBenih * 16.0) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 warnaKapur;
      uniform vec3 warnaTembaga;
      varying float vNaik;
      varying float vBenih;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float lembut = smoothstep(0.5, 0.1, d);
        // Memudar saat baru lahir dan saat sudah tinggi.
        float alfa = lembut * sin(vNaik * 3.14159) * 0.5;
        vec3 warna = mix(warnaTembaga, warnaKapur, vBenih);
        gl_FragColor = vec4(warna * 0.8, alfa);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const titik = new THREE.Points(geometri, bahan);
  titik.renderOrder = 3;
  return titik;
}

// Membuat tekstur satu karakter belajar pada kanvas kecil untuk sprite.
function buatTeksturKarakter(karakter, warna) {
  const kanvas = document.createElement("canvas");
  kanvas.width = 128;
  kanvas.height = 128;
  const konteks = kanvas.getContext("2d");
  konteks.clearRect(0, 0, 128, 128);
  konteks.font = "700 78px Georgia, 'DejaVu Serif', 'Times New Roman', serif";
  konteks.textAlign = "center";
  konteks.textBaseline = "middle";
  // Pijar lembut membuat karakter terbaca sebagai cahaya pengetahuan.
  konteks.shadowColor = warna;
  konteks.shadowBlur = 16;
  konteks.fillStyle = warna;
  konteks.fillText(karakter, 64, 68);
  konteks.shadowBlur = 0;
  konteks.fillText(karakter, 64, 68);
  const tekstur = new THREE.CanvasTexture(kanvas);
  tekstur.colorSpace = THREE.SRGBColorSpace;
  return tekstur;
}

// Membuat huruf, angka, dan simbol belajar yang melayang naik dari buku.
function buatHurufMelayang() {
  // Ragam seluas mungkin: huruf kecil, huruf besar, angka, simbol
  // matematika, huruf Yunani, tanda baca belajar, dan simbol lain.
  const karakterBelajar = [
    ..."abcdefghijklmnopqrstuvwxyz",
    ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    ..."0123456789",
    ..."+−×÷=≠<>≤≥√πΣ∫∞αβθλμΔΩ",
    ..."?!@#%&()[]{}",
  ];
  const warnaBelajar = ["#eef06a", "#f0b27a", "#fff3c4", "#d8e04a"];
  // Tekstur dipakai bergantian agar jumlah sprite tetap ringan.
  const tekstur = karakterBelajar.map((karakter, i) =>
    buatTeksturKarakter(karakter, warnaBelajar[i % warnaBelajar.length]),
  );
  const kelompok = new THREE.Group();
  const jumlah = 46;
  for (let i = 0; i < jumlah; i += 1) {
    const bahan = new THREE.SpriteMaterial({
      // Langkah 37 mencampur huruf, angka, dan simbol sejak awal tampil.
      map: tekstur[(i * 37) % tekstur.length],
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(bahan);
    const benih = i * 17 + 101;
    // Sebaran melebar di atas halaman, tetapi tidak memenuhi tengah layar.
    const dasarX = (acakTetap(benih) + acakTetap(benih + 1) - 1) * 3.9;
    const dasarZ = -0.7 + acakTetap(benih + 2) * 1.7;
    const ukuran = 0.42 + acakTetap(benih + 3) * 0.5;
    sprite.userData = {
      dasarX,
      dasarZ,
      ukuran,
      fase: acakTetap(benih + 4),
      kecepatan: 0.026 + acakTetap(benih + 5) * 0.026,
      goyang: 0.12 + acakTetap(benih + 6) * 0.2,
      putar: (acakTetap(benih + 7) - 0.5) * 0.16,
      miringAwal: (acakTetap(benih + 8) - 0.5) * 0.35,
    };
    sprite.renderOrder = 4;
    kelompok.add(sprite);
  }
  return kelompok;
}

// Memperbarui posisi, pudar, ukuran, dan putaran huruf yang naik dari buku.
function perbaruiHurufMelayang(kelompok, waktu) {
  for (const sprite of kelompok.children) {
    const data = sprite.userData;
    // Kemajuan berulang membuat huruf lahir di buku lalu hilang di atas.
    const naik = (data.fase + waktu * data.kecepatan) % 1;
    sprite.position.set(
      data.dasarX + Math.sin(waktu * 0.45 + data.fase * 24) * data.goyang * naik,
      0.55 + naik * 4.0,
      data.dasarZ,
    );
    const skala = data.ukuran * (0.82 + naik * 0.28);
    sprite.scale.set(skala, skala, 1);
    // Memudar halus di awal dan akhir agar tidak mengganggu teks utama.
    sprite.material.opacity = Math.sin(naik * Math.PI) * 0.95;
    sprite.material.rotation = data.miringAwal + Math.sin(waktu * 0.35 + data.fase * 18) * 0.14
      + waktu * data.putar * 0.08;
  }
}

// Membuat orbit cahaya tipis mengelilingi buku, sisa tema planet pikiran.
function buatOrbit() {
  const posisi = [];
  const jumlah = 420;
  for (let i = 0; i < jumlah; i += 1) {
    const sudut = (i / jumlah) * Math.PI * 2;
    posisi.push(Math.cos(sudut) * 4.9, Math.sin(sudut) * 0.55, Math.sin(sudut) * 2.9);
  }
  const geometri = new THREE.BufferGeometry();
  geometri.setAttribute("position", new THREE.Float32BufferAttribute(posisi, 3));
  const bahan = new THREE.PointsMaterial({
    color: 0xc47b4a,
    size: 0.045,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const orbit = new THREE.Points(geometri, bahan);
  orbit.rotation.z = -0.08;
  return orbit;
}

// Membuat lembar halaman kecil yang melayang di samping buku.
function buatLembarMelayang(sisi) {
  const lembar = new THREE.Group();
  lembar.add(buatPermukaanHalaman(sisi, 0x141a10, 0.34, 0));
  lembar.position.set(sisi * 4.1, 1.7, -0.6);
  lembar.rotation.set(-0.5, sisi * 0.5, sisi * 0.25);
  return lembar;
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
    // Sampul tembaga gelap sedikit lebih besar di bawah halaman.
    buku.add(buatPermukaanHalaman(-1, 0x2a1c11, 1.06, 0.16));
    buku.add(buatPermukaanHalaman(1, 0x2a1c11, 1.06, 0.16));
    buku.add(buatPermukaanHalaman(-1, 0x10150f));
    buku.add(buatPermukaanHalaman(1, 0x10150f));
    buku.add(buatTitikHalaman());
    kelompok.add(buku);
    const cahaya = buatCahayaNaik();
    kelompok.add(cahaya);
    const hurufMelayang = buatHurufMelayang();
    kelompok.add(hurufMelayang);
    const orbit = buatOrbit();
    orbit.position.y = 0.5;
    kelompok.add(orbit);
    const lembarKiri = buatLembarMelayang(-1);
    const lembarKanan = buatLembarMelayang(1);
    kelompok.add(lembarKiri, lembarKanan);
    adegan.add(kelompok);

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
      kelompok.position.y = -2.3 * skala - (skala < 1 ? 0.3 : 0);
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

    const kurangGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let bingkai = 0;
    const jam = new THREE.Clock();

    // Animasi utama: buku bergoyang pelan, cahaya naik, orbit berputar.
    const animasi = () => {
      const t = kurangGerak ? 0 : jam.getElapsedTime();
      cahaya.material.uniforms.waktu.value = t;
      perbaruiHurufMelayang(hurufMelayang, t);
      buku.rotation.y = Math.sin(t * 0.14) * 0.16;
      buku.position.y = Math.sin(t * 0.5) * 0.07;
      orbit.rotation.y = t * 0.05;
      lembarKiri.position.y = 1.7 + Math.sin(t * 0.6) * 0.16;
      lembarKanan.position.y = 1.7 + Math.cos(t * 0.55) * 0.16;
      kelompok.rotation.y += (target.x - kelompok.rotation.y) * 0.03;
      kelompok.rotation.x += (target.y - kelompok.rotation.x) * 0.03;
      renderer.render(adegan, kamera);
      if (!kurangGerak) bingkai = requestAnimationFrame(animasi);
    };
    animasi();

    // Pembersihan saat komponen dilepas.
    return () => {
      cancelAnimationFrame(bingkai);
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
